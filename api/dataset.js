import { readDataset } from '../lib/store.mjs';

export async function GET() {
  try {
    const d = await readDataset();
    const data = { meta: d.meta, runs: d.runs, aggregates: d.aggregates, notes: d.notes };
    const body = 'window.__OPEN_FIELD_DATA__=' + JSON.stringify(data).replace(/</g, '\\u003c') + ';';
    return new Response(body, {
      headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' },
    });
  } catch (err) {
    console.error('dataset script failed', err);
    return new Response('/* dataset unavailable; the page keeps its built-in copy */', {
      headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' },
    });
  }
}
