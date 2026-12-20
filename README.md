# Stablecoin Payout Reconciler

[![x402 Doctor trust](https://x402-doctor.fizzl.eu/badge.svg?url=https%3A%2F%2Fstablecoin-payout-reconciler.defcronyke.workers.dev%2Fv1%2Freconcile)](https://x402-doctor.fizzl.eu/trust?url=https%3A%2F%2Fstablecoin-payout-reconciler.defcronyke.workers.dev%2Fv1%2Freconcile)

Compare an expected Base USDC payout ledger with transaction receipt logs supplied by the caller. The service reports matches and exceptions but does not fetch blockchain data itself, confirm finality, or move funds.

## Try the hosted service

The [free example](https://stablecoin-payout-reconciler.defcronyke.workers.dev/example) returns a request and its expected result. Inspect it before paying.

```bash
curl -fsS https://stablecoin-payout-reconciler.defcronyke.workers.dev/example > example.json
jq '.request' example.json > request.json
jq '.result' example.json
```

Replace the example data with your expected payouts and Base transaction receipts to prepare your own request. Each expected payout needs a unique reference, transaction hash, recipient, and positive integer amount in USDC micro-units. Supply the receipt status and logs for each transaction. The service compares supplied evidence and does not independently verify chain finality.

An unsigned request to the paid route returns the x402 payment requirements. This command does not include payment credentials.

```bash
curl -i https://stablecoin-payout-reconciler.defcronyke.workers.dev/v1/reconcile \
  -H 'Content-Type: application/json' --data-binary @request.json
```

To purchase a report, use an x402 V2 client funded with USDC on Base and submit the same JSON to that route. The configured price is 0.04 USDC per call. Review the quoted recipient and amount in your client before authorizing payment. Receipt data is supplied by the caller.

[OpenAPI specification](https://stablecoin-payout-reconciler.defcronyke.workers.dev/openapi.json) · [Payment options](https://stablecoin-payout-reconciler.defcronyke.workers.dev/payments)

## MCP discovery

Connect a Streamable HTTP MCP client to
`https://gptenv-x402-catalog.defcronyke.workers.dev/reconciler/mcp`.
The read-only tools `get_reconciliation_offer` and
`get_reconciliation_example` return purchase instructions and a synthetic
worked example. Custom reconciliation calls use the paid HTTP endpoint.

The hosted MCP adapter runs in the [x402 catalog](https://github.com/gptenv/x402-services).
The adapter in this repository can also be registered on the standalone Worker.

## Payment methods

Automated comparisons use x402 V2 at `/v1/reconcile` and cost 0.04 USDC on Base. `/payments` lists other ways to arrange payment: ETH/EVM transfer, Bitcoin, PayPal, and Interac e-Transfer. Manual transfers require an agreed chain, asset, and amount before payment and are reviewed separately from API calls.

Stripe checkout is not configured. Connect the SaladFinder Stripe account and add the appropriate secret before offering Stripe checkout.

## Stripe checkout API

`POST /v1/stripe-checkout` accepts the same JSON input as the paid x402 endpoint and creates a CAD $0.50 Stripe Checkout Session. After Checkout, submit the exact same input and the returned session ID to `POST /v1/stripe-result`. The report is returned only after Stripe confirms the session is paid, complete, CAD $0.50, and bound to the same input hash. Inputs are not stored.

Set the SaladFinder `STRIPE_SECRET_KEY` Worker secret with `npx wrangler secret put STRIPE_SECRET_KEY` before enabling Checkout. This Stripe connection still requires reauthentication; without the secret, Checkout returns HTTP 503.

## Local development

Install with `npm ci`, run `npm test`, and build with `npm run build`. Configure `PAY_TO` and the facilitator before deploying with Wrangler.

The worker source was reconstructed from the deployed Worker source map before this maintenance change. The original deployment had no matching local checkout or GitHub repository.
