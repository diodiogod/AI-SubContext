const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('app/static/app.js', 'utf8');
const handlers = source.slice(source.indexOf('async function saveReviewedLine('), source.indexOf('async function saveSnapshotContext('));
async function check(name, fail = false) {
  let finish;
  const calls = [], renders = [], refreshes = [], errors = [];
  const sandbox = {
    window: {}, openReviewJobId: 'original', openReviewFilter: 'all',
    reviewDialog: { open: true }, reviewDialogBody: { querySelector: () => ({ value: 'draft' }) },
    pendingJobActions: new Set(), reviewDrafts: new Map(), reviewInstructionDrafts: new Map(),
    fullJobsById: new Map([['original', { old: true }]]), reviewJobsById: new Map(),
    reviewInstructionKey: (id, pos) => `${id}:${pos}`,
    renderReviewDialog: job => renders.push(job), fetchJobs: async options => refreshes.push(options),
    showConsoleToast: message => errors.push(message), responseErrorDetail: async () => 'failed',
    fetch: url => { calls.push(url); return new Promise(resolve => { finish = resolve; }); },
  };
  vm.createContext(sandbox); vm.runInContext(handlers, sandbox);
  const pending = sandbox[name](4);
  await sandbox[name](4);
  assert.equal(calls.length, 1, 'Double submission must be ignored');
  sandbox.openReviewJobId = 'another';
  finish({ ok: !fail, json: async () => name === 'saveReviewedLine' ? { id: 'original' } : { job: { id: 'original' } } });
  await pending;
  assert.equal(renders.length, 0, 'Completion must not replace a different job dialog');
  assert.equal(sandbox.pendingJobActions.size, 0, 'Busy guard must clear');
  if (fail) {
    assert.equal(errors.length, 1);
    assert.equal(sandbox.fullJobsById.has('original'), true);
    assert.equal(refreshes.length, 0);
  } else {
    assert.equal(sandbox.reviewJobsById.get('original').id, 'original');
    assert.equal(sandbox.fullJobsById.has('original'), false);
    assert.equal(refreshes[0].force, true);
  }
}
(async () => {
  for (const name of ['saveReviewedLine', 'requestLineRetranslation']) {
    await check(name); await check(name, true);
  }
  console.log('Review request isolation, duplicate guard, cache invalidation and failure checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
