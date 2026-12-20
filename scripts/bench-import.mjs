// Import a CSV or JSON results file into the local dataset.
// Usage: npm run bench:import -- <file>
import fs from 'node:fs';
import path from 'node:path';
import { loadSeed, validateUpload, mergeUpload } from '../lib/core.mjs';

const file = process.argv[2];
if (!file) {
  console.error('Usage: npm run bench:import -- <results.csv|results.json>');
  process.exit(2);
}
const root = process.cwd();
const sitePath = path.join(root, 'site', 'benchmark.json');
const seedPath = path.join(root, 'data', 'seed.json');
const text = fs.readFileSync(path.resolve(process.cwd(), file), 'utf8');
const dataset = fs.existsSync(sitePath) ? JSON.parse(fs.readFileSync(sitePath, 'utf8')) : loadSeed();
const checked = validateUpload(text, file, dataset);
if (!checked.ok) {
  console.error('Import rejected. The dataset is unchanged.');
  for (const e of checked.errors) console.error(' - ' + e);
  process.exit(1);
}
const merged = mergeUpload(dataset, checked.rows);
for (const item of merged.rawAnswers) {
  const ext = item.rawAnswer.trim().startsWith('{') || item.rawAnswer.trim().startsWith('[') ? 'json' : 'txt';
  const name = `${item.modelId}__${item.taskId}__run${item.run}.${ext}`;
  const dir = path.join(root, 'benchmark', 'answers');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), item.rawAnswer);
  const target = merged.dataset.runs.find(r => r.modelId === item.modelId && r.taskId === item.taskId && r.run === item.run);
  if (target && !target.answerFile) target.answerFile = `benchmark/answers/${name}`;
}
const out = JSON.stringify(merged.dataset, null, 2) + '\n';
fs.writeFileSync(sitePath, out);
fs.mkdirSync(path.dirname(seedPath), { recursive: true });
fs.writeFileSync(seedPath, out);
const a = merged.dataset.aggregates;
console.log(`Imported ${checked.rows.length} row(s). Dataset revision ${merged.dataset.revision}: ${a.totalRuns} runs, ${a.cellsFilled}/${a.cellsTotal} cells filled, ${a.measuredModels} model(s).`);
