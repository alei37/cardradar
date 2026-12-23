import { getStats, openDb, seedFromCatalog } from './db.js';

const db = openDb();
const seeded = seedFromCatalog(db);
console.log(`[seed] upserted ${seeded} games`);
console.log('[seed] stats', getStats(db));
