const assert = require('node:assert/strict');
const { db, initDb, addCustomer, callNextCustomer } = require('../database');

async function runConcurrencyTest() {
  initDb();
  const createdIds = [];

  try {
    for (let i = 1; i <= 7; i++) {
      const cust = addCustomer({
        name: `Test Concurrent Guest ${i}`,
        phone: `(469) 555-100${i}`,
        service: "Men's Haircut",
        notes: 'Concurrency test'
      });
      createdIds.push(cust.id);
    }

    // Call next 7 times concurrently in the same tick for 7 stylists
    const results = await Promise.all(
      Array.from({ length: 7 }, (_, idx) =>
        Promise.resolve().then(() => callNextCustomer(`Stylist ${idx + 1}`))
      )
    );

    const calledCustomers = results.filter(Boolean);
    assert.equal(calledCustomers.length, 7, 'All 7 stylists should receive a customer');

    const uniqueIds = new Set(calledCustomers.map((c) => c.id));
    assert.equal(uniqueIds.size, 7, 'Every stylist must receive a unique customer');

    calledCustomers.forEach((c) => {
      assert.equal(c.status, 'CALLED');
    });

    console.log('PASS: concurrency.test.js (7 simultaneous calls -> 7 unique customers)');
  } finally {
    if (createdIds.length > 0) {
      const placeholders = createdIds.map(() => '?').join(',');
      db.prepare(`DELETE FROM queue_entries WHERE id IN (${placeholders})`).run(...createdIds);
    }
  }
}

if (require.main === module) {
  runConcurrencyTest().catch((err) => {
    console.error('FAIL: concurrency.test.js', err);
    process.exit(1);
  });
}

module.exports = runConcurrencyTest;
