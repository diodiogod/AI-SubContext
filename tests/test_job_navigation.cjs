const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('app/static/modern.js', 'utf8');
const handler = source.slice(source.indexOf('  async function selectJob('), source.indexOf('  function renderRecentJobs('));
async function run() {
  const requests = [], selections = [], timers = [];
  const buttons = ['first', 'second'].map(id => ({ dataset: { jobId: id }, busy: false, setAttribute() { this.busy = true; }, removeAttribute() { this.busy = false; } }));
  const context = vm.createContext({
    jobSelectionRequest: 0, jobSelectionController: null, selectedJob: null,
    sidebar: { querySelectorAll: () => buttons }, AbortController, URL,
    window: { location: { href: 'http://localhost/' }, setTimeout: fn => { timers.push(fn); return timers.length; }, clearTimeout() {} },
    history: { replaceState() {} }, pendingOverview: true, recentJobs: [],
    overviewPanel: { innerHTML: '', classList: { remove() {} } },
    setHeaderForJob() {}, renderJobSettings() {}, setWorkspaceForJob: id => selections.push(id),
    renderRecentJobs() {}, setView() {}, renderContextFallback: () => '',
    fetch: (url, options) => new Promise((resolve, reject) => requests.push({ url, resolve, reject, options })),
  });
  vm.runInContext(handler, context);
  const first = context.selectJob('first');
  const second = context.selectJob('second');
  assert.equal(requests[0].options.signal.aborted, true);
  requests[1].resolve({ ok: true, json: async () => ({ id: 'second' }) }); await second;
  // A response already being parsed may finish after abort; request IDs still guard it.
  requests[0].resolve({ ok: true, json: async () => ({ id: 'first' }) }); await first;
  assert.equal(context.window.modernSelectedJobId, 'second');
  assert.deepEqual(selections, ['second']); assert(buttons.every(button => !button.busy));
  const timeout = context.selectJob('first');
  timers.at(-1)(); requests[2].reject(Object.assign(new Error(), { name: 'AbortError' }));
  await assert.rejects(timeout, /timed out/);
  assert.equal(buttons[0].busy, false);
  console.log('Job navigation supersession, loading cleanup and timeout checks passed.');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
