import pg from 'pg';
import { createInterface } from 'node:readline';
import { createAvaltoStore } from './store.mjs';

// Run in a trusted backend environment. Each input line is one JSON request.
// This worker has no public HTTP listener.
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required.');
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
const store = createAvaltoStore(pool);
const input = createInterface({ input: process.stdin, crlfDelay: Infinity });
try {
  for await (const line of input) {
    if (!line.trim()) continue;
    try {
      const request = JSON.parse(line);
      let value;
      if (request.method === 'apply') value = await store.applyOperation(request.ownerId, request.operation);
      else if (request.method === 'import') value = await store.importSnapshot(request.ownerId, request.records);
      else if (request.method === 'snapshot') value = await store.getSnapshot(request.ownerId);
      else throw new Error('Unknown worker method.');
      process.stdout.write(JSON.stringify({ ok: true, value }) + '\n');
    } catch (error) {
      process.stdout.write(JSON.stringify({ ok: false, error: error.message }) + '\n');
    }
  }
} finally {
  await pool.end();
}
