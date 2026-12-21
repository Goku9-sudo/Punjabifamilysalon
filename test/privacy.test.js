const assert = require('node:assert/strict');
const { db, initDb, addCustomer, getDisplayQueue, maskNameForDisplay } = require('../database');

async function runPrivacyTest() {
  initDb();
  const createdIds = [];

  try {
    assert.equal(maskNameForDisplay('Rajesh Kumar'), 'Rajesh K.');
    assert.equal(maskNameForDisplay('Aman'), 'Aman');

    const secretPhone = '(469) 555-9999';
    const secretNote = 'VIP_PRIVATE_NOTE_DO_NOT_LEAK';
    const cust = addCustomer({
      name: 'Manpreet Kaur',
      phone: secretPhone,
      service: 'Signature Blowout',
      notes: secretNote
    });
    createdIds.push(cust.id);

    const displayData = getDisplayQueue();
    const serialized = JSON.stringify(displayData);

    assert.ok(!serialized.includes(secretPhone), 'Phone number must never appear on TV display');
    assert.ok(!serialized.includes(secretNote), 'Internal notes must never appear on TV display');
    assert.ok(serialized.includes('Manpreet K.'), 'Name should be masked on TV display');

    const match = displayData.lobby.find((entry) => entry.display_name === 'Manpreet K.');
    assert.ok(match, 'Masked entry should be in display lobby');
    assert.equal(match.id, undefined, 'Database ID must not be exposed on TV display');
    assert.equal(match.phone, undefined, 'Phone field must not exist on TV display');
    assert.equal(match.notes, undefined, 'Notes field must not exist on TV display');

    console.log('PASS: privacy.test.js (TV display masking and zero-leak check verified)');
  } finally {
    if (createdIds.length > 0) {
      const placeholders = createdIds.map(() => '?').join(',');
      db.prepare(`DELETE FROM queue_entries WHERE id IN (${placeholders})`).run(...createdIds);
    }
  }
}

if (require.main === module) {
  runPrivacyTest().catch((err) => {
    console.error('FAIL: privacy.test.js', err);
    process.exit(1);
  });
}

module.exports = runPrivacyTest;
