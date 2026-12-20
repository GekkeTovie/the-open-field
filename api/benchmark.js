import { readDataset } from '../lib/store.mjs';

export async function GET(request) {
  try {
    const dataset = await readDataset();
    const json = JSON.stringify(dataset);
    if (new URL(request.url).searchParams.has('download')) {
      return new Response(json + '\n', {
        headers: {
          'content-type': 'application/json; charset=utf-8',
          'content-disposition': 'attachment; filename="benchmark.json"',
          'cache-control': 'no-store',
        },
      });
    }
    return new Response(json, {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  } catch (err) {
    console.error('benchmark read failed', err);
    return Response.json({ error: 'The dataset could not be read.' }, { status: 500 });
  }
}
