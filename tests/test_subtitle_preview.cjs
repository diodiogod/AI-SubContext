// Exercise the actual pure preview helpers without starting the DOM or a model.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../app/static/review.js'), 'utf8');
const start = source.indexOf('function escapeHtml(');
const end = source.indexOf('function defaultReviewColumnState(');
assert(start >= 0 && end > start, 'Preview helper boundaries must be present');
const context = vm.createContext({});
vm.runInContext(source.slice(start, end), context);

for (const text of ['First line\nSecond line', '  Preserve spaces\nAnd line breaks  ', '"Quotes" & text']) {
  const html = context.renderSubtitlePreview(text, { compact: true });
  const content = html.match(/^<div[^>]*>([\s\S]*)<\/div>$/)?.[1];
  assert.equal(content, context.escapeHtml(text), 'A preview must contain only subtitle content, not template indentation');
}
const formatted = context.renderSubtitlePreview('<b>First line</b>\nSecond line');
assert.equal(formatted.match(/^<div[^>]*>([\s\S]*)<\/div>$/)?.[1], '<b>First line</b>\nSecond line');
const unsafe = context.renderSubtitlePreview('<script>alert(1)</script>');
assert(unsafe.includes('broken formatting'));
assert(!unsafe.includes('<script>'), 'Unsupported markup must never execute');
console.log('Subtitle preview whitespace and formatting checks passed.');
