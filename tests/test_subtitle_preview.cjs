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
assert.match(context.renderSubtitlePreview('أين؟', { compact: true, language: 'ar' }), /dir="auto" lang="ar">أين؟/);
assert.match(context.renderSubtitlePreview('<b>unfinished', { language: 'pt-BR' }), /<code dir="auto" lang="pt-BR">/);
assert.equal(context.planSubtitleFormatting('One two', 4, 7, 'i').next, 'One <i>two</i>');
assert.equal(context.planSubtitleFormatting('One <i>two</i>', 7, 10, 'i').next, 'One two');
assert.equal(context.planSubtitleFormatting('<B>Words</B>', 0, 12, 'b').next, 'Words');
assert.equal(context.planSubtitleFormatting('One', 3, 3, 'u').selectionStart, 6);
assert.equal(context.planSubtitleFormatting('<i>One</i>', 1, 4, 'b'), null);
assert.equal(context.parseCueTimestamp('2:30'), 150000);
assert.equal(context.parseCueTimestamp('01:02:03.4'), 3723400);
assert.equal(context.parseCueTimestamp('00:01:70,000'), null);
assert.equal(context.parseCueTimestamp('0:00,0'), 0);
assert.equal(
  context.subtitleReadingMetrics('<i>Amanhã.</i>\nSim.', '00:00:05,000', '00:00:07,000'),
  '2 lines · 7 chars max per line · 5.5 chars/s',
);
assert.equal(context.subtitleReadingMetrics('<b></b>', '', ''), '');
assert.equal(
  context.subtitleReadingMetrics('👨‍👩‍👧‍👦 à', '00:00:00,000', '00:00:01,000'),
  '1 line · 3 chars max per line · 3.0 chars/s',
);
console.log('Subtitle preview, timestamp parsing, and reading metrics passed.');
