const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync('app/static/app.js', 'utf8');
const handler = source.slice(source.indexOf('async function fetchModelList()'), source.indexOf('async function createJob('));
function setup() {
  let resolve, reject;
  const requests = [], statuses = [];
  const settings = { base_url: 'local', api_key: 'placeholder' };
  const button = { disabled: false, textContent: 'Load', setAttribute() {}, removeAttribute() {} };
  const context = vm.createContext({
    loadModelsBtn: button, remoteModelOptions: ['previous'], saveSettings() {},
    collectSettingsPayload: () => ({ ...settings }), AbortController,
    renderModelHistory() {}, renderModelSelect() {}, setModelListStatus: text => statuses.push(text),
    responseErrorDetail: async () => 'Server rejected model list',
    window: { setTimeout: () => 1, clearTimeout() {} },
    fetch: (...args) => { requests.push(args); return new Promise((res, rej) => { resolve = res; reject = rej; }); },
  });
  vm.runInContext(handler, context);
  return { context, settings, button, statuses, requests, resolve: value => resolve(value), reject: value => reject(value) };
}
(async () => {
  const success = setup(); const pending = success.context.fetchModelList();
  await success.context.fetchModelList(); assert.equal(success.requests.length, 1);
  success.resolve({ ok: true, json: async () => ({ ok: true, models: ['new'] }) }); await pending;
  assert.equal(success.context.remoteModelOptions[0], 'new'); assert.equal(success.button.disabled, false);
  const stale = setup(); const load = stale.context.fetchModelList(); stale.settings.base_url = 'other';
  stale.resolve({ ok: true, json: async () => ({ ok: true, models: ['wrong-server'] }) }); await load;
  assert.equal(stale.context.remoteModelOptions[0], 'previous'); assert(stale.statuses.at(-1).includes('settings changed'));
  const failure = setup(); const failed = failure.context.fetchModelList();
  failure.reject(Object.assign(new Error(), { name: 'AbortError' })); await failed;
  assert(failure.statuses.at(-1).includes('timed out')); assert.equal(failure.button.disabled, false);
  assert.equal(failure.button.textContent, 'Load'); assert.equal(failure.context.remoteModelOptions[0], 'previous');
  console.log('Model loading duplicate, stale endpoint, success and timeout checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; });
