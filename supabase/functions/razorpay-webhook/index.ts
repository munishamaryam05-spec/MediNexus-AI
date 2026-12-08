// Supabase Edge Function: razorpay-webhook
// Verifies raw-body HMAC-SHA256 webhook signature using RAZORPAY_WEBHOOK_SECRET,
// prevents out-of-order status downgrades, tracks refund.created (pending) vs refund.processed (completed) vs refund.failed (failed),
// validates amount/currency, and processes events idempotently.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.47.10';
import { verifyRazorpayWebhookSignature } from '../_shared/razorpaySecurity.ts';

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 });
  }

  try {
    const webhookSecret = Deno.env.get('RAZORPAY_WEBHOOK_SECRET');
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    if (!webhookSecret) {
      return new Response(JSON.stringify({ error: 'RAZORPAY_WEBHOOK_SECRET is not configured.' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Must read raw request body BEFORE parsing JSON for HMAC-SHA256 verification
    const rawBody = await req.text();
    const signature = req.headers.get('x-razorpay-signature') ?? '';

    const valid = await verifyRazorpayWebhookSignature(rawBody, signature, webhookSecret);
    if (!valid) {
      return new Response(JSON.stringify({ error: 'Invalid webhook signature' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const payload = JSON.parse(rawBody);
    const event = String(payload?.event ?? '');
    const paymentEntity = payload?.payload?.payment?.entity;
    const orderEntity = payload?.payload?.order?.entity;
    const refundEntity = payload?.payload?.refund?.entity;

    const razorpayOrderId: string | undefined =
      paymentEntity?.order_id ?? orderEntity?.id ?? refundEntity?.order_id;
    const razorpayPaymentId: string | undefined =
      paymentEntity?.id ?? refundEntity?.payment_id;
    const eventId =
      req.headers.get('x-razorpay-event-id') ??
      `${event}:${razorpayOrderId ?? 'none'}:${razorpayPaymentId ?? 'none'}:${refundEntity?.id ?? 'none'}`;

    if (!razorpayOrderId && !razorpayPaymentId) {
      return new Response(JSON.stringify({ ok: true, ignored: true }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const query = razorpayOrderId
      ? adminClient.from('payment_transactions').select('*').eq('razorpay_order_id', razorpayOrderId).maybeSingle()
      : adminClient.from('payment_transactions').select('*').eq('razorpay_payment_id', razorpayPaymentId!).maybeSingle();

    const { data: tx } = await query;
    if (!tx) {
      return new Response(JSON.stringify({ ok: true, ignored: 'Transaction not found' }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Validate amount & currency when present in webhook payment/order entity
    const webhookAmount = paymentEntity?.amount ?? orderEntity?.amount;
    const webhookCurrency = paymentEntity?.currency ?? orderEntity?.currency;
    if (
      (webhookAmount !== undefined && Number(webhookAmount) !== Number(tx.amount_paise)) ||
      (webhookCurrency !== undefined && String(webhookCurrency).toUpperCase() !== String(tx.currency).toUpperCase())
    ) {
      return new Response(JSON.stringify({ error: 'Webhook amount or currency mismatch' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Idempotency guard: skip duplicate webhook deliveries
    const existingEvents: string[] = Array.isArray(tx.webhook_event_ids) ? tx.webhook_event_ids : [];
    if (existingEvents.includes(eventId)) {
      return new Response(JSON.stringify({ ok: true, duplicate: true }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    let nextStatus = tx.payment_status;
    let failureReason: string | null = tx.failure_reason ?? null;
    let refundReference: string | null = tx.refund_reference ?? null;
    let refundStatus: string = tx.refund_status ?? 'none';
    let notifTitle: string | null = null;
    let notifMsg: string | null = null;
    let notifPriority: 'critical' | 'high' | 'medium' = 'medium';

    if (event === 'payment.captured' || event === 'order.paid') {
      // Never overwrite an already refunded transaction due to out-of-order webhook delivery
      if (tx.payment_status !== 'refunded') {
        nextStatus = 'paid';
        failureReason = null;
        if (tx.payment_status !== 'paid') {
          notifTitle = 'Purchase Order Payment Succeeded';
          notifMsg = `Razorpay payment ${razorpayPaymentId ?? tx.razorpay_payment_id ?? ''} captured (${(tx.amount_paise / 100).toFixed(2)} INR).`;
        }
      }
    } else if (event === 'payment.authorized') {
      // Never downgrade an already paid/captured or refunded transaction to pending
      if (tx.payment_status !== 'paid' && tx.payment_status !== 'refunded') {
        nextStatus = 'pending';
        notifTitle = 'Purchase Order Payment Pending Capture';
        notifMsg = `Razorpay payment ${razorpayPaymentId ?? ''} is authorized and pending settlement.`;
      }
    } else if (event === 'payment.failed') {
      if (tx.payment_status !== 'paid' && tx.payment_status !== 'refunded') {
        nextStatus = 'failed';
        failureReason = String(paymentEntity?.error_description ?? paymentEntity?.error_reason ?? 'Payment failed');
        notifTitle = 'Purchase Order Payment Failed';
        notifMsg = `Payment attempt for order ${tx.razorpay_order_id} failed: ${failureReason}. You may retry payment.`;
        notifPriority = 'high';
      }
    } else if (event === 'refund.created') {
      // Initiated refund is 'pending' — do NOT mark payment_status as 'refunded' yet
      refundReference = String(refundEntity?.id ?? tx.refund_reference ?? 'refund');
      if (tx.refund_status !== 'processed') {
        refundStatus = 'pending';
      }
      notifTitle = 'Purchase Order Refund Initiated (Pending)';
      notifMsg = `Refund ${refundReference} (${(tx.amount_paise / 100).toFixed(2)} INR) initiated and pending confirmation.`;
    } else if (event === 'refund.processed') {
      // Completed refund
      nextStatus = 'refunded';
      refundReference = String(refundEntity?.id ?? tx.refund_reference ?? 'refund');
      refundStatus = 'processed';
      notifTitle = 'Purchase Order Refund Completed';
      notifMsg = `Refund ${refundReference} (${(tx.amount_paise / 100).toFixed(2)} INR) processed and confirmed.`;
    } else if (event === 'refund.failed') {
      // Failed refund leaves payment_status intact (paid) and marks refund_status = 'failed'
      refundReference = String(refundEntity?.id ?? tx.refund_reference ?? 'refund');
      refundStatus = 'failed';
      failureReason = String(refundEntity?.error_description ?? 'Refund failed at Razorpay');
      notifTitle = 'Purchase Order Refund Failed';
      notifMsg = `Refund ${refundReference} failed: ${failureReason}.`;
      notifPriority = 'high';
    }

    const updatedEvents = [...existingEvents, eventId];
    const nowIso = new Date().toISOString();

    await adminClient
      .from('payment_transactions')
      .update({
        razorpay_payment_id: razorpayPaymentId ?? tx.razorpay_payment_id,
        payment_status: nextStatus,
        failure_reason: failureReason,
        refund_reference: refundReference,
        refund_status: refundStatus,
        webhook_event_ids: updatedEvents,
        updated_at: nowIso,
      })
      .eq('id', tx.id);

    await adminClient
      .from('purchase_orders')
      .update({ payment_status: nextStatus })
      .eq('id', tx.purchase_order_id);

    await adminClient.from('audit_logs').insert({
      hospital_id: tx.hospital_id,
      user_id: tx.created_by,
      user_role: 'system',
      action: `PAYMENT_WEBHOOK_${event.toUpperCase().replace(/\./g, '_')}`,
      entity_type: 'payment_transaction',
      entity_id: tx.id,
      previous_value: `${tx.payment_status}:${tx.refund_status ?? 'none'}`,
      new_value: `${nextStatus}:${refundStatus}`,
      reason: `Verified Razorpay webhook event ${eventId}`,
    });

    if (notifTitle && notifMsg) {
      const { data: notif } = await adminClient
        .from('notifications')
        .insert({
          title: notifTitle,
          message: notifMsg,
          category: 'procurement',
          priority: notifPriority,
          created_by: tx.created_by,
        })
        .select('id')
        .single();

      if (notif?.id) {
        await adminClient.from('notification_recipients').insert({
          notification_id: notif.id,
          hospital_id: tx.hospital_id,
        });
      }
    }

    return new Response(JSON.stringify({ ok: true, status: nextStatus, refundStatus, eventId }), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
});
