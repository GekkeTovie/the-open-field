// Shared import logic for The Open Field.
// Used by the Vercel upload API, the CLI import and the tests.
import fs from 'node:fs';
import seedData from '../data/seed.json' with { type: 'json' };

export const COLUMNS = [
  'modelId', 'modelName', 'taskId', 'taskName', 'run', 'date', 'reviewer', 'score',
  'passedTests', 'timeToFirstTokenMs', 'timeToAnswerMs', 'hoursUsed', 'notes', 'answerFile', 'rawAnswer',
];
const REQUIRED = ['modelId', 'taskId', 'run', 'date', 'reviewer', 'score'];
const MAX_ROWS = 200;
const MAX_BYTES = 512 * 1024;

export function loadSeed() {
  return structuredClone(seedData);
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += ch;
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      row.push(field); field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some(v => v !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (quoted) throw new Error('CSV has an unclosed quote.');
  if (field !== '' || row.length) {
    row.push(field);
    if (row.some(v => v !== '')) rows.push(row);
  }
  return rows;
}

function csvToObjects(text) {
  const table = parseCsv(text);
  if (table.length < 2) throw new Error('CSV needs a header row and at least one data row.');
  const header = table[0].map(h => h.trim());
  const unknown = header.filter(h => !COLUMNS.includes(h));
  if (unknown.length) throw new Error('Unknown CSV column(s): ' + unknown.join(', ') + '.');
  const dup = header.find((h, i) => header.indexOf(h) !== i);
  if (dup) throw new Error('Duplicate CSV column: ' + dup + '.');
  const missing = REQUIRED.filter(c => !header.includes(c));
  if (missing.length) throw new Error('Missing required CSV column(s): ' + missing.join(', ') + '.');
  return table.slice(1).map((cells, i) => {
    if (cells.length !== header.length) {
      throw new Error(`CSV row ${i + 2} has ${cells.length} fields; expected ${header.length}.`);
    }
    const obj = {};
    header.forEach((h, j) => { obj[h] = cells[j].trim(); });
    return obj;
  });
}

export function parseFile(text, filename = '') {
  if (typeof text !== 'string' || !text.trim()) throw new Error('The uploaded file is empty.');
  if (Buffer.byteLength(text, 'utf8') > MAX_BYTES) throw new Error('The uploaded file is larger than 512 KB.');
  const lower = String(filename).toLowerCase();
  const trimmed = text.trim();
  if (lower.endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{')) {
    let data;
    try { data = JSON.parse(trimmed); } catch (err) { throw new Error('Invalid JSON: ' + err.message); }
    let rows;
    if (Array.isArray(data)) rows = data;
    else if (data && Array.isArray(data.runs)) rows = data.runs;
    else throw new Error('JSON must be an array of rows or an object with a "runs" array.');
    if (!rows.length) throw new Error('The upload contains no rows.');
    return rows.map((row, i) => {
      if (!row || typeof row !== 'object' || Array.isArray(row)) throw new Error(`Row ${i + 1} is not an object.`);
      const unknown = Object.keys(row).filter(k => !COLUMNS.includes(k));
      if (unknown.length) throw new Error(`Row ${i + 1} has unknown field(s): ${unknown.join(', ')}.`);
      return { ...row, __row: i + 1 };
    });
  }
  return csvToObjects(text).map((row, i) => ({ ...row, __row: i + 2 }));
}

const isBlank = v => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');
const optionalText = (v, max, label, rowNo, errors) => {
  if (isBlank(v)) return null;
  if (typeof v !== 'string') { errors.push(`Row ${rowNo}: ${label} must be text.`); return null; }
  const s = v.trim();
  if (s.length > max) errors.push(`Row ${rowNo}: ${label} is longer than ${max} characters.`);
  return s;
};
const optionalNumber = (v, label, rowNo, errors, { integer = false, min = 0, max = Number.MAX_SAFE_INTEGER } = {}) => {
  if (isBlank(v)) return null;
  const n = typeof v === 'number' ? v : Number(String(v).trim());
  if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) {
    errors.push(`Row ${rowNo}: ${label} must be ${integer ? 'a whole number' : 'a number'} from ${min} to ${max}.`);
    return null;
  }
  return n;
};

export function validateRow(raw, dataset) {
  const errors = [];
  const rowNo = raw.__row ?? '?';
  const model = dataset.models.find(m => m.id === String(raw.modelId ?? '').trim());
  const task = dataset.tasks.find(t => t.id === String(raw.taskId ?? '').trim());
  if (!model) errors.push(`Row ${rowNo}: unknown modelId "${raw.modelId ?? ''}".`);
  if (!task) errors.push(`Row ${rowNo}: unknown taskId "${raw.taskId ?? ''}".`);

  const run = optionalNumber(raw.run, 'run', rowNo, errors, { integer: true, min: 1, max: 99 });
  if (isBlank(raw.run)) errors.push(`Row ${rowNo}: run is required.`);

  const score = optionalNumber(raw.score, 'score', rowNo, errors, { min: 0, max: 100 });
  if (isBlank(raw.score)) errors.push(`Row ${rowNo}: score is required.`);

  let date = optionalText(raw.date, 10, 'date', rowNo, errors);
  if (isBlank(raw.date)) errors.push(`Row ${rowNo}: date is required.`);
  else if (date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date + 'T00:00:00Z')))) {
    errors.push(`Row ${rowNo}: date must be YYYY-MM-DD.`);
  }
  const reviewer = optionalText(raw.reviewer, 200, 'reviewer', rowNo, errors);
  if (isBlank(raw.reviewer)) errors.push(`Row ${rowNo}: reviewer is required.`);

  let passedTests = optionalText(raw.passedTests, 40, 'passedTests', rowNo, errors);
  if (passedTests && !/^\d+\/\d+$/.test(passedTests)) errors.push(`Row ${rowNo}: passedTests must look like 6/6.`);

  const timeToFirstTokenMs = optionalNumber(raw.timeToFirstTokenMs, 'timeToFirstTokenMs', rowNo, errors, { integer: true, max: 3600000 });
  const timeToAnswerMs = optionalNumber(raw.timeToAnswerMs, 'timeToAnswerMs', rowNo, errors, { integer: true, max: 86400000 });
  const hoursUsed = optionalNumber(raw.hoursUsed, 'hoursUsed', rowNo, errors, { max: 1000 });
  const notes = optionalText(raw.notes, 5000, 'notes', rowNo, errors);
  const answerFile = optionalText(raw.answerFile, 500, 'answerFile', rowNo, errors);
  if (answerFile && (answerFile.includes('..') || answerFile.startsWith('/'))) {
    errors.push(`Row ${rowNo}: answerFile must be a relative path without "..".`);
  }
  const rawAnswer = optionalText(raw.rawAnswer, 200000, 'rawAnswer', rowNo, errors);

  if (errors.length) return { errors };
  return {
    errors: [],
    row: {
      modelId: model.id,
      modelName: model.name,
      taskId: task.id,
      taskName: task.name,
      run,
      date,
      reviewer,
      score,
      passedTests,
      timeToFirstTokenMs,
      timeToAnswerMs,
      hoursUsed,
      notes,
      answerFile,
      rawAnswer,
      __row: rowNo,
    },
  };
}

export function validateUpload(text, filename, dataset) {
  let parsed;
  try { parsed = parseFile(text, filename); }
  catch (err) { return { ok: false, errors: [err.message], rows: [] }; }
  if (parsed.length > MAX_ROWS) return { ok: false, errors: [`The upload has ${parsed.length} rows; the limit is ${MAX_ROWS}.`], rows: [] };
  const errors = [];
  const rows = [];
  const seen = new Set();
  for (const raw of parsed) {
    const res = validateRow(raw, dataset);
    if (res.errors.length) { errors.push(...res.errors); continue; }
    const key = `${res.row.modelId}|${res.row.taskId}|${res.row.run}`;
    if (seen.has(key)) { errors.push(`Row ${res.row.__row}: duplicate row for ${key}.`); continue; }
    seen.add(key);
    rows.push(res.row);
  }
  if (errors.length) return { ok: false, errors, rows: [] };
  return { ok: true, errors: [], rows };
}

export function median(values) {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  const v = s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  return Math.round(v * 10) / 10;
}

export function recomputeAggregates(dataset) {
  const quality = {};
  const speed = {};
  const hours = {};
  const overall = {};
  for (const m of dataset.models) {
    quality[m.id] = {};
    const mRuns = dataset.runs.filter(r => r.modelId === m.id);
    for (const t of dataset.tasks) {
      const cell = mRuns.filter(r => r.taskId === t.id);
      quality[m.id][t.id] = cell.length
        ? { medianScore: median(cell.map(r => r.score)), runs: cell.length, provisional: cell.length < (dataset.rubric?.minRunsPerCell ?? 3) }
        : null;
    }
    const speeds = mRuns.map(r => r.timeToAnswerMs).filter(v => typeof v === 'number');
    speed[m.id] = speeds.length ? { medianMs: median(speeds), runs: speeds.length, provisional: speeds.length < 3 } : null;
    const hrs = mRuns.map(r => r.hoursUsed).filter(v => typeof v === 'number');
    hours[m.id] = hrs.length ? { medianHours: median(hrs), runs: hrs.length, provisional: hrs.length < 3 } : null;
    const tasks = dataset.tasks.filter(t => quality[m.id][t.id]);
    overall[m.id] = tasks.length
      ? Math.round(tasks.reduce((s, t) => s + quality[m.id][t.id].medianScore * t.weight, 0) * 10) / 10
      : null;
  }
  const cells = new Set(dataset.runs.map(r => `${r.modelId}|${r.taskId}`));
  const measured = new Set(dataset.runs.map(r => r.modelId));
  dataset.aggregates = {
    measuredModels: measured.size,
    totalRuns: dataset.runs.length,
    cellsFilled: cells.size,
    cellsTotal: dataset.models.length * (dataset.tasks.length + 2),
    qualityCellsTotal: dataset.models.length * dataset.tasks.length,
    qualityCellsFilled: cells.size,
    quality,
    speed,
    hours,
    overall,
  };
  return dataset.aggregates;
}

function refreshMeta(dataset, date) {
  const a = dataset.aggregates;
  dataset.meta.lastUpdated = date;
  dataset.meta.measurementNote = `Facts about Freebuff are a snapshot from 16 December 2026. Own measurements: ${a.totalRuns} runs across ${a.measuredModels} model(s); scores with fewer than 3 runs are provisional (see notes). An empty field means unknown, not zero.`;
  const ownFoot = `Our own scoreboard is separate: ${a.totalRuns} measured runs, ${a.cellsFilled}/${a.cellsTotal} cells filled (${a.measuredModels} model${a.measuredModels === 1 ? '' : 's'}, provisional where n<3). Nothing in this external table is a measurement by The Open Field.`;
  if (dataset.externalBenchmarks?.footnotes) {
    dataset.externalBenchmarks.footnotes = dataset.externalBenchmarks.footnotes.map(f =>
      f.startsWith('Our own scoreboard is separate') ? ownFoot : f);
  }
}

export function mergeUpload(dataset, rows, { date } = {}) {
  const next = structuredClone(dataset);
  const stamp = date || new Date().toISOString().slice(0, 10);
  const cleanRows = rows.map(({ rawAnswer, __row, ...row }) => row);
  const rawAnswers = rows.filter(r => r.rawAnswer).map(r => ({ modelId: r.modelId, taskId: r.taskId, run: r.run, rawAnswer: r.rawAnswer }));
  for (const row of cleanRows) {
    const i = next.runs.findIndex(r => r.modelId === row.modelId && r.taskId === row.taskId && r.run === row.run);
    if (i >= 0) next.runs[i] = row;
    else next.runs.push(row);
  }
  next.runs.sort((a, b) => {
    const mi = next.models.findIndex(m => m.id === a.modelId) - next.models.findIndex(m => m.id === b.modelId);
    if (mi) return mi;
    const ti = next.tasks.findIndex(t => t.id === a.taskId) - next.tasks.findIndex(t => t.id === b.taskId);
    return ti || a.run - b.run;
  });
  recomputeAggregates(next);
  refreshMeta(next, stamp);
  next.revision = (dataset.revision || 1) + 1;
  next.meta.revision = next.revision;
  next.meta.lastUpload = { at: new Date().toISOString(), rows: cleanRows.length };
  return { dataset: next, rawAnswers };
}
