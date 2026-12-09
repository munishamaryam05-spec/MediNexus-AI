// Shared Razorpay cryptographic verification & server-side amount helpers (Web Crypto API).
// Strictly enforces TEST MODE ONLY (rzp_test_*) and constant-time HMAC-SHA256 verification.

export function isTestModeRazorpayKey(keyId: string | undefined | null): boolean {
  return Boolean(keyId && keyId.startsWith('rzp_test_'));
}

export function computePoAmountPaise(items: Array<{ quantity: number; unit_price: number }>): number {
  const totalInr = items.reduce((sum, item) => {
    const qty = Number(item.quantity);
    const price = Number(item.unit_price);
    if (!Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price < 0) return sum;
    return sum + qty * price;
  }, 0);
  return Math.round(totalInr * 100);
}

export async function computeHmacSha256Hex(message: string, secret: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuffer = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return Array.from(new Uint8Array(sigBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyRazorpayPaymentSignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  signature: string,
  keySecret: string
): Promise<boolean> {
  if (!razorpayOrderId || !razorpayPaymentId || !signature || !keySecret) return false;
  const expected = await computeHmacSha256Hex(`${razorpayOrderId}|${razorpayPaymentId}`, keySecret);
  return timingSafeEqualHex(expected, signature.trim().toLowerCase());
}

export async function verifyRazorpayWebhookSignature(
  rawBody: string,
  webhookSignature: string,
  webhookSecret: string
): Promise<boolean> {
  if (!rawBody || !webhookSignature || !webhookSecret) return false;
  const expected = await computeHmacSha256Hex(rawBody, webhookSecret);
  return timingSafeEqualHex(expected, webhookSignature.trim().toLowerCase());
}

// Trusted server-side allowlist of eligible demonstration Purchase Orders (derived from SEED_PURCHASE_ORDERS).
// Client-supplied amounts are NEVER accepted.
export interface DemoAllowlistedPo {
  poId: string;
  poNumber: string;
  hospitalId: string;
  supplierId: string;
  amountPaise: number;
  currency: 'INR';
}

export const DEMO_PURCHASE_ORDER_ALLOWLIST: Record<string, DemoAllowlistedPo> = {
  'po-1': {
    poId: 'po-1',
    poNumber: 'PO-2026-0411',
    hospitalId: 'hosp-a',
    supplierId: 'sup-1',
    amountPaise: 192000 * 100,
    currency: 'INR',
  },
  'po-2': {
    poId: 'po-2',
    poNumber: 'PO-2026-0419',
    hospitalId: 'hosp-a',
    supplierId: 'sup-3',
    amountPaise: 370000 * 100,
    currency: 'INR',
  },
  'po-3': {
    poId: 'po-3',
    poNumber: 'PO-2026-0422',
    hospitalId: 'hosp-c',
    supplierId: 'sup-2',
    amountPaise: 77500 * 100,
    currency: 'INR',
  },
};

export interface DemoCheckoutTokenPayload {
  orderId: string;
  poId: string;
  poNumber: string;
  hospitalId: string;
  supplierId: string;
  amountPaise: number;
  currency: 'INR';
  exp: number;
}

export async function signDemoCheckoutToken(
  payload: DemoCheckoutTokenPayload,
  secret: string
): Promise<string> {
  const encodedPayload = btoa(JSON.stringify(payload));
  const sig = await computeHmacSha256Hex(encodedPayload, secret);
  return `${encodedPayload}.${sig}`;
}

export async function verifyDemoCheckoutToken(
  token: string,
  secret: string
): Promise<DemoCheckoutTokenPayload | null> {
  if (!token || !secret || !token.includes('.')) return null;
  const [encodedPayload, sig] = token.split('.');
  if (!encodedPayload || !sig) return null;
  const expectedSig = await computeHmacSha256Hex(encodedPayload, secret);
  if (!timingSafeEqualHex(expectedSig, sig.trim().toLowerCase())) return null;
  try {
    const parsed = JSON.parse(atob(encodedPayload)) as DemoCheckoutTokenPayload;
    if (!parsed?.orderId || !parsed?.poId || !parsed?.amountPaise || parsed.currency !== 'INR') return null;
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}
