// A dialog can close or switch jobs while its request is still in flight.
// Exercise the actual handlers with deferred fetches; no server or model calls.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../app/static/app.js'), 'utf8');
function handler(name, next) {
  const start = source.indexOf(`async function ${name}(`);
  const end = source.indexOf(next, start);
  assert(start >= 0 && end > start, `Missing ${name} handler`);
  return source.slice(start, end);
}
const handlers = handler('saveSnapshotContext', 'async function clearFinishedJobs(')
  + handler('saveEditedContext', 'document.addEventListener("click",');
const button = () => ({ disabled: false, setAttribute() {}, removeAttribute() {} });
async function check(name, generated, snapshot) {
  let resolveRequest;
  const calls = [];
  const renders = [];
  const drafts = new Map([['main:original:', { draft: true }], ['original:batch:2', { draft: true }]]);
  const sandbox = {
    editingJobId: 'original', openSnapshotJobId: 'original', openSnapshotBatchIndex: 2,
    contextDialogBody: {}, snapshotDialogBody: {}, contextEditorDrafts: drafts,
    window: {},
    jobsById: new Map(),
    fullJobsById: new Map(), reviewJobsById: new Map(),
    contextLanguageTipsDrafts: new Map([['original', 'tips']]),
    saveContextBtn: button(), generateContextBtn: button(), saveSnapshotBtn: button(), generateSnapshotBtn: button(),
    readContextEditor: () => ({ premise: 'draft' }), normalizeContextInput: value => value,
    readContextLanguageTips: () => 'tips', rememberLanguageTip() {},
    scopeDraftKey: (scope, id, batch = '') => `${scope}:${id}:${batch}`,
    snapshotDraftKey: (id, batch) => `${id}:batch:${batch}`,
    renderMainContextDialog: (...args) => renders.push(args), renderSnapshotDialog: (...args) => renders.push(args),
    showConsoleToast() {}, fetchJobs: async () => {}, responseErrorDetail: async () => 'failure',
    dialog: { close() { throw new Error('A stale request must not close the newly selected dialog'); } },
    fetch: url => {
      calls.push(url);
      if (calls.length === 1) return new Promise(resolve => { resolveRequest = resolve; });
      return Promise.resolve({ ok: true, json: async () => ({ id: 'original' }) });
    },
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(handlers, context);
  const pending = context[name]();
  // Simulate closing the first dialog and opening another job before completion.
  context.editingJobId = 'another';
  context.openSnapshotJobId = 'another';
  context.openSnapshotBatchIndex = 7;
  resolveRequest({ ok: true, json: async () => ({ id: 'original', session_context: { premise: 'generated' } }) });
  await pending;
  assert.equal(renders.length, 0, `${name} must not replace another job's editor`);
  assert(calls.every(url => url.includes('/original')), `${name} must retain the request's job id`);
  const key = snapshot ? 'original:batch:2' : 'main:original:';
  assert.equal(drafts.has(key), generated, `${name} must update the original draft only`);
  if (!generated) assert.equal(sandbox.fullJobsById.get('original').id, 'original', 'Saved detail must replace the terminal cache');
  assert.equal(context.editingJobId, 'another');
  assert.equal(context.openSnapshotJobId, 'another');
}
(async () => {
  await check('saveEditedContext', false, false);
  await check('generateMainContext', true, false);
  await check('saveSnapshotContext', false, true);
  await check('generateSnapshotContext', true, true);
  console.log('Context and batch-card request scope checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
