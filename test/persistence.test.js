const assert = require('node:assert/strict');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { db, initDb, addCustomer, callNextCustomer, markServed, removeCustomer } = require('../database');

async function runPersistenceTest() {
  initDb();
  const createdIds = [];

  try {
    const c1 = addCustomer({
      name: 'Test Persist Served',
      phone: '(469) 555-2001',
      service: 'Beard Trim & Shape',
      notes: 'Keep history on serve'
    });
    const c2 = addCustomer({
      name: 'Test Persist Removed',
      phone: '(469) 555-2002',
      service: 'Kids Haircut',
      notes: 'Keep history on remove'
    });
    createdIds.push(c1.id, c2.id);

    callNextCustomer('Stylist 1 (Gurpreet)', c1.id);
    const served = markServed(c1.id);
    assert.equal(served.status, 'SERVED');
    assert.ok(served.served_at, 'served_at should be populated');

    const removed = removeCustomer(c2.id, 'No-show test');
    assert.equal(removed.status, 'REMOVED');
    assert.ok(removed.removed_at, 'removed_at should be populated');
    assert.ok(removed.notes.includes('No-show test'));

    // Open a fresh SQLite handle to verify data persisted to disk/WAL
    const dbPath = path.join(__dirname, '..', 'data', 'salon.db');
    const freshDb = new DatabaseSync(dbPath);
    try {
      const row1 = freshDb.prepare('SELECT * FROM queue_entries WHERE id = ?').get(c1.id);
      const row2 = freshDb.prepare('SELECT * FROM queue_entries WHERE id = ?').get(c2.id);
      assert.equal(row1.status, 'SERVED');
      assert.equal(row2.status, 'REMOVED');
    } finally {
      freshDb.close();
    }

    console.log('PASS: persistence.test.js (WAL durability and soft-delete history verified)');
  } finally {
    if (createdIds.length > 0) {
      const placeholders = createdIds.map(() => '?').join(',');
      db.prepare(`DELETE FROM queue_entries WHERE id IN (${placeholders})`).run(...createdIds);
    }
  }
}

if (require.main === module) {
  runPersistenceTest().catch((err) => {
    console.error('FAIL: persistence.test.js', err);
    process.exit(1);
  });
}

module.exports = runPersistenceTest;
