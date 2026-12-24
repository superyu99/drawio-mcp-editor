import test from 'node:test';
import assert from 'node:assert/strict';
import {ensureEditor} from '../src/ensure-editor.js';
import {serveSnapshotRequest} from '../src/official-snapshot.js';

test('reuse compatible service without starting a child', async function()
{
  assert.equal(await ensureEditor(null, {}, async function() { return true; }, assert.fail), 'http://127.0.0.1:41391');
});

test('start once on refusal and reuse on subsequent checks', async function()
{
  let started = 0;
  const args = ['assets', {DRAWIO_LOCAL_EDITOR_PORT:'42421'}, function() { return started > 0; },
    function(port) { assert.equal(port, 42421); started++; }, function() {}];
  assert.equal(await ensureEditor(...args), await ensureEditor(...args));
  assert.equal(started, 1);
});

test('bounded failed startup and no fallback on incompatible service', async function()
{
  let starts = 0;
  await assert.rejects(ensureEditor('assets', {}, function() { return false; }, function() { starts++; }, function() {}), /did not start/);
  assert.equal(starts, 1);
  await assert.rejects(ensureEditor('assets', {}, function() { throw new Error('conflict'); }, assert.fail), /conflict/);
});

test('snapshot interception provides the harness and rejects other origins', async function()
{
  const cdp = {send(method, args) { return {method, ...args}; }};
  function request(url)
  {
    return serveSnapshotRequest(cdp, '', {requestId:'1', request:{method:'GET', url}});
  }
  const result = await request('https://drawio.invalid/__drawio_snapshot__.html');
  assert.match(Buffer.from(result.body, 'base64').toString(), /__drawioStartExport/);
  assert.equal((await request('https://other.invalid/')).method, 'Fetch.failRequest');
});
