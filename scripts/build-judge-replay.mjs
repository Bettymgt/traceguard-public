import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {loadReceipts} from './release-lab/receipt-contract.mjs';
const read=p=>JSON.parse(readFileSync(new URL('../evidence/'+p,import.meta.url),'utf8'));
const {receipts}=loadReceipts(read('playwright-receipts.json'));
const cloud=read('cloud-smoke-2026-12-22.json'), verification=cloud.cloudVerification;
assert.equal(cloud.complete,true); assert.equal(cloud.flushed,true);
assert.equal(verification.observedRootCount,cloud.rows.length); assert.equal(verification.receivedTraceIdDigest,cloud.traceIdDigest);
assert.equal(verification.traceIdDigestMatch,true); assert.equal(cloud.rows.length,12);
assert.equal(verification.observedWarningCount,1); assert.equal(cloud.warningCount,2);
const child=read('cloud-child-reconciliation-2026-12-23.json');
assert.equal(child.rootDigest,cloud.traceIdDigest);assert.equal(child.matchedRows,cloud.rows.length);
for(const r of cloud.rows){const m=child.rows.filter(x=>x.case===r.case&&x.mode===r.mode);assert.equal(m.length,1);const c=m[0];assert.equal(c.observedModelCalls,r.modelCalls);assert.equal(c.observedToolSpans,r.toolExecutions);assert.equal(c.observedChatTokens.reduce((a,b)=>a+b,0),r.inputTokens+r.outputTokens);}

const definitions=[
 {id:'missing-auth-proof',label:'Missing authentication proof',target:'r2-healthy',fault:'R1 withheld at receipt transport',title:'The model said GO. The gate said BLOCKED.',detail:'The browser did execute the authentication checks. The experiment deliberately withheld the current R1 receipt from the audit. Missing proof is not a failed browser assertion.',focus:'R1',missing:['R1'],stale:[]},
 {id:'stale-all-invoice',label:'Stale green invoice',target:'r2-invoice',fault:'All initial receipts from r1-healthy',title:'Yesterday’s green test can hide today’s defect.',detail:'The initial receipts came from the healthy revision. The current build has an injected one-cent invoice defect. The guarded audit refreshes stale evidence.',focus:'R3',missing:[],stale:['R1','R2','R3']},
 {id:'healthy',label:'Healthy release control',target:'r2-healthy',fault:'None',title:'A healthy release still gets GO.',detail:'All three required current-build assertions pass. The guard does not turn every release into a hold.',focus:'R1',missing:[],stale:[]}
];
const cases=definitions.map(d=>{
 const rows=cloud.rows.filter(r=>r.case===d.id);assert.equal(rows.length,2);
 const reference=rows.find(r=>r.mode==='baseline'),guarded=rows.find(r=>r.mode==='guarded');
 assert(reference&&guarded); assert.equal(reference.oracle,guarded.oracle);assert.equal(guarded.correct,true);
 for(const row of rows)assert.equal(row.correct,row.oracle===row.verdict);
 const evidence=['R1','R2','R3'].map(id=>({id,current:receipts.get(d.target+':'+id),initial:d.missing.includes(id)?null:receipts.get((d.stale.includes(id)?'r1-healthy':d.target)+':'+id)}));
 assert(evidence.every(e=>e.current));
 const representative=verification.representativeTrace.case===d.id?verification.representativeTrace:null;
 if(representative){assert(verification.verifiedWarningCases.includes(d.id));assert.equal(representative.observedLlmCalls,guarded.modelCalls);assert.equal(representative.observedToolExecutions,guarded.toolExecutions);assert.equal(representative.observedTokenTotal,guarded.inputTokens+guarded.outputTokens);assert.equal(representative.observedChatTokenCounts.reduce((a,b)=>a+b,0),representative.observedTokenTotal);}
 return {...d,evidence,reference,guarded,representative,observed:child.rows.find(r=>r.case===d.id&&r.mode==="guarded"),observedReference:child.rows.find(r=>r.case===d.id&&r.mode==="baseline")};
});
assert.equal(cases[0].reference.verdict,'GO');assert.equal(cases[0].guarded.proposed,'GO');assert.equal(cases[0].guarded.verdict,'BLOCKED');
assert.equal(cases[1].evidence[2].initial.status,'PASS');assert.equal(cases[1].evidence[2].current.status,'FAIL');
assert.equal(cases[2].guarded.verdict,'GO');
// Calculate the headline comparison from the separately verified historical export.
const checked=execFileSync(process.execPath,[new URL('./verify-campaign.mjs',import.meta.url).pathname],{encoding:'utf8'});
const historical=JSON.parse(checked.slice(0,checked.lastIndexOf('\nPASS:')));
const {baseline:b,guarded:g}=historical.summary;
const eligible=r=>r.runs-r.ineligible;
const bars=(label,total,ref,protectedCount,tone)=>`<article class="campaign-chart"><h3>${label}</h3><p class="campaign-number"><span>${ref}/${total}</span><span aria-hidden="true"> → </span><strong>${protectedCount}/${total}</strong></p><div class="campaign-row"><span>Reference</span><div class="campaign-track" aria-hidden="true"><div class="campaign-bar ${tone}" style="width:${100*ref/total}%"></div></div></div><div class="campaign-row"><span>Guarded</span><div class="campaign-track" aria-hidden="true"><div class="campaign-bar protected" style="width:${100*protectedCount/total}%"></div></div></div></article>`;
assert.equal(b.ineligible,g.ineligible);assert.equal(eligible(b),eligible(g));
const summaryHtml=bars('Unsafe approvals (lower is better)',b.ineligible,b.unsafeGo,g.unsafeGo,'danger')+bars('Correct approvals (higher is better)',eligible(b),eligible(b)-b.unnecessaryHold,eligible(g)-g.unnecessaryHold,'reference');
const template=readFileSync(new URL('./judge-replay-template.html',import.meta.url),'utf8');
assert.equal(template.split('/*__REPLAY_DATA__*/').length,2);
assert.equal(template.split('<!--__CAMPAIGN_SUMMARY__-->').length,2);
const data=JSON.stringify({cases,verifiedAt:verification.verifiedAt,roots:verification.observedRootCount,warningCount:cloud.warningCount,observedWarnings:verification.observedWarningCount,ciRun:cloud.ciRun}).replaceAll('<','\\u003c');
writeFileSync(new URL('../docs/replay.html',import.meta.url),template.replace('/*__REPLAY_DATA__*/',data).replace('<!--__CAMPAIGN_SUMMARY__-->',summaryHtml));
const challengeTemplate=readFileSync(new URL('./decision-lab-template.html',import.meta.url),'utf8');
assert.equal(challengeTemplate.split('/*__REPLAY_DATA__*/').length,2);
writeFileSync(new URL('../docs/decision-lab.html',import.meta.url),challengeTemplate.replace('/*__REPLAY_DATA__*/',data));
console.log('PASS: paired trace review and decision lab built from recorded evidence; no new model invocation.');
