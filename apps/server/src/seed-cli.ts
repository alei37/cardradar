import path from 'node:path';
import { getStats, openDb, ROOT, seedFromCatalog } from './db.js';

try {
  process.loadEnvFile(path.join(ROOT, '.env'));
} catch {
  // ignore missing env
}

const db = openDb();
const seeded = seedFromCatalog(db);
console.log(`[seed] upserted ${seeded} games`);
console.log('[seed] stats', getStats(db));
