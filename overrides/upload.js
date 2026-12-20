// Upload form for The Open Field. The browser only talks to /api/upload;
// storage credentials stay on the server.
(() => {
  const form = document.getElementById('upload-form');
  if (!form) return;
  const status = document.getElementById('upload-status');
  const button = form.querySelector('button[type="submit"]');
  const input = form.querySelector('input[type="file"]');
  const revision = document.getElementById('dataset-revision');
  if (revision) {
    fetch('/api/benchmark', { cache: 'no-store' }).then(r => r.json()).then(d => {
      const rev = d.revision || 1;
      revision.textContent = `Dataset revision ${rev} · last updated ${d.meta?.lastUpdated || 'unknown'}${d.meta?.lastUpload ? ' · last upload ' + d.meta.lastUpload.rows + ' row(s)' : ''}`;
    }).catch(() => {});
  }
  const say = (text, kind) => {
    status.textContent = text;
    status.className = 'upload-status' + (kind ? ' is-' + kind : '');
  };
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const file = input.files && input.files[0];
    if (!file) { say('Choose a CSV or JSON file first.', 'error'); return; }
    button.disabled = true;
    say('Uploading and checking every row...', 'busy');
    try {
      const body = new FormData();
      body.append('file', file, file.name);
      const res = await fetch('/api/upload', { method: 'POST', body });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        const errors = Array.isArray(data.errors) ? data.errors : ['The upload was rejected.'];
        say('Upload rejected. The current dataset is unchanged. ' + errors.slice(0, 8).join(' '), 'error');
        return;
      }
      say(`Accepted ${data.rows} row(s). Dataset revision ${data.revision}: ${data.totalRuns} runs, ${data.cellsFilled}/${data.cellsTotal} cells filled. Reloading...`, 'ok');
      setTimeout(() => window.location.reload(), 900);
    } catch (err) {
      say('Upload failed: the server could not be reached. The current dataset is unchanged.', 'error');
    } finally {
      button.disabled = false;
    }
  });
})();
