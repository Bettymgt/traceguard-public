import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {Script} from 'node:vm';
const base=new URL('../',import.meta.url);
test('paired trace review and decision lab reproduce exact archived values without editing evidence',()=>{
 const read=p=>readFileSync(new URL(p,base),'utf8');
 const paths=['docs/replay.html','docs/decision-lab.html'];
 const before=paths.map(read);
 execFileSync(process.execPath,['scripts/build-judge-replay.mjs'],{cwd:base,encoding:'utf8'});
 const obs=JSON.parse(read('evidence/cloud-child-reconciliation-2026-12-23.json'));
 const manifest=JSON.parse(read('evidence/cloud-smoke-2026-12-22.json'));
 for(const [i,p] of paths.entries()){
  const html=read(p);assert.equal(html,before[i]);
  const body=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];new Script(body);
  const payload=JSON.parse(body.match(/const data=(\{.*?\});const \$/s)[1]);
  assert.equal(payload.cases.length,3);
  assert.deepEqual(payload.cases.map(c=>c.guarded.oracle),['BLOCKED','NO_GO','GO']);
  for(const c of payload.cases){
   assert.deepEqual(c.observed,obs.rows.find(r=>r.case===c.id&&r.mode==='guarded'));
   assert.deepEqual(c.observedReference,obs.rows.find(r=>r.case===c.id&&r.mode==='baseline'));
   assert.deepEqual(c.reference,manifest.rows.find(r=>r.case===c.id&&r.mode==='baseline'));
   assert.deepEqual(c.guarded,manifest.rows.find(r=>r.case===c.id&&r.mode==='guarded'));
  }
  assert.equal(payload.cases[0].evidence[0].initial,null);
  assert.equal(payload.cases[1].evidence[2].initial.status,'PASS');
  assert.equal(payload.cases[1].evidence[2].current.status,'FAIL');
  assert.ok(payload.cases[2].evidence.every(e=>e.initial.status==='PASS'&&e.initial.revision===payload.cases[2].target));
 }
});

test('Cloud evidence panel exposes all 12 CI/Sentry comparisons with exact counts and explicit identity limits',()=>{
 const html=readFileSync(new URL('docs/replay.html',base),'utf8');
 const panel=html.match(/<section[^>]*id="cloud-reconciliation"[^>]*>([\s\S]*?)<\/section>/)?.[1];
 assert.ok(panel,'Cloud reconciliation panel must be present in the generated guided review');
 const cells=[...panel.matchAll(/<tr data-case="([^"]+)" data-mode="([^"]+)">([\s\S]*?)<\/tr>/g)];
 const archive=JSON.parse(readFileSync(new URL('evidence/cloud-child-reconciliation-2026-12-23.json',base)));
 assert.equal(cells.length,12);
 const keys=new Set();
 const fmt=n=>n.toLocaleString('en-US');
 for(const [,fixture,mode,row] of cells){
  const key=fixture+':'+mode;
  assert.ok(!keys.has(key),'Duplicate comparison '+key);keys.add(key);
  const a=archive.rows.find(r=>r.case===fixture&&r.mode===mode);assert.ok(a,key);
  const numbers=[...row.matchAll(/<td class="recon-value">([^<]+)<\/td>/g)].map(m=>m[1]);
  assert.deepEqual(numbers,[[a.observedModelCalls,a.manifestModelCalls],[a.observedToolSpans,a.manifestToolExecutions],[a.observedTokenTotal,a.manifestTokenTotal]].map(pair=>pair.map(fmt).join(' / ')));
  assert.match(row,/0 \/ 0 \/ 0/);
  assert.match(row,fixture==='missing-auth-proof'?/Indirect match/:/Direct label/);
 }
 for(const value of ['12/12','48','40','22,049','1/2','2 indirect matches']) assert.ok(panel.includes(value),value);
 assert.match(panel,/second warning remains unverified/i);
 assert.match(panel,/not.*every span attribute/i);
 assert.match(readFileSync(new URL('docs/decision-lab.html',base),'utf8'),/href="replay\.html#cloud-reconciliation"/);
});
