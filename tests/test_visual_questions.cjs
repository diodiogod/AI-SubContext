const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("app/static/app.js", "utf8");
const scope = vm.createContext({escapeHtml: s => s.replaceAll("<", "&lt;")});
for (const [first, last] of [
  ["visualQuestions", "renderVisionTimeline"],
  ["renderBatchModelAttempts", "renderLogDialog"]
]) vm.runInContext(source.slice(source.indexOf("function " + first + "("), source.indexOf("function " + last + "(")), scope);

const detail = {position: 1, question: "Is the sign <red>?", revised: false};
const frame = {batch_index: 2, details: [detail], status: "used"};
const job = {
  status: "processing",
  original_lines: [{position: 0, text: "A"}, {position: 1, text: "B", start_time: "00:01:02,000"}],
  visual_scene_contexts: [{scene_index: 4, start_position: 1, end_position: 2}],
  visual_frames: [frame, frame]
};
assert.equal(scope.visualQuestions(job).length, 1);
assert.equal(scope.renderLiveQuestions(job), "");
job.visual_questions = [{...detail, batch_index: 2, status: "pending"}];
assert.equal(scope.visualQuestions(job).length, 1);
assert.match(scope.renderLiveQuestions(job), /00:01:02 · Scene 4 · Line 2 · Batch 2/);
assert.match(scope.renderLiveQuestions(job), /&lt;red>/);
job.status = "completed";
assert.equal(scope.renderLiveQuestions(job), "");
job.original_lines.push({position: 2, text: "{\\an8}<i>Wait!</i>"});
const checks = scope.outputChecks(job, new Map([
  [0, "Uma frase repetida aqui."], [1, "Uma frase repetidaaqui."], [2, "<i>{an8}</i>"]
]));
assert.equal(checks.size, 3);
assert.equal(checks.get("No visible subtitle text")[0], 2);
const summary = scope.renderBatchModelAttempts([{batch_index: 1, model_attempts: [
  {stage: "initial", finish_reason: "length", requested_cues: 5, missing_cues: 3, output_token_limit: 1800},
  {stage: "retry", finish_reason: "stop", requested_cues: 3, missing_cues: 0}
]}]);
assert.match(summary, /1 of 1 first passes/);
assert.match(summary, /3 cues missing/);
