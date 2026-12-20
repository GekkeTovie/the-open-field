import { listUploads } from '../lib/store.mjs';

export async function GET() {
  try {
    const uploads = await listUploads(20);
    return Response.json({ uploads }, { headers: { 'cache-control': 'no-store' } });
  } catch (err) {
    console.error('uploads list failed', err);
    return Response.json({ uploads: [] }, { status: 500 });
  }
}
