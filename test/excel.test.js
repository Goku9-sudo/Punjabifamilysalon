const assert = require('node:assert/strict');
const ExcelJS = require('exceljs');
const { buildExcelWorkbook } = require('../routes/reports');

async function runExcelTest() {
  const sampleEntries = [
    {
      id: 1,
      first_name: 'Gur Preet', last_name: 'Singh',
      phone: '(469) 555-0101',
      service: "Men's Haircut",
      notes: 'Regular',
      status: 'SERVED',
      stylist_name: 'Stylist 1 (Gurpreet)',
      created_at: '2026-12-13 10:00:00',
      called_at: '2026-12-13 10:08:00',
      served_at: '2026-12-13 10:35:00',
      removed_at: null,
      wait_duration_minutes: 8,
      service_duration_minutes: 27
    },
    {
      id: 2,
      name: 'Simran Kaur',
      phone: '(469) 555-0102',
      service: 'Signature Blowout',
      notes: '',
      status: 'WAITING',
      stylist_name: null,
      created_at: '2026-12-13 10:15:00',
      called_at: null,
      served_at: null,
      removed_at: null,
      wait_duration_minutes: 5,
      service_duration_minutes: null
    }
  ];

  const workbook = await buildExcelWorkbook(sampleEntries, 'Test Queue Report', '2026-12-13');
  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  assert.ok(buffer.length > 1000, 'Generated XLSX buffer should be non-empty');

  const parsed = new ExcelJS.Workbook();
  await parsed.xlsx.load(buffer);
  const sheet = parsed.getWorksheet('Walk-In Queue Report');
  assert.ok(sheet, 'Worksheet "Walk-In Queue Report" must exist');
  assert.equal(sheet.getCell('A1').value, 'PUNJABI FAMILY SALON — FRISCO, TEXAS');
  assert.equal(sheet.getCell('B4').value, 2);
  assert.equal(sheet.getCell('B7').value, 'Gur Preet');
  assert.equal(sheet.getCell('B8').value, 'Simran');
  assert.equal(sheet.getCell('C7').value, 'Singh');
  assert.equal(sheet.getCell('C8').value, 'Kaur');

  console.log('PASS: excel.test.js (ExcelJS workbook generation and binary verification)');
}

if (require.main === module) {
  runExcelTest().catch((err) => {
    console.error('FAIL: excel.test.js', err);
    process.exit(1);
  });
}

module.exports = runExcelTest;
