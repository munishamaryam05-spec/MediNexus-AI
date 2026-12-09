// Supabase Edge Function: verify-razorpay-payment
// 1. Live mode: authenticates caller JWT, verifies HMAC signature, and verifies Razorpay Payments API ('captured', amount, currency).
// 2. Hackathon Demo Test Mode (ONLY when RAZORPAY_DEMO_MODE=true AND rzp_test_*):
//    validates signed short-lived demoToken, verifies Razorpay HMAC signature, AND verifies Razorpay Payments API
//    ('captured', order_id, amount, currency) without mutating live DB tables.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';
import {
  isTestModeRazorpayKey,
  verifyDemoCheckoutToken,
  verifyRazorpayPaymentSignature,
} from '../_shared/razorpaySecurity.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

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
      return new Response(JSON.stringify({ error: 'Razorpay TEST MODE secrets not configured.' }), {
        status: 503,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    const razorpayOrderId = String(body?.razorpay_order_id ?? '').trim();
    const razorpayPaymentId = String(body?.razorpay_payment_id ?? '').trim();
    const razorpaySignature = String(body?.razorpay_signature ?? '').trim();
    const wantsDemoCheckout = body?.demoCheckout === true;
    const demoToken = String(body?.demoToken ?? '').trim();

    if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return new Response(JSON.stringify({ error: 'Missing Razorpay verification parameters.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // DEMO TEST VERIFICATION BRANCH (requires server RAZORPAY_DEMO_MODE=true + rzp_test_* + valid signed demoToken)
    if (wantsDemoCheckout || demoToken) {
      if (!isServerDemoEnabled) {
        return new Response(
          JSON.stringify({ error: 'Server-side RAZORPAY_DEMO_MODE is not enabled.' }),
          { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const tokenPayload = await verifyDemoCheckoutToken(demoToken, razorpayKeySecret);
      if (!tokenPayload || tokenPayload.orderId !== razorpayOrderId) {
        return new Response(
          JSON.stringify({ error: 'Invalid, expired, or mismatched demo checkout token.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const validSignature = await verifyRazorpayPaymentSignature(
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
        razorpayKeySecret
      );
      if (!validSignature) {
        return new Response(JSON.stringify({ error: 'Invalid Razorpay payment signature.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const authToken = btoa(`${razorpayKeyId}:${razorpayKeySecret}`);
      const rzpPayRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}`, {
        method: 'GET',
        headers: { Authorization: `Basic ${authToken}` },
      });
      if (!rzpPayRes.ok) {
        return new Response(
          JSON.stringify({ error: 'Unable to confirm payment status with Razorpay server API.' }),
          { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const rzpPayment = await rzpPayRes.json();
      if (
        rzpPayment?.id !== razorpayPaymentId ||
        rzpPayment?.order_id !== razorpayOrderId ||
        Number(rzpPayment?.amount) !== Number(tokenPayload.amountPaise) ||
        String(rzpPayment?.currency ?? '').toUpperCase() !== 'INR'
      ) {
        return new Response(
          JSON.stringify({ error: 'Demo payment metadata or amount mismatch detected by server verification.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const rzpStatus = String(rzpPayment?.status ?? '').toLowerCase();
      if (rzpStatus !== 'captured') {
        const mappedStatus = rzpStatus === 'failed' ? 'failed' : 'pending';
        return new Response(
          JSON.stringify({
            ok: mappedStatus === 'pending',
            status: mappedStatus,
            demoMode: true,
            poId: tokenPayload.poId,
            poNumber: tokenPayload.poNumber,
            razorpayOrderId,
            razorpayPaymentId,
            message:
              mappedStatus === 'pending'
                ? 'Test payment authorized and awaiting capture.'
                : String(rzpPayment?.error_description ?? 'Test payment failed at Razorpay.'),
          }),
          { status: mappedStatus === 'failed' ? 402 : 202, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({
          ok: true,
          status: 'paid',
          demoMode: true,
          transactionId: `demo-tx-${razorpayPaymentId}`,
          poId: tokenPayload.poId,
          poNumber: tokenPayload.poNumber,
          hospitalId: tokenPayload.hospitalId,
          supplierId: tokenPayload.supplierId,
          amountPaise: tokenPayload.amountPaise,
          currency: 'INR',
          razorpayOrderId,
          razorpayPaymentId,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // AUTHENTICATED LIVE-PAYMENT BRANCH (unchanged)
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
      return new Response(JSON.stringify({ error: 'Account inactive or missing' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (profile.role !== 'hospital_admin' && profile.role !== 'procurement_officer') {
      return new Response(JSON.stringify({ error: 'Unauthorized role for payment verification' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: tx } = await adminClient
      .from('payment_transactions')
      .select('*')
      .eq('razorpay_order_id', razorpayOrderId)
      .maybeSingle();

    if (!tx) {
      return new Response(JSON.stringify({ error: 'Payment transaction not found.' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (tx.hospital_id !== profile.hospital_id) {
      return new Response(JSON.stringify({ error: 'Cross-hospital payment verification denied.' }), {
        status: 403,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (tx.payment_status === 'paid' && tx.razorpay_payment_id === razorpayPaymentId) {
      return new Response(
        JSON.stringify({ ok: true, idempotent: true, status: 'paid', transactionId: tx.id }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const validSignature = await verifyRazorpayPaymentSignature(
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      razorpayKeySecret
    );

    if (!validSignature) {
      await adminClient.from('audit_logs').insert({
        hospital_id: tx.hospital_id,
        user_id: profile.id,
        user_role: profile.role,
        action: 'PAYMENT_SIGNATURE_INVALID',
        entity_type: 'payment_transaction',
        entity_id: tx.id,
        previous_value: tx.payment_status,
        new_value: 'signature_rejected',
        reason: 'Razorpay payment signature verification failed',
      });
      return new Response(JSON.stringify({ error: 'Invalid Razorpay payment signature.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const authToken = btoa(`${razorpayKeyId}:${razorpayKeySecret}`);
    const rzpPayRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(razorpayPaymentId)}`, {
      method: 'GET',
      headers: { Authorization: `Basic ${authToken}` },
    });

    if (!rzpPayRes.ok) {
      return new Response(
        JSON.stringify({ error: 'Unable to confirm payment status with Razorpay server API.' }),
        { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const rzpPayment = await rzpPayRes.json();

    if (
      rzpPayment?.id !== razorpayPaymentId ||
      rzpPayment?.order_id !== razorpayOrderId ||
      Number(rzpPayment?.amount) !== Number(tx.amount_paise) ||
      String(rzpPayment?.currency ?? '').toUpperCase() !== String(tx.currency).toUpperCase()
    ) {
      await adminClient.from('audit_logs').insert({
        hospital_id: tx.hospital_id,
        user_id: profile.id,
        user_role: profile.role,
        action: 'PAYMENT_VERIFICATION_MISMATCH',
        entity_type: 'payment_transaction',
        entity_id: tx.id,
        previous_value: tx.payment_status,
        new_value: 'mismatch_rejected',
        reason: 'Razorpay payment ID, order ID, amount, or currency did not match stored transaction',
      });
      return new Response(
        JSON.stringify({ error: 'Payment metadata or amount mismatch detected by server verification.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const nowIso = new Date().toISOString();
    const rzpStatus = String(rzpPayment?.status ?? '').toLowerCase();

    if (rzpStatus !== 'captured') {
      const mappedStatus = rzpStatus === 'failed' ? 'failed' : 'pending';
      const failureReason =
        rzpStatus === 'failed'
          ? String(rzpPayment?.error_description ?? rzpPayment?.error_reason ?? 'Payment failed at Razorpay')
          : null;

      await adminClient
        .from('payment_transactions')
        .update({
          razorpay_payment_id: razorpayPaymentId,
          payment_status: mappedStatus,
          failure_reason: failureReason,
          updated_at: nowIso,
        })
        .eq('id', tx.id);

      await adminClient
        .from('purchase_orders')
        .update({ payment_status: mappedStatus })
        .eq('id', tx.purchase_order_id)
        .neq('payment_status', 'paid');

      return new Response(
        JSON.stringify({
          ok: mappedStatus === 'pending',
          status: mappedStatus,
          transactionId: tx.id,
          razorpayPaymentId,
          message:
            mappedStatus === 'pending'
              ? 'Payment is authorized and awaiting capture/webhook confirmation.'
              : failureReason,
        }),
        { status: mappedStatus === 'failed' ? 402 : 202, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    await adminClient
      .from('payment_transactions')
      .update({
        razorpay_payment_id: razorpayPaymentId,
        payment_status: 'paid',
        failure_reason: null,
        updated_at: nowIso,
      })
      .eq('id', tx.id);

    await adminClient
      .from('purchase_orders')
      .update({ payment_status: 'paid' })
      .eq('id', tx.purchase_order_id);

    await adminClient.from('audit_logs').insert({
      hospital_id: tx.hospital_id,
      user_id: profile.id,
      user_role: profile.role,
      action: 'PAYMENT_VERIFIED_PAID',
      entity_type: 'payment_transaction',
      entity_id: tx.id,
      previous_value: tx.payment_status,
      new_value: `paid:${razorpayPaymentId}`,
      reason: 'Razorpay HMAC signature and server-side payment.status=captured verified',
    });

    const { data: notif } = await adminClient
      .from('notifications')
      .insert({
        title: 'Purchase Order Payment Confirmed',
        message: `Test payment ${razorpayPaymentId} (${(tx.amount_paise / 100).toFixed(2)} INR) captured and verified.`,
        category: 'procurement',
        priority: 'medium',
        created_by: profile.id,
      })
      .select('id')
      .single();

    if (notif?.id) {
      await adminClient.from('notification_recipients').insert({
        notification_id: notif.id,
        hospital_id: tx.hospital_id,
      });
    }

    return new Response(
      JSON.stringify({
        ok: true,
        status: 'paid',
        transactionId: tx.id,
        razorpayPaymentId,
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
