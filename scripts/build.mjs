// Builds public/ for Vercel and local runs.
// The original Vite source lives in another workspace and is not readable here.
// If a static asset is missing from site/, it is fetched from the published
// Freebuff Sites copy, then the upload form and dynamic data hooks are applied.
import fs from 'node:fs';
import path from 'node:path';
import { patchStatic } from './patch-static.mjs';

const root = process.cwd();
const src = path.join(root, 'site');
const out = path.join(root, 'public');
const BASE = (process.env.SITE_SOURCE_URL || 'https://the-open-field-j9ade1-preview.freebuff.site').replace(/\/$/, '');

const FILES = [
  'index.html', 'benchmark.json', 'benchmark-results-template.csv', 'favicon.svg', 'og.png',
  'assets/index-DPIzCes-.js', 'assets/style-DfQ5MsLy.css', 'assets/scene-Cqx8buVr.js',
  'assets/dm-sans-latin-400-normal-BwCSEQnW.woff', 'assets/dm-sans-latin-400-normal-CW0RaeGs.woff2',
  'assets/dm-sans-latin-500-normal-B9HHJjqV.woff2', 'assets/dm-sans-latin-500-normal-Dr3UlScf.woff',
  'assets/dm-sans-latin-600-normal-Aqo67rzb.woff2', 'assets/dm-sans-latin-600-normal-BmdmIIQ2.woff',
  'assets/dm-sans-latin-700-normal-CUSSCpQX.woff', 'assets/dm-sans-latin-700-normal-DvUfVpUG.woff2',
  'assets/ibm-plex-mono-latin-400-normal-B6RhGwqP.woff2', 'assets/ibm-plex-mono-latin-400-normal-VQZwGNOI.woff',
  'assets/ibm-plex-mono-latin-500-normal-DCk7SIos.woff2', 'assets/ibm-plex-mono-latin-500-normal-DRBRHyJt.woff',
  'assets/syne-latin-700-normal-AF3Rs61n.woff2', 'assets/syne-latin-700-normal-Cd-_iCn5.woff',
  'assets/syne-latin-800-normal-BuJcbPcX.woff', 'assets/syne-latin-800-normal-EehdNYzx.woff2',
];

async function ensureFiles() {
  for (const rel of FILES) {
    const dest = path.join(src, rel);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 0) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const res = await fetch(`${BASE}/${rel}`);
    if (!res.ok) throw new Error(`Missing ${rel} and could not fetch it from ${BASE} (HTTP ${res.status}).`);
    fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
    console.log('build: fetched', rel);
  }
}

await ensureFiles();
fs.mkdirSync(path.join(src, 'assets'), { recursive: true });
fs.copyFileSync(path.join(root, 'overrides', 'upload.js'), path.join(src, 'assets', 'upload.js'));
const patched = patchStatic(src);
console.log('build: patch', JSON.stringify(patched));

// Server functions read data/seed.json. Keep it aligned with the local dataset.
const seed = path.join(root, 'data', 'seed.json');
fs.mkdirSync(path.dirname(seed), { recursive: true });
fs.copyFileSync(path.join(src, 'benchmark.json'), seed);

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(src, out, { recursive: true });
console.log('build: copied site/ to public/');
