# AVALTO database backend

The SQL migration lives in [supabase/migrations/20261218000100_avalto_data.sql](../supabase/migrations/20261218000100_avalto_data.sql). It creates the data schema, reporting views, snapshot import and sync functions in a Supabase Postgres project. It does not create a Supabase project.

## Apply the migration

Run the SQL file in the SQL Editor of your Supabase project. If you manage migrations with the Supabase CLI, use its migration workflow instead of running the file manually. [Supabase migration documentation](https://supabase.com/docs/guides/deployment/database-migrations)

## Database worker

Install the backend dependencies with `npm ci --prefix backend`. Set `DATABASE_URL` in the backend environment to the connection string for your project. The worker accepts one JSON request per line on standard input and writes one JSON response per line.

```json
{"method":"snapshot","ownerId":"YOUR_SUPABASE_USER_UUID"}
```

Run `node backend/worker.mjs` and provide the request on standard input. Supported methods are `snapshot`, `import` with a `records` array, and `apply` with an `operation` from the app's sync queue.

The app's **Profile → Export data → Export JSON backup** produces the records array for an initial import. The target owner must already exist in the project's users table. Import only into an empty owner dataset. The export contains personal financial data.

## Hosting integration

`store.mjs` provides the database adapter. `handler.mjs` provides a Fetch-compatible data handler for POST sync, GET /snapshot and POST /import. Its caller must supply the owner ID from the hosting application's trusted request context. The handler does not establish identity itself.

The handler also supports POST /report using React PDF. If a hosted report handler is available, `EXPO_PUBLIC_REPORT_URL` can point to it. Exporting then sends the current transaction and scheduled-payment data to that service. Without this setting, the mobile app creates PDFs locally using Expo Print.

The current mobile app still uses a local profile. A hosted identity integration and endpoint are required before live multi-device sync can be enabled. The existing queue can target an endpoint through `EXPO_PUBLIC_SYNC_URL` once that integration exists. Initial imports also require reconciliation of the device's existing pending queue.

## Tests

Run `npm test --prefix backend` for adapter and handler tests and `npm run test:sql --prefix backend` for a local PostgreSQL-compatible migration test. The SQL test uses an in-memory database and does not connect to Supabase.
