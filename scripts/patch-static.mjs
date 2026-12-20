// Applies the upload form and dynamic-dataset hooks to the published site files.
// Idempotent: already patched files are left as they are.
import fs from 'node:fs';
import path from 'node:path';

const JS = 'assets/index-DPIzCes-.js';

function patchBundle(siteDir) {
  const p = path.join(siteDir, JS);
  let s = fs.readFileSync(p, 'utf8');
  if (s.includes('window.__OPEN_FIELD_DATA__')) return false;
  const reps = [
    ['J={title:', 'J=window.__OPEN_FIELD_DATA__?.meta??{title:'],
    ['X=[{"modelId":"deepseek-v4-1-flash"', 'X=window.__OPEN_FIELD_DATA__?.runs??[{"modelId":"deepseek-v4-1-flash"'],
    ['ee=["Model names follow', 'ee=window.__OPEN_FIELD_DATA__?.notes??["Model names follow'],
    ['ne={"measuredModels":1', 'ne=window.__OPEN_FIELD_DATA__?.aggregates??{"measuredModels":1'],
  ];
  for (const [a, b] of reps) {
    const i = s.indexOf(a);
    if (i < 0) throw new Error('bundle string not found: ' + a.slice(0, 60));
    s = s.slice(0, i) + b + s.slice(i + a.length);
  }
  fs.writeFileSync(p, s);
  return true;
}

function patchHtml(siteDir) {
  const p = path.join(siteDir, 'index.html');
  let h = fs.readFileSync(p, 'utf8');
  if (h.includes('id="upload-form"')) return false;
  const rep = (a, b) => { if (!h.includes(a)) throw new Error('html string not found: ' + a.slice(0, 70)); h = h.split(a).join(b); };
  rep('    <script type="module" crossorigin src="/assets/index-DPIzCes-.js"></script>',
`    <script src="/api/dataset.js"></script>\n    <script type="module" crossorigin src="/assets/index-DPIzCes-.js"></script>`);
  rep('    <link rel="stylesheet" crossorigin href="/assets/style-DfQ5MsLy.css">',
`    <link rel="stylesheet" crossorigin href="/assets/style-DfQ5MsLy.css">\n    <style>\n      .upload-box{margin-top:28px;padding:24px;border:1px solid rgba(255,255,255,.14);border-radius:18px;background:rgba(255,255,255,.04)}\n      .upload-box h3{margin:0 0 8px;font-size:1.15rem}\n      .upload-box p{margin:0 0 10px;line-height:1.55}\n      .upload-box .upload-schema{font-family:"IBM Plex Mono",ui-monospace,monospace;font-size:.78rem;opacity:.85;overflow-wrap:anywhere}\n      .upload-form{display:flex;flex-wrap:wrap;gap:12px;align-items:center;margin:16px 0 8px}\n      .upload-form label{display:flex;flex-direction:column;gap:6px;font-size:.8rem;letter-spacing:.04em;text-transform:uppercase;opacity:.85}\n      .upload-form input[type=file]{font:inherit;font-size:.9rem;text-transform:none;letter-spacing:0;color:inherit;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.18);border-radius:10px;padding:9px 12px;max-width:100%}\n      .upload-form button[disabled]{opacity:.55;cursor:wait}\n      .upload-status{min-height:1.4em;font-size:.9rem;margin:6px 0 0}\n      .upload-status.is-ok{color:#7DE2D1}\n      .upload-status.is-error{color:#FF9B8A}\n      .upload-status.is-busy{opacity:.8}\n    </style>`);
  rep('              <p class="join-small">Send your filled sheet or import file to Merlijn in the Freebuff Discord. Freebuff is free; no paid plan or API key is needed.</p>',
'              <p class="join-small">Use the upload form below, or send your filled sheet to Merlijn in the Freebuff Discord. Freebuff is free; no paid plan or API key is needed.</p>');
  rep('                    <div><strong>Fill in the sheet</strong><p>One row per answer. Send the CSV or JSON to Merlijn.</p></div>',
'                    <div><strong>Fill in the sheet</strong><p>One row per answer. Use the answer sheet columns or the JSON import format.</p></div>');
  rep('                    <div><strong>Import and view</strong><p><code>npm run bench:import -- your-results.csv</code> updates the dataset and the site.</p></div>',
'                    <div><strong>Upload and view</strong><p>Upload the CSV or JSON below. The server checks every row, keeps the raw file and updates the dataset and this page. Locally, <code>npm run bench:import -- your-results.csv</code> does the same.</p></div>');
  rep('          <div class="downloads">',
`          <div class="upload-box" id="upload">\n            <h3>Upload results</h3>\n            <p>Upload a CSV or JSON file in the answer-sheet or import format. One row per answer. The server validates every row before it changes anything.</p>\n            <p class="upload-schema"><strong>Required fields:</strong> modelId, taskId, run, date, reviewer, score.<br /><strong>Optional fields:</strong> modelName, taskName, passedTests, timeToFirstTokenMs, timeToAnswerMs, hoursUsed, notes, answerFile, rawAnswer. Leave a value empty if it was not measured; empty stays empty. Scores run from 0 to 100. Dates use YYYY-MM-DD. Runs use whole numbers from 1 to 99.</p>\n            <form id="upload-form" class="upload-form" enctype="multipart/form-data" method="post" action="/api/upload">\n              <label for="upload-file">CSV or JSON file<input id="upload-file" name="file" type="file" accept=".csv,.json,text/csv,application/json" required /></label>\n              <button class="btn btn-dark" type="submit">Upload and validate</button>\n            </form>\n            <p id="upload-status" class="upload-status" role="status" aria-live="polite"></p>\n            <p class="join-small" id="dataset-revision"></p>\n            <p class="join-small">After upload: the server checks every row. If all rows are valid, it stores the raw file and the dataset updates; this page reloads with the new scores. If any row is invalid, the upload is rejected with the row errors and the current data stays unchanged. The raw uploaded file and any <code>rawAnswer</code> are kept. No secret is sent to the browser.</p>\n          </div>\n\n          <div class="downloads">`);
  rep('  </body>', '    <script src="/assets/upload.js"></script>\n  </body>');
  fs.writeFileSync(p, h);
  return true;
}

export function patchStatic(siteDir) {
  const b = patchBundle(siteDir);
  const h = patchHtml(siteDir);
  return { bundle: b, html: h };
}
