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
