import assert from 'node:assert/strict';
import test from 'node:test';
import { Hono } from 'hono';
import { registerReconcilerMcp } from '../reconciler-mcp.mjs';

test('MCP exposes read-only offer and example without payment', async () => {
  const app = new Hono();
  registerReconcilerMcp(app);
  async function rpc(method, params = {}) {
    const response = await app.request('/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    assert.equal(response.status, 200);
    return (await response.json()).result;
  }
  const init = await rpc('initialize', {
    protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'test', version: '1' },
  });
  assert.equal(init.serverInfo.name, 'stablecoin-payout-reconciler');
  const tools = await rpc('tools/list');
  assert.deepEqual(tools.tools.map(t => t.name).sort(), ['get_reconciliation_example', 'get_reconciliation_offer']);
  const offer = await rpc('tools/call', { name: 'get_reconciliation_offer', arguments: {} });
  assert.equal(offer.structuredContent.price_usdc, '0.04');
  const example = await rpc('tools/call', { name: 'get_reconciliation_example', arguments: {} });
  assert.ok(example.structuredContent.request.expected.length);
  assert.ok(example.structuredContent.result);
  assert.equal((await app.request('/mcp')).status, 405);
});
