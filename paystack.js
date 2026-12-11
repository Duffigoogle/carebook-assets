import crypto from 'node:crypto';
import { ApiError } from '../utils/ApiError.js';

const baseUrl = () => process.env.PAYSTACK_BASE_URL || 'https://api.paystack.co';

async function call(path, options = {}) {
  const res = await fetch(`${baseUrl()}${path}`, {
    ...options,
    headers: {
      // The secret key stays here on the server. It must never reach React.
      Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
      'Content-Type': 'application/json',
    },
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.status === false) {
    throw new ApiError(502, body.message || 'Paystack could not process this request');
  }
  return body.data;
}

export const initializeTransaction = ({ email, amount, reference, callbackUrl, metadata }) =>
  call('/transaction/initialize', {
    method: 'POST',
    body: JSON.stringify({ email, amount, reference, callback_url: callbackUrl, metadata }),
  });

export const verifyTransaction = (reference) =>
  call(`/transaction/verify/${encodeURIComponent(reference)}`);

export const refundTransaction = (reference) =>
  call('/refund', { method: 'POST', body: JSON.stringify({ transaction: reference }) });

// Proves a webhook really came from Paystack: HMAC-SHA512 of the raw body.
export function isValidSignature(rawBody, signature) {
  if (typeof signature !== 'string') return false;
  const expected = crypto
    .createHmac('sha512', process.env.PAYSTACK_SECRET_KEY)
    .update(rawBody)
    .digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
