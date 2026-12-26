import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

test('stdio: concurrent clients share by full name, reconnect, expire and opt out', { timeout: 30000 }, async function(t)
{
  const group = randomUUID();
  async function open(shared = '1')
  {
    const client = new Client({ name: 'probe', version: '1' });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [fileURLToPath(new URL('../src/index.js', import.meta.url)), '--stdio'],
      env: { ...process.env, DRAWIO_SESSION_GROUP: group, DRAWIO_SHARED_STDIO: shared,
        DRAWIO_STDIO_IDLE_MS: '2000', DRAWIO_OFFLINE: '0', DRAWIO_VIEWER_EDITOR_URL: 'http://127.0.0.1:41391' }
    });
    t.after(function() { return client.close(); });
    await client.connect(transport);
    return client;
  }
  async function call(client, name, args = {})
  {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError, result.content[0].text);
    return result.content[0].text;
  }
  const [a, b] = await Promise.all([open(), open()]);
  const xml = '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel>';
  const args = { name: 'probe', xml };
  const first = JSON.parse(await call(a, 'create_diagram', args)).name;
  assert.equal(JSON.parse(await call(b, 'list_diagrams')).diagrams[0].name, first);
  const second = JSON.parse(await call(b, 'create_diagram', args)).name;
  assert.notEqual(first, second);
  await call(a, 'update_diagram', { name: first, xml: xml.replace('<root>', '<root>' + ' '.repeat(500000)) });
  await a.close();
  assert.ok((await call(b, 'get_current_diagram', { name: first })).length > 500000);
  assert.equal(await call(b, 'get_current_diagram', { name: second }), xml);
  const isolated = await open('0');
  assert.deepEqual(JSON.parse(await call(isolated, 'list_diagrams')).diagrams, []);
  await isolated.close();
  await b.close();
  const c = await open();
  assert.equal(await call(c, 'get_current_diagram', { name: second }), xml);
  await c.close();
  await delay(2400);
  assert.deepEqual(JSON.parse(await call(await open(), 'list_diagrams')).diagrams, []);
});
