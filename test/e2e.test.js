const assert = require('node:assert/strict');
const http = require('node:http');
const app = require('../server');
const { db } = require('../database');

async function runE2eTest() {
  const createdIds = [];
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. HTML routes & static brand panel asset
    for (const route of ['/', '/register', '/console', '/display']) {
      const res = await fetch(`${baseUrl}${route}`);
      assert.equal(res.status, 200, `Expected 200 for ${route}`);
      const html = await res.text();
      assert.ok(html.includes('Punjabi Family Salon'), `Expected salon title on ${route}`);
    }
    const brandAssetRes = await fetch(`${baseUrl}/assets/display/brand-panel.png`);
    assert.equal(brandAssetRes.status, 200, 'Expected 200 for /assets/display/brand-panel.png');
    const brandAssetBuf = Buffer.from(await brandAssetRes.arrayBuffer());
    assert.ok(brandAssetBuf.length > 100000, 'Expected non-empty brand-panel.png asset');

    // 2. Check-in -> Call Next -> Privacy Display -> Serve
    const checkinRes = await fetch(`${baseUrl}/api/checkin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        first_name: ' Har Preet ', last_name: 'Gill Singh',
        phone: '(469) 555-7777',
        service: "Men's Haircut",
        notes: 'E2E_PRIVATE_NOTE'
      })
    });
    assert.equal(checkinRes.status, 201);
    const checkinData = await checkinRes.json();
    createdIds.push(checkinData.customer.id);

    const callRes = await fetch(`${baseUrl}/api/call-next`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        stylist_name: 'Stylist 7 (Raj)',
        customer_id: checkinData.customer.id
      })
    });
    assert.equal(callRes.status, 200);
    const callData = await callRes.json();
    assert.equal(callData.called.status, 'CALLED');

    const displayRes = await fetch(`${baseUrl}/api/display`);
    assert.equal(displayRes.status, 200);
    const displayText = await displayRes.text();
    assert.equal(callData.called.name, 'Har Preet Gill Singh');
    assert.ok(displayText.includes('Har Preet G.'));
    assert.ok(JSON.parse(displayText).called.some(c => c.first_name === 'Har Preet'));
    assert.ok(!displayText.includes('Gill'));
    assert.ok(!displayText.includes('555-7777'));
    assert.ok(!displayText.includes('E2E_PRIVATE_NOTE'));

    const serveRes = await fetch(`${baseUrl}/api/serve/${checkinData.customer.id}`, {
      method: 'POST'
    });
    assert.equal(serveRes.status, 200);
    const serveData = await serveRes.json();
    assert.equal(serveData.customer.status, 'SERVED');

    // 3. Excel endpoint
    const excelRes = await fetch(`${baseUrl}/api/reports/today/excel`);
    assert.equal(excelRes.status, 200);
    assert.ok(
      excelRes.headers.get('content-type').includes('spreadsheetml.sheet'),
      'Expected .xlsx content-type'
    );
    const excelBuf = Buffer.from(await excelRes.arrayBuffer());
    assert.ok(excelBuf.length > 1000);

    // 4. SSE endpoint handshake
    await new Promise((resolve, reject) => {
      const req = http.get(`${baseUrl}/api/events`, (res) => {
        assert.equal(res.statusCode, 200);
        assert.ok(res.headers['content-type'].includes('text/event-stream'));
        res.once('data', (chunk) => {
          const text = chunk.toString('utf8');
          assert.ok(text.includes('connected'));
          req.destroy();
          resolve();
        });
      });
      req.on('error', (err) => {
        if (err.code !== 'ECONNRESET') reject(err);
      });
    });

    console.log('PASS: e2e.test.js (HTML routes, API lifecycle, SSE, and Excel HTTP endpoints)');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (createdIds.length > 0) {
      const placeholders = createdIds.map(() => '?').join(',');
      db.prepare(`DELETE FROM queue_entries WHERE id IN (${placeholders})`).run(...createdIds);
    }
  }
}

if (require.main === module) {
  runE2eTest().catch((err) => {
    console.error('FAIL: e2e.test.js', err);
    process.exit(1);
  });
}

module.exports = runE2eTest;
