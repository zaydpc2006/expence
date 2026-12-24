// The caller supplies the owner ID from its trusted application context.
// This module performs database operations and does not resolve user identity.
export function createAvaltoStore(database) {
  async function scalar(sql, values) {
    const result = await database.query(sql, values);
    return result.rows[0]?.value;
  }
  function owner(value) {
    if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
      throw new Error('A valid owner UUID is required.');
    }
    return value;
  }
  return {
    async applyOperation(ownerId, operation) {
      return scalar('select avalto.apply_operation($1::uuid, $2::jsonb) as value', [owner(ownerId), JSON.stringify(operation)]);
    },
    async importSnapshot(ownerId, records) {
      return scalar('select avalto.import_snapshot($1::uuid, $2::jsonb) as value', [owner(ownerId), JSON.stringify(records)]);
    },
    async getSnapshot(ownerId) {
      return scalar('select avalto.get_snapshot($1::uuid) as value', [owner(ownerId)]);
    },
  };
}
