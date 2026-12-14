const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const source = fs.readFileSync("app/static/app.js", "utf8");
const context = vm.createContext({});
vm.runInContext(source.slice(source.indexOf("function preparationActivity("), source.indexOf("function runtimeActivity(")), context);
const stage = context.preparationActivity;
const job = {
  status: "processing",
  settings: { structured_context: true, speaker_mode: "forms", visual_scene_context: true },
  speaker_summary: { stage: "audio", audio_label: "Stream #2 · eng" },
  latest_log: { message: "Analyzing audio on CPU" },
  message: "Analyzing voices · audio section 10/10 · Stream #2 · eng"
};
assert.equal(stage(job).count, "Section 10 of 10");
assert.equal(stage(job).done, 9);
assert.equal(stage(job).detail, job.speaker_summary.audio_label);
const parallel = { ...job, speaker_summary: { ...job.speaker_summary,
  context_activity: "Building initial context card", audio_progress: "Audio section 3/10" } };
assert.match(stage(parallel).detail, /Audio section 3\/10/);
parallel.speaker_summary.device = "NVIDIA GeForce RTX 3060 Ti";
assert.match(stage(parallel).detail, /3060 Ti/);
assert.equal(stage(parallel).next, "Scene guides");
parallel.speaker_summary.context_activity = "Preparing visual scene guide 1/12";
assert.equal(stage(parallel).next, "Voice matching");
assert.equal(stage(parallel).count, "Guide 1 of 12");
job.speaker_summary.stage = "cast";
job.message = "Matching voices to dialogue and frames · grid 1/2";
assert.equal(stage(job).next, "Word forms");
job.settings.speaker_mode = "hints";
assert.equal(stage(job).next, "Context card");
job.settings.structured_context = false;
assert.equal(stage(job).next, "Scene guides");
job.speaker_summary.stage = "ready";
assert.equal(stage(job), null);
job.settings.structured_context = true;
assert.equal(stage(job).short, "Context card");
job.session_context = {};
job.message = "Preparing visual scene guide 3/13";
job.visual_scene_count = 1;
assert.equal(stage(job).done, 1);
assert.equal(stage(job).next, "Translation");
for (const override of [{status:"paused"}, {status:"failed"}, {job_kind:"review"}, {active_batch_index:1}]) {
  assert.equal(stage({...job, ...override}), null);
}
