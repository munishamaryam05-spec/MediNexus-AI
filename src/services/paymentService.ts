import { SupabaseClient } from '@supabase/supabase-js';
import { DATA_MODE, supabase } from '@/integrations/supabase/client';
import { PaymentTransaction } from '@/types';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (resp: Record<string, unknown>) => void) => void;
    };
  }
}

export function isDemoTestPaymentMode(): boolean {
  return (
    DATA_MODE === 'demo' &&
    import.meta.env.VITE_ENABLE_TEST_PAYMENTS === 'true' &&
    Boolean(supabase)
  );
}

export function isPaymentModuleEnabled(
  dataMode: string = DATA_MODE,
  enableTestPayments: unknown = import.meta.env.VITE_ENABLE_TEST_PAYMENTS,
  hasSupabaseClient: boolean = Boolean(supabase)
): boolean {
  const isLivePaymentEnabled =
    DATA_MODE === 'supabase' &&
    dataMode === 'supabase' &&
    enableTestPayments === 'true' &&
    hasSupabaseClient;
  const isDemoEnabled =
    dataMode === 'demo' &&
    enableTestPayments === 'true' &&
    hasSupabaseClient;
  return isLivePaymentEnabled || isDemoEnabled;
}

export async function fetchPaymentTransactions(client: SupabaseClient): Promise<PaymentTransaction[]> {
  const { data, error } = await client
    .from('payment_transactions')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error || !data) return [];
  return data as PaymentTransaction[];
}

export async function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (window.Razorpay) return true;

  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export interface InitiatePaymentParams {
  purchaseOrderId: string;
  hospitalName: string;
  supplierName: string;
  userName: string;
  userEmail: string;
  onStatusChange?: (state: 'creating_order' | 'checkout_open' | 'verifying' | 'paid' | 'failed', message?: string) => void;
}

export async function initiatePurchaseOrderPayment(
  params: InitiatePaymentParams
): Promise<{
  ok: boolean;
  status?: 'paid' | 'failed' | 'pending';
  error?: string;
  transactionId?: string;
  verifiedTransaction?: PaymentTransaction;
}> {
  if (!isPaymentModuleEnabled() || !supabase) {
    return {
      ok: false,
      error: 'Razorpay payments are disabled (VITE_ENABLE_TEST_PAYMENTS is not enabled).',
    };
  }

  const demoCheckout = isDemoTestPaymentMode();
  params.onStatusChange?.('creating_order', 'Validating Purchase Order and creating Razorpay test order...');

  const { data: orderData, error: orderErr } = await supabase.functions.invoke('create-razorpay-order', {
    body: {
      purchaseOrderId: params.purchaseOrderId,
      ...(demoCheckout ? { demoCheckout: true } : {}),
    },
  });

  if (orderErr || !orderData?.orderId || !orderData?.keyId) {
    const msg = orderErr?.message || orderData?.error || 'Unable to create Razorpay test order.';
    params.onStatusChange?.('failed', msg);
    return { ok: false, status: 'failed', error: msg };
  }

  // Defense-in-depth: strictly reject any non-test Razorpay key on frontend
  if (!String(orderData.keyId).startsWith('rzp_test_')) {
    const msg = 'Blocked: Only Razorpay TEST MODE (rzp_test_*) is permitted.';
    params.onStatusChange?.('failed', msg);
    return { ok: false, status: 'failed', error: msg };
  }

  const loaded = await loadRazorpayCheckoutScript();
  if (!loaded || !window.Razorpay) {
    const msg = 'Unable to load Razorpay Checkout SDK.';
    params.onStatusChange?.('failed', msg);
    return { ok: false, status: 'failed', error: msg };
  }

  params.onStatusChange?.('checkout_open', `Razorpay Test Checkout opened for ${orderData.poNumber}`);

  return new Promise((resolve) => {
    const rzp = new window.Razorpay!({
      key: orderData.keyId,
      amount: orderData.amountPaise,
      currency: 'INR',
      name: demoCheckout ? 'MediNexus AI (Test Demo)' : 'MediNexus AI',
      description: `PO ${orderData.poNumber} — ${params.supplierName}`,
      order_id: orderData.orderId,
      prefill: {
        name: params.userName,
        email: params.userEmail,
      },
      notes: {
        hospital: params.hospitalName,
        po_number: orderData.poNumber,
      },
      theme: {
        color: '#087F75',
      },
      modal: {
        ondismiss: () => {
          params.onStatusChange?.('failed', 'Checkout closed before completing payment.');
          resolve({ ok: false, status: 'pending', error: 'Checkout closed before payment completion.' });
        },
      },
      handler: async (response: {
        razorpay_order_id?: string;
        razorpay_payment_id?: string;
        razorpay_signature?: string;
      }) => {
        params.onStatusChange?.('verifying', 'Verifying Razorpay payment signature & captured status on server...');
        const { data: verifyData, error: verifyErr } = await supabase!.functions.invoke(
          'verify-razorpay-payment',
          {
            body: {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              ...(demoCheckout ? { demoCheckout: true, demoToken: orderData.demoToken } : {}),
            },
          }
        );

        if (verifyErr || !verifyData?.ok) {
          const msg = verifyErr?.message || verifyData?.error || 'Server-side payment verification failed.';
          params.onStatusChange?.('failed', msg);
          resolve({ ok: false, status: 'failed', error: msg });
          return;
        }

        if (verifyData.status === 'pending') {
          params.onStatusChange?.(
            'verifying',
            verifyData.message ?? 'Payment authorized and pending capture/webhook confirmation.'
          );
          resolve({ ok: true, status: 'pending', transactionId: verifyData.transactionId });
          return;
        }

        const nowIso = new Date().toISOString();
        const verifiedTransaction: PaymentTransaction | undefined = verifyData.demoMode
          ? {
              id: verifyData.transactionId,
              hospital_id: verifyData.hospitalId,
              purchase_order_id: verifyData.poId,
              supplier_id: verifyData.supplierId,
              amount_paise: verifyData.amountPaise,
              currency: 'INR',
              payment_provider: 'razorpay',
              razorpay_order_id: verifyData.razorpayOrderId,
              razorpay_payment_id: verifyData.razorpayPaymentId,
              payment_status: 'paid',
              created_by: params.userEmail,
              created_at: nowIso,
              updated_at: nowIso,
            }
          : undefined;

        params.onStatusChange?.('paid', `Payment verified (${verifyData.razorpayPaymentId}).`);
        resolve({
          ok: true,
          status: 'paid',
          transactionId: verifyData.transactionId,
          verifiedTransaction,
        });
      },
    });

    rzp.on('payment.failed', (errResp: Record<string, unknown>) => {
      const errObj = errResp?.error as { description?: string } | undefined;
      const msg = errObj?.description ?? 'Razorpay test payment failed.';
      params.onStatusChange?.('failed', msg);
      resolve({ ok: false, status: 'failed', error: msg });
    });

    rzp.open();
  });
}
