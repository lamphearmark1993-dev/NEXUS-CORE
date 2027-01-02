// NEXUS CORE — optional MongoDB Atlas store for the workspace document.
// Mirrors the existing PostgreSQL option in src/server.js: the whole workspace
// (projects, tasks, chat, docs, agent) is kept as ONE document {_id:'main'},
// with the JSON file still the fallback. Enable by setting MONGODB_URI.
//
//   import { createMongoState } from './mongoState.js';
//   const mongo = await createMongoState();          // null when MONGODB_URI unset/unreachable
//   const saved = mongo && await mongo.load();       // -> workspace object or null
//   if (mongo) await mongo.save(db);                 // upsert
//
// A free Atlas M0 cluster (512 MB) holds this easily; the doc limit is 16 MB,
// so save() refuses anything near that and the caller falls back to the file.

export const DOC_LIMIT_BYTES = 15 * 1024 * 1024;

export async function createMongoState({
  uri = process.env.MONGODB_URI,
  dbName = process.env.MONGODB_DB || 'nexus',
  collection = 'nexus_state',
  MongoClient = null, // injectable for tests
  log = console,
} = {}) {
  if (!uri) return null;
  try {
    const Client = MongoClient || (await import('mongodb')).MongoClient;
    const client = new Client(uri, { maxPoolSize: 3, serverSelectionTimeoutMS: 8000, appName: 'nexus-core' });
    await client.connect();
    const col = client.db(dbName).collection(collection);
    return {
      kind: 'mongodb',
      async load() {
        const row = await col.findOne({ _id: 'main' });
        return row ? row.data : null;
      },
      async save(data) {
        const size = Buffer.byteLength(JSON.stringify(data));
        if (size > DOC_LIMIT_BYTES) throw new Error(`workspace is ${size} bytes, over the MongoDB single-document limit`);
        await col.updateOne({ _id: 'main' }, { $set: { data, updated_at: new Date() } }, { upsert: true });
      },
      async ping() { await client.db(dbName).command({ ping: 1 }); return true; },
      async close() { await client.close(); },
    };
  } catch (e) {
    log.error('MongoDB unavailable, using file storage:', e.message);
    return null;
  }
}
