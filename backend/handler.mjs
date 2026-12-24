// Fetch-compatible data handler. The hosting application supplies the owner ID
// from its trusted request context. Do not take it from a request body.
export async function handleAvaltoData(request, ownerId, store) {
  if (!ownerId) return Response.json({ error: 'Owner context required.' }, { status: 400 });
  try {
    const path = new URL(request.url).pathname;
    if (request.method === 'POST' && path.endsWith('/report')) {
      const { transactions, recurring, accent } = await request.json();
      const { renderFinancialReport } = await import('./report.mjs');
      const pdf = await renderFinancialReport(transactions, recurring, accent);
      return new Response(new Uint8Array(pdf), { headers: { 'content-type': 'application/pdf' } });
    }
    if (request.method === 'GET' && path.endsWith('/snapshot')) {
      return Response.json({ records: await store.getSnapshot(ownerId) });
    }
    if (request.method === 'POST' && path.endsWith('/import')) {
      const body = await request.json();
      return Response.json({ imported: await store.importSnapshot(ownerId, body.records) });
    }
    if (request.method === 'POST') {
      const operation = await request.json();
      const result = await store.applyOperation(ownerId, operation);
      return Response.json(result, { status: result.status === 'conflict' ? 409 : 200 });
    }
    return Response.json({ error: 'Method not supported.' }, { status: 405 });
  } catch (error) {
    return Response.json({ error: error.message ?? 'Database request failed.' }, { status: 400 });
  }
}
