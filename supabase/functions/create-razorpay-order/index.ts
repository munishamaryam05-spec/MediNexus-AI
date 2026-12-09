// Supabase Edge Function: create-razorpay-order
// 1. Live mode: authenticates caller JWT, verifies role & hospital ownership, calculates PO amount server-side in INR paise.
// 2. Hackathon Demo Test Mode (ONLY when RAZORPAY_DEMO_MODE=true AND rzp_test_* key is configured):
//    uses a trusted server-side allowlist of demo POs, binds the Razorpay Test Order via a signed short-lived token,
//    and never accepts a client-supplied amount.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';
import {
  computePoAmountPaise,
  DEMO_PURCHASE_ORDER_ALLOWLIST,
  isTestModeRazorpayKey,
  signDemoCheckoutToken,
} from '../_shared/razorpaySecurity.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const ELIGIBLE_PO_STATUSES = ['approved', 'ordered', 'delayed'];

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const razorpayKeyId = Deno.env.get('RAZORPAY_KEY_ID');
    const razorpayKeySecret = Deno.env.get('RAZORPAY_KEY_SECRET');
    const isServerDemoEnabled = Deno.env.get('RAZORPAY_DEMO_MODE') === 'true';

    if (!isTestModeRazorpayKey(razorpayKeyId) || !razorpayKeySecret) {
      return new Response(
        JSON.stringify({
          error: 'Razorpay TEST MODE credentials (rzp_test_*) are not configured on Edge Function secrets.',
        }),
        { status: 503, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const body = await req.json();
    const purchaseOrderId = String(body?.purchaseOrderId ?? '').trim();
    const wantsDemoCheckout = body?.demoCheckout === true;

    if (!purchaseOrderId) {
      return new Response(JSON.stringify({ error: 'purchaseOrderId is required' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // DEMO TEST CHECKOUT BRANCH (never used as live DB auth; strictly gated on server RAZORPAY_DEMO_MODE=true + rzp_test_*)
    if (wantsDemoCheckout) {
      if (!isServerDemoEnabled) {
        return new Response(
          JSON.stringify({ error: 'Server-side RAZORPAY_DEMO_MODE is not enabled.' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const demoPo = DEMO_PURCHASE_ORDER_ALLOWLIST[purchaseOrderId];
      if (!demoPo) {
        return new Response(
          JSON.stringify({ error: 'Purchase Order is not in the trusted server-side demo allowlist.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const authToken = btoa(`${razorpayKeyId}:${razorpayKeySecret}`);
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: demoPo.amountPaise,
          currency: 'INR',
          receipt: demoPo.poNumber,
          notes: {
            purchase_order_id: demoPo.poId,
            po_number: demoPo.poNumber,
            hospital_id: demoPo.hospitalId,
            environment: 'demo_test',
          },
        }),
      });

      const rzpData = await rzpRes.json();
      if (!rzpRes.ok || !rzpData?.id) {
        return new Response(
          JSON.stringify({ error: rzpData?.error?.description ?? 'Failed to create Razorpay test order.' }),
          { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const demoToken = await signDemoCheckoutToken(
        {
          orderId: rzpData.id,
          poId: demoPo.poId,
          poNumber: demoPo.poNumber,
          hospitalId: demoPo.hospitalId,
          supplierId: demoPo.supplierId,
          amountPaise: demoPo.amountPaise,
          currency: 'INR',
          exp: Date.now() + 15 * 60 * 1000,
        },
        razorpayKeySecret
      );

      return new Response(
        JSON.stringify({
          orderId: rzpData.id,
          amountPaise: demoPo.amountPaise,
          currency: 'INR',
          keyId: razorpayKeyId,
          poNumber: demoPo.poNumber,
          demoMode: true,
          demoToken,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // AUTHENTICATED LIVE-PAYMENT BRANCH (unchanged authorization & database checks)
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: profile } = await adminClient
      .from('profiles')
      .select('id, role, hospital_id, is_active')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (!profile || !profile.is_active) {
      return new Response(JSON.stringify({ error: 'Account inactive or profile missing' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (profile.role !== 'hospital_admin' && profile.role !== 'procurement_officer') {
      return new Response(
        JSON.stringify({ error: 'Only Hospital Administrators and Procurement Officers may initiate PO payments.' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { data: po, error: poErr } = await adminClient
      .from('purchase_orders')
      .select('id, po_number, hospital_id, supplier_id, status, payment_status')
      .eq('id', purchaseOrderId)
      .maybeSingle();

    if (poErr || !po) {
      return new Response(JSON.stringify({ error: 'Purchase Order not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (po.hospital_id !== profile.hospital_id) {
      return new Response(JSON.stringify({ error: 'Cross-hospital payment access denied' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (!ELIGIBLE_PO_STATUSES.includes(po.status)) {
      return new Response(
        JSON.stringify({ error: `Purchase Order status (${po.status}) is not eligible for payment.` }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (po.payment_status === 'paid') {
      return new Response(JSON.stringify({ error: 'Purchase Order is already paid.' }), {
        status: 409,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: existingPaid } = await adminClient
      .from('payment_transactions')
      .select('id')
      .eq('purchase_order_id', po.id)
      .eq('payment_status', 'paid')
      .maybeSingle();
    if (existingPaid) {
      return new Response(JSON.stringify({ error: 'Duplicate payment blocked: PO already has a paid transaction.' }), {
        status: 409,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: poItems, error: itemsErr } = await adminClient
      .from('purchase_order_items')
      .select('quantity, unit_price')
      .eq('purchase_order_id', po.id);

    if (itemsErr || !poItems || poItems.length === 0) {
      return new Response(JSON.stringify({ error: 'Purchase Order has no line items to calculate amount.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const amountPaise = computePoAmountPaise(poItems);
    if (amountPaise <= 0) {
      return new Response(JSON.stringify({ error: 'Calculated payable amount must be greater than zero.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const authToken = btoa(`${razorpayKeyId}:${razorpayKeySecret}`);
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: po.po_number,
        notes: {
          purchase_order_id: po.id,
          hospital_id: po.hospital_id,
          environment: 'test',
        },
      }),
    });

    const rzpData = await rzpRes.json();
    if (!rzpRes.ok || !rzpData?.id) {
      return new Response(
        JSON.stringify({ error: rzpData?.error?.description ?? 'Failed to create Razorpay test order.' }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const { data: tx, error: txErr } = await adminClient
      .from('payment_transactions')
      .insert({
        hospital_id: po.hospital_id,
        purchase_order_id: po.id,
        supplier_id: po.supplier_id,
        amount_paise: amountPaise,
        currency: 'INR',
        payment_provider: 'razorpay',
        razorpay_order_id: rzpData.id,
        payment_status: 'created',
        created_by: profile.id,
      })
      .select('id')
      .single();

    if (txErr || !tx) {
      return new Response(JSON.stringify({ error: 'Failed to record payment transaction.' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    await adminClient
      .from('purchase_orders')
      .update({ payment_status: 'created' })
      .eq('id', po.id)
      .neq('payment_status', 'paid');

    await adminClient.from('audit_logs').insert({
      hospital_id: po.hospital_id,
      user_id: profile.id,
      user_role: profile.role,
      action: 'PAYMENT_ORDER_CREATE',
      entity_type: 'purchase_order',
      entity_id: po.po_number,
      previous_value: po.payment_status ?? 'unpaid',
      new_value: `created:${rzpData.id}:${amountPaise}`,
      reason: 'Created Razorpay test payment order for approved Purchase Order',
    });

    return new Response(
      JSON.stringify({
        orderId: rzpData.id,
        amountPaise,
        currency: 'INR',
        keyId: razorpayKeyId,
        transactionId: tx.id,
        poNumber: po.po_number,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
