import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const windows = process.platform === 'win32';
const id = createHash('sha256').update(JSON.stringify([import.meta.url, os.homedir(),
  process.env.DRAWIO_VIEWER_EDITOR_URL, process.env.DRAWIO_EDITOR_DIR,
  process.env.DRAWIO_OFFLINE, process.env.DRAWIO_SESSION_GROUP])).digest('hex').slice(0, 20);
const dir = path.join(os.tmpdir(), windows ? 'drawio-ipc' : `drawio-ipc-${process.getuid()}`);
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const stat = fs.lstatSync(dir);
if (!stat.isDirectory() || (!windows && (stat.uid !== process.getuid() || (stat.mode & 0o077))))
{
  throw new Error(`Unsafe IPC directory: ${dir}`);
}
export const address = windows ? `\\\\.\\pipe\\drawio-${id}` : path.join(dir, id + '.sock');
export const logPath = path.join(dir, id + '.log');

// Allowlisted metadata only. Never redirect backend stderr or log RPC payloads.
function log(event, fields = {})
{
  try
  {
    const line = JSON.stringify({ at: new Date().toISOString(), pid: process.pid, event, ...fields });
    const flag = fs.statSync(logPath, { throwIfNoEntry: false })?.size > 1048576 ? 'w' : 'a';
    fs.writeFileSync(logPath, line + '\n', { flag, mode: 0o600 });
  }
  catch {} // Diagnostics must not prevent a connection.
}

export function failure(event, error)
{
  const code = error?.code;
  log(event, { code: typeof code === 'string' && /^[A-Z0-9_]{1,64}$/.test(code) ? code : 'ERROR' });
}

export function monitorBackend()
{
  log('starting');
  process.on('uncaughtExceptionMonitor', function(error) { failure('fatal', error); });
  process.on('exit', function(code) { log('exit', { code }); });
}

export function serve(startSession, buildId)
{
  const idleMs = Number(process.env.DRAWIO_STDIO_IDLE_MS) || 300_000;
  let clients = 0;
  let timer;
  function stop()
  {
    log('idle');
    server.close(function() { process.exit(0); });
  }
  const server = net.createServer(async function(socket)
  {
    clearTimeout(timer);
    log('connected', { clients: ++clients });
    socket.on('error', function(error) { failure('socket', error); socket.destroy(); });
    socket.once('close', function()
    {
      log('disconnected', { clients: --clients });
      if (!clients) timer = setTimeout(stop, idleMs);
    });
    try
    {
      await startSession(socket);
      socket.write('R');
    }
    catch (error)
    {
      failure('session', error);
      socket.destroy();
    }
  });
  server.on('error', function(error)
  {
    if (error.code === 'EADDRINUSE') process.exit(0);
    throw error;
  });
  server.listen(address, function()
  {
    log('listening', { buildId, idleMs });
    timer = setTimeout(stop, 15_000);
  });
}

function connect()
{
  return new Promise(function(resolve, reject)
  {
    const socket = net.connect(address);
    socket.once('error', reject);
    socket.once('close', function() { resolve(null); });
    socket.setTimeout(5000, function() { socket.destroy(new Error('Backend handshake timed out')); });
    socket.once('data', function(data)
    {
      if (data.toString() !== 'R') return socket.destroy(new Error('Unexpected backend'));
      socket.setTimeout(0);
      resolve(socket);
    });
  });
}

function relay(socket)
{
  return new Promise(function(resolve)
  {
    function abort() { socket.destroy(); }
    process.stdout.on('error', abort);
    process.stdin.on('error', abort);
    socket.on('error', abort);
    socket.once('close', function(hadError)
    {
      process.stdin.unpipe(socket);
      // Flush even a multi-MB response before the proxy calls process.exit.
      const code = process.stdin.readableEnded && !hadError ? 0 : 1;
      if (process.stdout.destroyed) return resolve(1);
      process.stdout.write('', function(error) { resolve(error ? 1 : code); });
    });
    process.stdin.pipe(socket).pipe(process.stdout);
  });
}

async function removeStaleSocket()
{
  const stale = fs.lstatSync(address, { throwIfNoEntry: false });
  if (!stale?.isSocket()) return;
  const refused = await new Promise(function(resolve)
  {
    const probe = net.connect(address);
    probe.once('connect', function() { probe.end(); resolve(false); });
    probe.once('error', function(error) { resolve(error.code === 'ECONNREFUSED'); });
  });
  if (refused && fs.lstatSync(address, { throwIfNoEntry: false })?.ino === stale.ino)
  {
    try { fs.unlinkSync(address); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}

export async function launch()
{
  let child;
  for (let attempt = 0; attempt < 150; attempt++)
  {
    const socket = await connect().catch(function(error)
    {
      if (!['ENOENT', 'ECONNREFUSED', 'ECONNRESET'].includes(error.code)) throw error;
    });
    if (socket) return relay(socket);
    if (child?.exitCode === 0)
    {
      if (!windows) await removeStaleSocket();
      child = null;
      continue;
    }
    if (!child)
    {
      child = spawn(process.execPath, [process.argv[1], '--stdio', '--shared-backend'],
        { detached: true, stdio: 'ignore', windowsHide: true });
      child.unref();
    }
    if (child.exitCode || child.signalCode) throw new Error(`Backend startup failed; see ${logPath}`);
    await delay(100);
  }
  throw new Error(`Cannot connect to draw.io backend; see ${logPath}`);
}
