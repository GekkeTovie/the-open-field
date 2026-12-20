// Storage for the dataset and raw uploads.
// On Vercel this uses a private Vercel Blob store (server token only).
// Local development and tests use .local-data/.
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadSeed, mergeUpload, validateUpload } from './core.mjs';

const useBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;
const envName = () => (process.env.VERCEL_ENV || 'development').replace(/[^a-z0-9_-]/gi, '');
const prefix = () => `the-open-field/${envName()}`;
const localDir = () => path.join(process.cwd(), '.local-data', envName());

async function blobSdk() {
  return import('@vercel/blob');
}

async function blobRead(key) {
  const { list } = await blobSdk();
  const { blobs } = await list({ prefix: key, limit: 10 });
  const hit = blobs.find(b => b.pathname === key);
  if (!hit) return null;
  const res = await fetch(hit.url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Blob read failed: ${res.status}`);
  return res.text();
}

async function blobWrite(key, body, contentType) {
  const { put } = await blobSdk();
  return put(key, body, {
    access: 'public',
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType,
    cacheControlMaxAge: 60,
  });
}

async function localRead(file) {
  try { return await fs.readFile(file, 'utf8'); } catch (err) { if (err.code === 'ENOENT') return null; throw err; }
}

async function localWrite(file, body) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = file + '.' + process.pid + '.tmp';
  await fs.writeFile(tmp, body);
  await fs.rename(tmp, file);
}

export async function readDataset() {
  if (useBlob()) {
    const text = await blobRead(`${prefix()}/dataset.json`);
    if (text) return JSON.parse(text);
    return loadSeed();
  }
  const text = await localRead(path.join(localDir(), 'dataset.json'));
  return text ? JSON.parse(text) : loadSeed();
}

export async function writeDataset(dataset) {
  const body = JSON.stringify(dataset, null, 2) + '\n';
  if (useBlob()) await blobWrite(`${prefix()}/dataset.json`, body, 'application/json');
  else await localWrite(path.join(localDir(), 'dataset.json'), body);
}

export async function listUploads(limit = 20) {
  if (useBlob()) {
    const { list } = await blobSdk();
    const { blobs } = await list({ prefix: `${prefix()}/uploads/`, limit });
    return blobs
      .sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt))
      .map(b => ({ name: b.pathname.split('/').pop(), size: b.size, uploadedAt: b.uploadedAt, url: b.url }));
  }
  const dir = path.join(localDir(), 'uploads');
  let files = [];
  try { files = await fs.readdir(dir); } catch { return []; }
  const out = [];
  for (const name of files) {
    const st = await fs.stat(path.join(dir, name));
    out.push({ name, size: st.size, uploadedAt: st.mtime.toISOString() });
  }
  return out.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt)).slice(0, limit);
}

// Validate the whole upload first. Only when every row is valid do we store
// the raw file and write the merged dataset. Invalid uploads leave data untouched.
export async function handleUpload(text, filename) {
  const current = await readDataset();
  const checked = validateUpload(text, filename, current);
  if (!checked.ok) return { ok: false, status: 422, errors: checked.errors };

  const merged = mergeUpload(current, checked.rows);
  const safeName = String(filename || 'upload.txt').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'upload';
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const uploadKey = `${prefix()}/uploads/${stamp}__${safeName}`;

  if (useBlob()) await blobWrite(uploadKey, text, safeName.endsWith('.json') ? 'application/json' : 'text/csv');
  else await localWrite(path.join(localDir(), 'uploads', `${stamp}__${safeName}`), text);

  for (const item of merged.rawAnswers) {
    const ext = item.rawAnswer.trim().startsWith('{') || item.rawAnswer.trim().startsWith('[') ? 'json' : 'txt';
    const answerName = `${item.modelId}__${item.taskId}__run${item.run}.${ext}`;
    const answerKey = `${prefix()}/answers/${answerName}`;
    if (useBlob()) await blobWrite(answerKey, item.rawAnswer, ext === 'json' ? 'application/json' : 'text/plain');
    else await localWrite(path.join(localDir(), 'answers', answerName), item.rawAnswer);
    const target = merged.dataset.runs.find(r => r.modelId === item.modelId && r.taskId === item.taskId && r.run === item.run);
    if (target && !target.answerFile) target.answerFile = `answers/${answerName}`;
  }

  await writeDataset(merged.dataset);
  return {
    ok: true,
    status: 200,
    rows: checked.rows.length,
    dataset: merged.dataset,
  };
}
