import assert from 'node:assert/strict';
import test from 'node:test';
import { createStripeCheckoutSession, hashReport, retrieveStripePaidReport } from '../stripe-payment.mjs';

const input = { z: 2, a: { name: 'demo' } };

test('hashes the same JSON data independent of object key order', async () => {
  assert.equal(await hashReport(input), await hashReport({ a: { name: 'demo' }, z: 2 }));
});

test('creates a CAD 0.50 checkout session tied to the report hash', async () => {
  let request;
  const result = await createStripeCheckoutSession({ input, origin: 'https://example.test', secretKey: 'sk_test_unit', productName: 'Example', fetcher: async (url, init) => {
    request = { url, init };
    return { ok: true, json: async () => ({ id: 'cs_test_123', url: 'https://checkout.stripe.test/session' }) };
  } });
  const form = new URLSearchParams(request.init.body);
  assert.equal(request.url, 'https://api.stripe.com/v1/checkout/sessions');
  assert.equal(form.get('line_items[0][price_data][currency]'), 'cad');
  assert.equal(form.get('line_items[0][price_data][unit_amount]'), '50');
  assert.equal(form.get('metadata[report_hash]'), await hashReport(input));
  assert.equal(result.checkout_url, 'https://checkout.stripe.test/session');
});

test('returns a report only for a matching paid session', async () => {
  const report = { ok: true };
  const run = value => ({ report, input: value });
  const session = { payment_status: 'paid', status: 'complete', currency: 'cad', amount_total: 50, metadata: { report_hash: await hashReport(input), product_name: 'Example' } };
  const result = await retrieveStripePaidReport({ input, sessionId: 'cs_test_123', secretKey: 'sk_test_unit', productName: 'Example', run, fetcher: async () => ({ ok: true, json: async () => session }) });
  assert.deepEqual(result, { report, input });
  await assert.rejects(() => retrieveStripePaidReport({ input: { z: 3 }, sessionId: 'cs_test_123', secretKey: 'sk_test_unit', productName: 'Example', run, fetcher: async () => ({ ok: true, json: async () => session }) }), /Payment is incomplete/);
});

 test('does not call Stripe without a configured secret', async () => {
  await assert.rejects(() => createStripeCheckoutSession({ input, origin: 'https://example.test', productName: 'Example' }), /Stripe is not configured/);
});
