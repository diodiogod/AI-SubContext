// Verify UI request semantics without resuming a real translation.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../app/static/app.js'), 'utf8');
const start = source.indexOf('async function performAction(');
const handler = source.slice(start, source.indexOf('async function saveReviewedLine(', start));
async function check(modern, action, expected) {
  const requests = [];
  const events = [], failures = [];
  let resolveDefaults;
  const runtimeDefaultsReady = new Promise(resolve => { resolveDefaults = resolve; });
  const context = vm.createContext({
    openModernJobMenuId: '', openModernInspectorMenu: '',
    fullJobsById: new Map(),
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    window: { dispatchEvent: event => events.push(event) },
    jobsById: new Map([['paused-job', { status: 'paused' }]]), currentJobs: [], pendingJobActions: new Set(),
    runtimeDefaultsReady,
    document: { body: { classList: { contains: () => modern } } },
    collectRuntimeOverridePayload: () => ({ prompt_translation_system: 'global template' }),
    fetch: async (...args) => { requests.push(args); return { ok: true }; },
    showConsoleToast(message, tone) { if (tone === "error") failures.push(message); }, fetchJobs: async () => {}, setJobsSyncStatus() {},
  });
  vm.runInContext(handler, context);
  const resume = context.performAction(action, 'paused-job');
  if (modern && action === 'resume') {
    assert.equal(requests.length, 1, 'Saved-job resume should not wait for global defaults.');
  } else {
    assert.equal(requests.length, 0, 'Adopting the defaults should wait for the defaults request.');
  }
  resolveDefaults();
  await resume;
  assert.equal(requests.length, 1);
  assert.equal(requests[0][0], '/api/jobs/paused-job/resume');
  assert.deepEqual(JSON.parse(requests[0][1].body), { runtime_settings: expected });
  assert.equal(context.pendingJobActions.size, 0);
  assert.equal(failures.length, 0, failures.join("; "));
  assert.equal(events.length, action === "resume-defaults" ? 1 : 0);
  if (events.length) assert.equal(events[0].detail.jobId, "paused-job");
}
(async () => {
  await check(true, 'resume', {});
  await check(true, 'resume-defaults', { prompt_translation_system: 'global template' });
  await check(false, 'resume', { prompt_translation_system: 'global template' });
  console.log('Saved-job prompts, explicit defaults adoption, and legacy resume request checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
