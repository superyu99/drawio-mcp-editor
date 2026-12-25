import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { diffDiagramXml } from '../src/diagram-changes.js';
import { DiagramStore } from '../src/diagram-store.js';

const model=(label='Attention',x=20,extra='')=>`<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="a" value="${label}" style="rounded=1;" vertex="1" parent="1"><mxGeometry x="${x}" y="30" width="100" height="40" as="geometry"/></mxCell><mxCell id="b" value="Output" vertex="1" parent="1"><mxGeometry x="200" y="30" width="100" height="40" as="geometry"/></mxCell><mxCell id="e" edge="1" source="a" target="b" parent="1"><mxGeometry relative="1" as="geometry"/></mxCell>${extra}</root></mxGraphModel>`;
const asCompressed=xml=>`<mxfile><diagram id="page1">${deflateRawSync(Buffer.from(encodeURIComponent(xml))).toString('base64')}</diagram></mxfile>`;

function curve(points, title = '旧标题', attrs = 'x="0" y="22"', endpoints = '')
{
  return `<mxGraphModel><root>
    <mxCell id="3" vertex="1" value="${title}"><mxGeometry ${attrs} as="geometry"/></mxCell>
    <mxCell id="13" edge="1"><mxGeometry relative="1" as="geometry">${endpoints}<Array as="points">${points.map(function(x)
    {
      return `<mxPoint x="${x}" y="5"/>`;
    }).join('')}</Array></mxGeometry></mxCell>
  </root></mxGraphModel>`;
}

test('editor round-trip ignores omitted zeros and reordered attributes and endpoints', function()
{
  const before = curve([4], '旧标题', 'x="0" y="22"', '<mxPoint x="0" y="2" as="sourcePoint"/><mxPoint x="9" as="targetPoint"/>');
  const after = curve([4], '新标题', 'y="22"').replace('</Array>', '</Array><mxPoint as="targetPoint" x="9"/><mxPoint as="sourcePoint" y="2"/>');
  const diff = diffDiagramXml(before, after);
  assert.deepEqual(diff.modified.map(c => [c.id, c.changes]), [['3', {label:{from:'旧标题', to:'新标题'}}]]);
  assert.deepEqual(diffDiagramXml(before, after.replace('新标题', '旧标题')), {added:[], removed:[], modified:[]});
  const moved = diffDiagramXml(after, after.replace('x="9"', 'x="9.125"'));
  assert.equal(moved.modified[0].changes.extra.to.targetPoint.x, '9.125');
  assert.equal(diffDiagramXml(before, before.replace('x="0"', 'x=""')).modified.length, 1);
  const rect = before.replace('</Array>', '</Array><mxRectangle as="alternateBounds"/><mxPoint as="offset"/>');
  const explicit = rect.replace('as="alternateBounds"', 'height="0" width="0" as="alternateBounds"').replace('as="offset"', 'x="0" as="offset"').replace('y="22"', 'relative="0" y="22"');
  assert.deepEqual(diffDiagramXml(rect, explicit).modified, []);
});

test('waypoint edits preserve order and bound large curve summaries', function()
{
  function points(from, to)
  {
    return diffDiagramXml(curve(from), curve(to)).modified[0].changes.points;
  }
  assert.deepEqual(points([1,2], [2,1]).edits.map(e => e.index), [0,1]);
  const point = {x:'2', y:'5'};
  assert.deepEqual(points([1,3], [1,2,3]).edits, [{index:1, from:null, to:point}]);
  assert.deepEqual(points([1,2,3], [1,3]).edits, [{index:1, from:point, to:null}]);
  const all = Array.from({length:1000}, (_, i) => i);
  const moved = points(all, all.with(500, '500.123'));
  assert.deepEqual(moved, {beforeCount:1000, afterCount:1000, omitted:0,
    edits:[{index:500, from:{x:'500', y:'5'}, to:{x:'500.123', y:'5'}}]});
  const changed = points(all, all.map(x => x + 1000));
  assert.equal(changed.edits.length, 8);
  assert.equal(changed.omitted, 992);
});

test('event budget counts UTF-8 bytes, prioritizes modifications and keeps full XML', function(t)
{
  const store = new DiagramStore();
  t.after(function() { fs.rmSync(store.directory, {recursive:true, force:true}); });
  const nodes = Array.from({length:100}, (_, i) => `<mxCell id="n${i}" vertex="1" value="${'中文'.repeat(100)}"/>`).join('');
  const name = store.create('budget', model('旧标题', 20, nodes));
  const xml = model('新标题', 20, nodes.replaceAll('id="n', 'id="m'));
  store.save(name, xml, {source:'human'});
  const line = fs.readFileSync(path.join(store.directory, name + '.changes.jsonl'), 'utf8').trimEnd();
  assert.ok(Buffer.byteLength(line) <= 8192);
  const [event] = store.changes(name);
  assert.equal(event.truncated, true);
  assert.equal(event.changes.modified[0].changes.label.to, '新标题');
  assert.equal(event.omitted.modified, 0);
  assert.ok(event.changes.added.length > 0);
  for (const key of ['added', 'removed'])
  {
    assert.equal(event.changes[key].length + event.omitted[key], 100);
  }
  assert.equal(store.get(name), xml);
});

test('structural diff captures add, delete, move, rename and edge rewiring',()=>{
  const base=model();
  const added='<mxCell id="c" value="QKV" vertex="1" parent="1"><mxGeometry x="140" y="90" width="80" height="40" as="geometry"/></mxCell>';
  const after=model('Cross Attention',75,added).replace('<mxCell id="b" value="Output" vertex="1" parent="1"><mxGeometry x="200" y="30" width="100" height="40" as="geometry"/></mxCell>','').replace('target="b"','target="c"');
  const d=diffDiagramXml(base,after);
  assert.deepEqual(d.added.map(x=>x.id),['c']);
  assert.deepEqual(d.removed.map(x=>x.id),['b']);
  assert.equal(d.modified.find(x=>x.id==='a').changes.geometry.to.x,'75');
  assert.equal(d.modified.find(x=>x.id==='a').changes.label.to,'Cross Attention');
  assert.equal(d.modified.find(x=>x.id==='e').changes.target.to,'c');
});

test('geometry formatting alone does not obscure a label edit', function()
{
  const before = model('FFT butterfly', '35.0').replaceAll('y="30" width="100" height="40"', 'y="30.0" width="100.00" height="40.0"');
  const after = model('FFT', '35');
  const diff = diffDiagramXml(before, after);
  assert.equal(diff.modified.length, 1);
  assert.deepEqual(diff.modified[0].changes, {label:{from:'FFT butterfly', to:'FFT'}});
});

test('numeric labels stay literal even when coordinates are reformatted', function()
{
  const diff = diffDiagramXml(model('35.0', '35.0'), model('35', '35'));
  assert.deepEqual(diff.modified[0].changes, {label:{from:'35.0', to:'35'}});
});

test('real fractional moves retain original geometry strings', function()
{
  const diff = diffDiagramXml(model('A', '35.0'), model('A', '35.10'));
  assert.equal(diff.modified[0].changes.geometry.from.x, '35.0');
  assert.equal(diff.modified[0].changes.geometry.to.x, '35.10');
});

test('geometry compares at two decimal places and falls back to literal invalid values', function()
{
  for (const [left, right] of [['-0.00', '0'], ['+.50', '5e-1'], ['-0035.00', '-3.5E+1'], ['35.004', '35'], ['35.009', '35.01']])
  {
    assert.deepEqual(diffDiagramXml(model('A', left), model('A', right)).modified, []);
  }

  const long = '0'.repeat(100000);
  for (const [left, right] of [['35.01', '35'], ['1e999999', '2e999999'],
    ['', '0'], ['0x10', '16'], ['NaN', 'Infinity'], [long, '0'], ['1e' + long, '1']])
  {
    const diff = diffDiagramXml(model('A', left), model('A', right));
    assert.equal(diff.modified.length, 1);
    assert.equal(diff.modified[0].changes.geometry.from.x, left);
  }
});

test('handles compressed draw.io page and object-wrapped mxCells',()=>{
  const wrap=(label)=>`<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><object id="k" label="${label}"><mxCell vertex="1" parent="1"><mxGeometry x="10" y="20" width="60" height="35" as="geometry"/></mxCell></object></root></mxGraphModel>`;
  assert.equal(diffDiagramXml(asCompressed(wrap('Q')),asCompressed(wrap('K'))).modified[0].changes.label.to,'K');
  const mix=diffDiagramXml(wrap('Q'),asCompressed(wrap('K')));
  assert.equal(mix.modified.length,1);
  assert.equal(mix.added.length,0);
  assert.equal(mix.removed.length,0);
});

test('each human save is an independent event; XML has only one current file',()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'drawio-events-test-'));
  try {
    const store=new DiagramStore({baseDir:tmp});
    const name=store.create('attention-block',model());
    const file=store.resolve(name).path;
    store.save(name,model('Attention',80),{source:'human'});
    store.save(name,model('Attention Updated',80),{source:'human'});
    store.save(name,model('Attention Updated',80),{source:'human'}); // identical, no false change event
    assert.equal(store.changes(name).length,2);
    assert.equal(store.changes(name)[0].changes.modified[0].changes.geometry.to.x,'80');
    assert.equal(store.changes(name)[1].changes.modified[0].changes.label.to,'Attention Updated');
    assert.equal(store.get(name),model('Attention Updated',80));
    assert.equal(store.resolve(name).path,file);
    assert.deepEqual(fs.readdirSync(store.directory).sort(),[`${name}.changes.jsonl`,`${name}.drawio`]);
    assert.equal(store.changes(name).length,2); // reading doesn't clear
  } finally {fs.rmSync(tmp,{recursive:true,force:true});}
});

test('system save and agent save do not create human edits; stale human edit is rejected',()=>{
  const store=new DiagramStore();
  const name=store.create('cross-attention',model());
  const originalHash=store.resolve(name).hash;
  store.save(name,model('Q'),{source:'agent'});
  assert.deepEqual(store.changes(name),[]);
  assert.throws(()=>store.save(name,model('K'),{source:'human',expectedHash:originalHash}),/changed since it was read/);
  assert.equal(store.get(name),model('Q'));
});
