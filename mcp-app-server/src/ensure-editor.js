import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {setTimeout as pause} from 'node:timers/promises';
import {editorHealth} from './editor-host.js';

export async function probeEditor(url)
{
  try
  {
    const response = await fetch(url + '/__drawio_health__',
      {redirect:'error', signal:AbortSignal.timeout(500)});
    const info = await response.json();
    if (response.ok && info.service === editorHealth.service && info.ready === true &&
        info.protocolVersion === editorHealth.protocolVersion) return true;
  }
  catch (error)
  {
    if (error.cause?.code === 'ECONNREFUSED') return false;
  }
  throw new Error(`Editor health check failed at ${url}; check port ownership or upgrade the local Editor`);
}

function launch(port, directory)
{
  const entry = fileURLToPath(new URL('./serve-local-editor.js', import.meta.url));
  const child = spawn(process.execPath, [entry],
  {
    detached:true, windowsHide:true, stdio:'ignore',
    env:{...process.env, DRAWIO_LOCAL_EDITOR_PORT:String(port), DRAWIO_EDITOR_DIR:directory}
  });
  child.unref();
  return new Promise(function(resolve, reject)
  {
    child.once('error', reject);
    child.once('spawn', resolve);
  });
}

export async function ensureEditor(directory, env = process.env, probe = probeEditor, start = launch, wait = pause)
{
  const port = Number(env.DRAWIO_LOCAL_EDITOR_PORT || env.DRAWIO_EDITOR_PORT || 41391);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid fixed Editor port');
  const url = `http://127.0.0.1:${port}`;
  if (await probe(url)) return url;
  if (!directory) throw new Error('Missing local Editor assets');
  // The OS arbitrates simultaneous starts. Only the winning child stays alive.
  await start(port, directory);
  for (const delay of [80, 160, 320, 640, 1000])
  {
    await wait(delay);
    if (await probe(url)) return url;
  }
  throw new Error(`Editor did not start at ${url}`);
}
