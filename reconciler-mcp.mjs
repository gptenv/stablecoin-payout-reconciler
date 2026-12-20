import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { bodyLimit } from 'hono/body-limit';
import { example, reconcilePayouts } from './payout.mjs';

const origin = 'https://stablecoin-payout-reconciler.defcronyke.workers.dev';
const annotations = { readOnlyHint: true, openWorldHint: false };
const result = data => ({
  structuredContent: data,
  content: [{ type: 'text', text: JSON.stringify(data) }],
});

export function registerReconcilerMcp(app) {
  app.post('/mcp', bodyLimit({ maxSize: 16384 }), async c => {
    const server = new McpServer({ name: 'stablecoin-payout-reconciler', version: '1.1.0' }, {
      instructions: 'Inspect the free synthetic example and purchase requirements. Custom reports require an x402 V2 payment to the HTTP endpoint.',
    });
    server.registerTool('get_reconciliation_offer', {
      description: 'Read the Base USDC reconciliation API specification, price, example and payment instructions. No payment is made.',
      annotations, inputSchema: {},
    }, () => result({
      endpoint: origin + '/v1/reconcile', method: 'POST',
      price_usdc: '0.04', network: 'eip155:8453',
      openapi: origin + '/openapi.json', example: origin + '/example',
      payment_information: origin + '/payments',
      instructions: 'Send the JSON request to the endpoint using an x402 V2 client. Review the payment quote before authorizing it.',
      limitations: 'Compares caller-supplied receipts. Does not fetch chain data, verify finality or move funds.',
    }));
    server.registerTool('get_reconciliation_example', {
      description: 'Read a synthetic worked payout reconciliation request and expected result without payment.',
      annotations, inputSchema: {},
    }, () => result({ request: example, result: reconcilePayouts(example) }));
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined, enableJsonResponse: true,
    });
    try {
      await server.connect(transport);
      return await transport.handleRequest(c.req.raw);
    } finally {
      await server.close();
    }
  });
  app.get('/mcp', c => c.text('Use POST with an MCP Streamable HTTP client.', 405, { Allow: 'POST' }));
}
