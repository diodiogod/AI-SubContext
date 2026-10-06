const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('app/static/modern.js', 'utf8');
const handler = source.slice(source.indexOf('  function reconcileRemovedSelection('), source.indexOf('  function renderRecentJobs('));
function scenario(view, scope = 'job', previous = [{id:'gone'}], next = []) {
  const calls = [];
  const context = vm.createContext({
    jobSettingsSignature:'old', selectedJob: {id:'gone'}, recentJobs: previous, pendingOverview: true, URL,
    window: {modernSelectedJobId:'gone', location:{href:'http://localhost/?job=gone&filter=error#'+view}},
    document: {body:{dataset:{modernView:view, modernPromptScope:scope}}},
    overviewPanel: {replaceChildren(){calls.push('overview cleared')}, classList:{add(){}}},
    jobSettingsPanel:{dataset:{jobId:'gone'},replaceChildren(){calls.push('settings cleared')}},
    toolDeck:{querySelectorAll(){return [{removeAttribute(name){calls.push('frame '+name)}}]}},
    history:{replaceState(a,b,url){calls.push(url)}},
    setView(value){calls.push('view '+value)}, syncJobTabs(){calls.push('tabs')},
  });
  vm.runInContext(handler,context); context.reconcileRemovedSelection(next);
  return {context,calls};
}
for (const view of ['overview','subtitles','settings','prompt']) {
 const {context,calls}=scenario(view);
 assert.equal(context.selectedJob,null); assert.equal(context.window.modernSelectedJobId,'');
 assert(calls.includes('view jobs')); assert(calls.includes('frame src'));
 assert(calls.includes('/#'+view));
}
for (const [view,scope] of [['setup','job'],['jobs','job'],['prompt','defaults']]) {
 const {calls}=scenario(view,scope); assert(!calls.includes('view jobs'));
 assert(calls.includes('overview cleared'));
}
assert.equal(scenario('overview','job',[],[]).calls.length,0,'new selection not in prior summary survives');
assert.equal(scenario('overview','job',[{id:'gone'}],[{id:'gone'}]).calls.length,0,'existing selection survives');
console.log('Removed-job cleanup, independent views, and new-selection race checks passed.');
// A removed job must not be resurrected from cached modal details.
async function verifyDetailRefresh() {
 const app = fs.readFileSync('app/static/app.js','utf8');
 const start = app.indexOf('    const detailEntries = await Promise.all([...detailIds]');
 const end = app.indexOf('    if (sequence !== jobsFetchSequence) return;',start);
 const full = new Map([['gone',{id:'gone'}],['kept',{id:'kept'}]]);
 const review = new Map([['gone',{id:'gone'}]]);
 const context=vm.createContext({
   detailIds:new Set(['gone','kept']), jobs:[{id:'kept',status:'completed'}],
   fullJobsById:full,reviewJobsById:review,
   openReviewJobId:null,openLogJobId:null,editingJobId:null,openSnapshotJobId:null,
   controller:{signal:{}},fetchFullJob(){throw new Error('Unexpected request')},
 });
 vm.runInContext('async function refresh(){'+app.slice(start,end)+'return detailEntries;}',context);
 const result=await context.refresh();
 assert.equal(result[0][1],null); assert.equal(full.has('gone'),false); assert.equal(review.has('gone'),false);
 assert.equal(result[1][1].id,'kept');
 console.log('Removed modal details are evicted instead of restored from cache.');
}
verifyDetailRefresh().catch(error=>{console.error(error);process.exitCode=1;});
