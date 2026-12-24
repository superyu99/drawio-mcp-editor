#!/usr/bin/env node
// Run on the IDE computer, including from a login item. No npm dependencies.
import {findEditorDirectory} from './editor-host.js';
import {ensureEditor} from './ensure-editor.js';

try
{
  const url = await ensureEditor(process.env.DRAWIO_EDITOR_DIR || findEditorDirectory());
  console.log('Draw.io Editor ready:', url);
}
catch (error)
{
  console.error(error.message);
  process.exitCode = 1;
}
