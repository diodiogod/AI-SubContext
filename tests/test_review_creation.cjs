// Exercise review creation without submitting files or calling a model.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, '../app/static/app.js'), 'utf8');
const start = source.indexOf('async function createReviewJob()');
const end = source.indexOf('async function testConnection()', start);
const handler = source.slice(start, end);

function setup() {
  const requests = [], opens = [], notices = [];
  let resolve, reject;
  const button = { textContent: 'Review Existing Translation', disabled: false, setAttribute() {}, removeAttribute() {} };
  const sandbox = {
    createJobInFlight: false, setupEditRevision: 0, reviewExistingBtn: button,
    fileInput: { files: [{}] }, translatedFileInput: { files: [{}] },
    FormData: class { append() {} }, saveSettings() {}, collectReferenceTracks: () => [],
    collectSettingsPayload: () => ({ target_language_tips: '' }),
    rememberLanguageTip() {}, rememberModel() {}, clearFormReloadStatus() {},
    document: { getElementById: () => ({ value: 'model' }) },
    fetchJobs: async () => {}, responseErrorDetail: async () => 'Invalid subtitle file',
    window: { openModernJob: async (...args) => opens.push(args) },
    alert: value => notices.push(value), setFormReloadStatus: (...args) => notices.push(args),
    fetch: (...args) => {
      requests.push(args);
      return new Promise((res, rej) => { resolve = res; reject = rej; });
    },
  };
  const context = vm.createContext(sandbox);
  vm.runInContext(handler, context);
  return { context, requests, opens, notices, button, resolve: value => resolve(value), reject: value => reject(value) };
}
(async () => {
  const success = setup();
  const pending = success.context.createReviewJob();
  await success.context.createReviewJob();
  assert.equal(success.requests.length, 1, 'Repeated clicks must create one review only');
  assert.equal(success.button.disabled, true);
  success.resolve({ ok: true, json: async () => ({ job_id: 'new-review' }) });
  await pending;
  assert.deepEqual(success.opens, [['new-review', 'subtitles']]);
  assert.equal(success.button.disabled, false);
  assert.equal(success.context.createJobInFlight, false);

  const offline = setup();
  const failed = offline.context.createReviewJob();
  offline.reject(new Error('Server disconnected'));
  await failed;
  assert.equal(offline.opens.length, 0);
  assert.equal(offline.button.disabled, false);
  assert.equal(offline.context.createJobInFlight, false);
  assert(offline.notices.includes('Server disconnected'));

  const invalid = setup();
  const rejected = invalid.context.createReviewJob();
  invalid.resolve({ ok: false });
  await rejected;
  assert(invalid.notices.includes('Invalid subtitle file'));
  assert.equal(invalid.button.textContent, 'Review Existing Translation');
  console.log('Review creation duplicate-click, failure recovery, and destination checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
