import { registerReconcilerMcp } from './reconciler-mcp.mjs';
import { createProductWorker } from './product-worker.mjs';
import { example, reconcilePayouts } from './payout.mjs';
import prepareLedger from './prepare-payout-ledger.mjs';
import convertLedgerCsv from './csv-to-payout-ledger.py';

const string = { type: 'string' };
const operationGuide = 'https://github.com/defcron/release-data-qa-mcp/tree/main/examples/base-payout-receipt#reconcile-one-erc-4337-payout-operation';
const schema = {
  type: 'object', required: ['expected', 'receipts'],
  properties: {
    expected: { type: 'array', minItems: 1, maxItems: 200, items: {
      type: 'object', required: ['reference', 'transaction_hash', 'recipient', 'amount_micros'],
      properties: { reference: string, transaction_hash: string,
        log_index: { type: 'string', description: 'Optional exact transaction log index as a hexadecimal quantity' },
        recipient: string, amount_micros: { type: 'string', description: 'USDC base units as a positive integer string' } },
    }},
    receipts: { type: 'array', maxItems: 200, items: {
      type: 'object', required: ['transactionHash', 'status', 'logs'],
      properties: { transactionHash: string, status: { enum: ['0x0', '0x1'] },
        logs: { type: 'array', items: { type: 'object' } } },
    }},
  },
};

const app = createProductWorker({
  operationId: 'reconcile_base_usdc',
  name: 'Stablecoin Payout Reconciler',
  path: '/v1/reconcile',
  description: 'Reconcile up to 200 expected Base USDC payouts against supplied transaction receipts. Match by transaction, recipient and amount, or supply an explicit log index.',
  price: '0.04', example, schema, run: reconcilePayouts,
  verificationReceipt: 'https://lumierepaycheck.org/v1/test-receipts?id=rcpt_02f74b03f6c64ab28ba2&url=https%3A%2F%2Fstablecoin-payout-reconciler.defcronyke.workers.dev%2Fv1%2Freconcile',
  guide: [
    { href: '/tools/prepare-payout-ledger.mjs', label: 'Download the Base receipt fetcher' },
    { href: '/tools/csv-to-payout-ledger.py', label: 'Download the payout ledger CSV converter' },
    { href: operationGuide, label: 'Reconcile one ERC-4337 payout operation' },
  ],
  review: { href: '/team-review', label: 'Book a C$1,000 Base USDC payout review' },
  privacy: 'Compares supplied Base receipt data only. It makes no RPC calls, checks no finality, stores no inputs, and cannot move funds.',
});

app.get('/tools/prepare-payout-ledger.mjs', c => c.text(prepareLedger, 200, {
  'Content-Disposition': 'attachment; filename="prepare-payout-ledger.mjs"',
}));
app.get('/tools/csv-to-payout-ledger.py', c => c.text(convertLedgerCsv, 200, {
  'Content-Disposition': 'attachment; filename="csv-to-payout-ledger.py"',
}));

app.get('/example/payout-ledger', c => {
  const { log_index: _index, ...ledgerRow } = example.expected[0];
  const request = { expected: [ledgerRow], receipts: example.receipts };
  return c.json({ request, result: reconcilePayouts(request) });
});

const safeBatch = structuredClone(example);
const [firstPayout] = safeBatch.expected;
const [firstTransfer] = safeBatch.receipts[0].logs;
const secondRecipient = `0x${'3'.repeat(40)}`;
const unexpectedRecipient = `0x${'4'.repeat(40)}`;
safeBatch.expected.push({
  ...firstPayout, reference: 'synthetic-payout-02', log_index: '0x4',
  recipient: secondRecipient, amount_micros: '2000000',
});
for (const [index, recipient, amount] of [
  ['0x4', secondRecipient, 1900000],
  ['0x5', unexpectedRecipient, 500000],
]) {
  safeBatch.receipts[0].logs.push({
    ...firstTransfer, logIndex: index,
    topics: [...firstTransfer.topics.slice(0, 2), `0x${recipient.slice(2).padStart(64, '0')}`],
    data: `0x${amount.toString(16).padStart(64, '0')}`,
  });
}
app.get('/example/safe-batch', c => c.json({ request: safeBatch, result: reconcilePayouts(safeBatch) }));

const reviewSubject = encodeURIComponent('Base USDC payout reconciliation pilot');
const reviewBrief = encodeURIComponent([
  'Batch date and approximate row count:', 'Ledger export format:', 'What you need reconciled:',
].join('\r\n'));

app.get('/team-review', c => c.html(`<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>Base USDC Payout Reconciliation Pilot</title>
<style>body { max-width: 46rem; margin: 3rem auto; padding: 0 1.25rem; font: 1rem/1.55 system-ui; }</style>
<main>
  <h1>Base USDC Payout Reconciliation Pilot</h1>
  <p><strong>C$1,000 fixed fee</strong> to reconcile one finalized Base USDC batch of up to 200 expected transfers.</p>
  <p>I compare a redacted export of your expected payouts with native USDC transfer logs. The report shows which rows matched and flags missing, failed, extra, or mismatched transfers.</p>
  <h2>What you receive</h2>
  <ul>
    <li>A reconciliation report with transaction and transfer references.</li>
    <li>Reusable commands for your CSV or JSON export and one retest on a corrected ledger within five business days.</li>
  </ul>
  <p><a href="/tools/csv-to-payout-ledger.py">Download the CSV converter</a> · <a href="/tools/prepare-payout-ledger.mjs">Download the receipt fetcher</a> · <a href="/example/payout-ledger">Try the free automated example</a> · <a href="/example/safe-batch">See a synthetic Safe payout batch with reconciliation exceptions</a></p>
  <p><a href="${operationGuide}">See a worked short-payment example for one ERC-4337 user operation</a>.</p>
  <h2>Book the pilot</h2>
  <p>Email the batch date, approximate row count, and export format. I confirm the scope and agree on a private channel before you send a ledger. Use opaque references and remove customer names and other unrelated fields.</p>
  <p>Payment is due before work starts. Delivery is within two business days of receiving payment and the agreed files. The pilot requires no wallet credentials or access to funds.</p>
  <p><a href="mailto:jeremy@jeremycarter.ca?subject=${reviewSubject}&amp;body=${reviewBrief}">Email Jeremy to book</a> · <a href="/">Use the automated comparison</a></p>
  <h2>Order with USDC</h2>
  <p>The separate <a href="https://wurk.fun/store/80dbf69a-be8b-4309-9dcf-86173458c168">WURK listing</a> shows a US$1,000 price including the platform fee. Confirm the payment amount on the checkout screen. WURK releases the seller payment after buyer approval.</p>
</main>
</html>`));

registerReconcilerMcp(app);

export default app;
