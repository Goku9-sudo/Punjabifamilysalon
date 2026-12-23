const express = require('express');
const ExcelJS = require('exceljs');
const { getHistoricalEntries, customerNames } = require('../database');

const router = express.Router();

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const STATUS_STYLES = {
  SERVED: { fill: 'FFDCFCE7', font: 'FF166534' },
  CALLED: { fill: 'FFFEF3C7', font: 'FF92400E' },
  WAITING: { fill: 'FFDBEAFE', font: 'FF1E40AF' },
  REMOVED: { fill: 'FFFEE2E2', font: 'FF991B1B' }
};

async function buildExcelWorkbook(entries, reportTitle, dateScopeLabel) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Punjabi Family Salon';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Walk-In Queue Report', {
    views: [{ state: 'frozen', ySplit: 6 }]
  });

  // Brand Header
  sheet.mergeCells('A1:N1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = 'PUNJABI FAMILY SALON — FRISCO, TEXAS';
  titleCell.font = { name: 'Calibri', size: 16, bold: true, color: { argb: 'FFF59E0B' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E1035' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(1).height = 32;

  sheet.mergeCells('A2:N2');
  const subCell = sheet.getCell('A2');
  subCell.value = `${reportTitle}  |  Scope: ${dateScopeLabel}  |  Generated: ${new Date().toLocaleString('en-US')}`;
  subCell.font = { name: 'Calibri', size: 11, color: { argb: 'FFE9D5FF' } };
  subCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF2E1065' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(2).height = 22;

  // KPI Summary Row (Row 4)
  const totalWalkIns = entries.length;
  const servedCount = entries.filter(e => e.status === 'SERVED').length;
  const removedCount = entries.filter(e => e.status === 'REMOVED').length;
  const activeCount = entries.filter(e => e.status === 'WAITING' || e.status === 'CALLED').length;
  const waitTimes = entries
    .map(e => e.wait_duration_minutes)
    .filter(v => typeof v === 'number' && !Number.isNaN(v) && v >= 0);
  const avgWait = waitTimes.length
    ? Math.round(waitTimes.reduce((sum, v) => sum + v, 0) / waitTimes.length)
    : 0;

  const kpis = [
    ['A4', 'Total Walk-Ins', totalWalkIns, 'FFEDE9FE', 'FF4C1D95'],
    ['C4', 'Served (Completed)', servedCount, 'FFDCFCE7', 'FF166534'],
    ['E4', 'Cancelled / Removed', removedCount, 'FFFEE2E2', 'FF991B1B'],
    ['G4', 'Active In Queue', activeCount, 'FFDBEAFE', 'FF1E40AF'],
    ['I4', 'Avg Wait (Minutes)', avgWait, 'FFFEF3C7', 'FF92400E']
  ];

  sheet.getRow(4).height = 26;
  kpis.forEach(([cellRef, label, value, bg, fg]) => {
    const colLetter = cellRef[0];
    const nextColLetter = String.fromCharCode(colLetter.charCodeAt(0) + 1);
    const labelCell = sheet.getCell(`${colLetter}4`);
    const valueCell = sheet.getCell(`${nextColLetter}4`);

    labelCell.value = label;
    labelCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: fg } };
    labelCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    labelCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };

    valueCell.value = value;
    valueCell.font = { name: 'Calibri', size: 12, bold: true, color: { argb: fg } };
    valueCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
    valueCell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  // Table Headers (Row 6)
  const headers = [
    'ID',
    'First Name',
    'Last Name',
    'Phone Number',
    'Requested Service',
    'Notes',
    'Status',
    'Stylist Station',
    'Checked In',
    'Called At',
    'Served At',
    'Removed At',
    'Wait (min)',
    'Service (min)'
  ];

  const headerRow = sheet.getRow(6);
  headerRow.height = 24;
  headers.forEach((title, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = title;
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4C1D95' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  // Data Rows
  entries.forEach((entry, index) => {
    const row = sheet.getRow(7 + index);
    row.height = 20;
    const { first, last } = customerNames(entry);
    const values = [
      entry.id,
      first,
      last,
      entry.phone || '',
      entry.service || '',
      entry.notes || '',
      entry.status || '',
      entry.stylist_name || '-',
      entry.created_at || '-',
      entry.called_at || '-',
      entry.served_at || '-',
      entry.removed_at || '-',
      entry.wait_duration_minutes ?? '-',
      entry.service_duration_minutes ?? '-'
    ];

    values.forEach((val, colIdx) => {
      const cell = row.getCell(colIdx + 1);
      cell.value = val;
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF111827' } };
      cell.alignment = {
        vertical: 'middle',
        horizontal: colIdx === 0 || colIdx === 6 || colIdx >= 12 ? 'center' : 'left'
      };

      if (index % 2 === 1 && colIdx !== 6) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF9FAFB' } };
      }

      if (colIdx === 6) {
        const style = STATUS_STYLES[entry.status] || { fill: 'FFF3F4F6', font: 'FF374151' };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: style.fill } };
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: style.font } };
      }
    });
  });

  // Column widths
  const widths = [8, 22, 22, 16, 28, 26, 12, 22, 20, 20, 20, 20, 12, 14];
  widths.forEach((w, idx) => {
    sheet.getColumn(idx + 1).width = w;
  });

  return workbook;
}

router.get('/today/excel', async (req, res) => {
  try {
    const today = getLocalDateString();
    const entries = getHistoricalEntries(today);
    const workbook = await buildExcelWorkbook(entries, "Today's Walk-In Queue Report", today);
    const buffer = await workbook.xlsx.writeBuffer();

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="punjabi-family-salon-${today}.xlsx"`
    );
    res.send(Buffer.from(buffer));
  } catch (err) {
    console.error('Excel export error (today):', err);
    res.status(500).json({ error: 'Failed to generate today Excel report' });
  }
});

router.get('/all/excel', async (req, res) => {
  try {
    const entries = getHistoricalEntries(null);
    const workbook = await buildExcelWorkbook(entries, 'All-Time Walk-In Queue Report', 'All History');
    const buffer = await workbook.xlsx.writeBuffer();

    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="punjabi-family-salon-all-time.xlsx"'
    );
    res.send(Buffer.from(buffer));
  } catch (err) {
    console.error('Excel export error (all):', err);
    res.status(500).json({ error: 'Failed to generate all-time Excel report' });
  }
});

module.exports = router;
module.exports.buildExcelWorkbook = buildExcelWorkbook;
module.exports.getLocalDateString = getLocalDateString;
