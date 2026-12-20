import { handleUpload } from '../lib/store.mjs';

export async function POST(request) {
  try {
    const type = request.headers.get('content-type') || '';
    if (!type.includes('multipart/form-data')) {
      return Response.json({ ok: false, errors: ['Send the file as multipart/form-data in the "file" field.'] }, { status: 400 });
    }
    const form = await request.formData();
    const file = form.get('file');
    if (!file || typeof file === 'string') {
      return Response.json({ ok: false, errors: ['No file was uploaded. Choose a CSV or JSON file.'] }, { status: 400 });
    }
    if (file.size > 512 * 1024) {
      return Response.json({ ok: false, errors: ['The uploaded file is larger than 512 KB.'] }, { status: 413 });
    }
    const text = await file.text();
    const result = await handleUpload(text, file.name || 'upload');
    if (!result.ok) {
      return Response.json({ ok: false, errors: result.errors }, { status: result.status });
    }
    const a = result.dataset.aggregates;
    return Response.json({
      ok: true,
      rows: result.rows,
      revision: result.dataset.revision,
      totalRuns: a.totalRuns,
      cellsFilled: a.cellsFilled,
      cellsTotal: a.cellsTotal,
      measuredModels: a.measuredModels,
    });
  } catch (err) {
    console.error('upload failed', err);
    return Response.json({ ok: false, errors: ['The upload could not be processed. The current dataset is unchanged.'] }, { status: 500 });
  }
}
