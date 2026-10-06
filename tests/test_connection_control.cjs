const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../app/static/app.js'), 'utf8');
const start = source.indexOf('async function testConnection()');
const handler = source.slice(start, source.indexOf('function setInputFile(', start));
function setup() {
  let resolve, reject;
  const requests = [];
  const button = { disabled: false, textContent: 'Test Connection', setAttribute() {}, removeAttribute() {} };
  const result = { textContent: '', style: {}, dataset: {} };
  const settings = { base_url: 'local', model: 'first', api_key: 'placeholder' };
  const context = vm.createContext({
    testConnectionBtn: button, connectionTestResult: result, modelInput: {},
    saveSettings() {}, rememberModel() {}, collectSettingsPayload: () => ({ ...settings }),
    responseErrorDetail: async () => 'Server rejected connection test', AbortController,
    window: { setTimeout: () => 1, clearTimeout() {} },
    fetch: (...args) => { requests.push(args); return new Promise((res, rej) => { resolve = res; reject = rej; }); },
  });
  vm.runInContext(handler, context);
  return { context, button, result, settings, requests, resolve: value => resolve(value), reject: value => reject(value) };
}
(async () => {
  const failed = setup();
  const pending = failed.context.testConnection();
  await failed.context.testConnection();
  assert.equal(failed.requests.length, 1);
  failed.reject(new Error('Server disconnected'));
  await pending;
  assert.equal(failed.result.textContent, 'Server disconnected');
  assert.equal(failed.button.disabled, false);
  assert.equal(failed.button.textContent, 'Test Connection');
  const stale = setup();
  const checking = stale.context.testConnection();
  stale.settings.model = 'changed';
  stale.resolve({ ok: true, json: async () => ({ ok: true, message: 'Connection OK' }) });
  await checking;
  assert(stale.result.textContent.includes('settings changed'));
  assert.equal(stale.button.disabled, false);
  const timeout = setup();
  const timed = timeout.context.testConnection();
  timeout.reject(Object.assign(new Error(), { name: 'AbortError' }));
  await timed;
  assert(timeout.result.textContent.includes('timed out'));
  assert.equal(timeout.button.disabled, false);
  console.log('Connection-test duplicate, stale-result, timeout, and failure cleanup checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
