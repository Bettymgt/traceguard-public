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
