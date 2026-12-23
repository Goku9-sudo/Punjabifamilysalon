const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');

// Ensure data directory exists
const dataDir = path.join(__dirname, 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'salon.db');
const db = new DatabaseSync(dbPath);

// Enable WAL mode for high concurrency & durability
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA synchronous = NORMAL;');
db.exec('PRAGMA busy_timeout = 5000;');

// Initialize database schema
function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS queue_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      first_name TEXT,
      last_name TEXT,
      phone TEXT NOT NULL,
      service TEXT NOT NULL,
      notes TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'WAITING', -- 'WAITING', 'CALLED', 'SERVED', 'REMOVED'
      stylist_name TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      called_at TEXT DEFAULT NULL,
      served_at TEXT DEFAULT NULL,
      removed_at TEXT DEFAULT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE INDEX IF NOT EXISTS idx_status_created ON queue_entries (status, created_at);
  `);
  // Preserve legacy rows without guessing where their surname starts.
  const columns = db.prepare('PRAGMA table_info(queue_entries)').all();
  for (const field of ['first_name', 'last_name']) {
    if (!columns.some(column => column.name === field)) {
      db.exec('ALTER TABLE queue_entries ADD COLUMN ' + field + ' TEXT');
    }
  }
}

initDb();

function customerNames({ first_name, last_name, name }) {
  if (first_name != null || last_name != null) {
    return {
      first: typeof first_name === 'string' ? first_name.trim() : '',
      last: typeof last_name === 'string' ? last_name.trim() : ''
    };
  }
  const [first, ...rest] = (typeof name === 'string' ? name.trim() : '').split(/\s+/);
  return { first, last: rest.join(' ') };
}

/**
 * Add a new customer to the waitlist (status: WAITING)
 */
function addCustomer({ name, first_name, last_name, phone, service, notes = '' }) {
  const { first, last } = customerNames({ name, first_name, last_name });
  if (!first || (!last && (first_name !== undefined || last_name !== undefined))) {
    throw new Error('First and last name are required');
  }
  if (!phone || !phone.trim()) {
    throw new Error('Phone number is required');
  }
  if (!service || !service.trim()) {
    throw new Error('Service selection is required');
  }

  const cleanName = [first, last].filter(Boolean).join(' ');
  const cleanPhone = phone.trim();
  const cleanService = service.trim();
  const cleanNotes = (notes || '').trim();

  const insertStmt = db.prepare(`
    INSERT INTO queue_entries (name, first_name, last_name, phone, service, notes, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'WAITING', datetime('now', 'localtime'), datetime('now', 'localtime'))
  `);

  const info = insertStmt.run(cleanName, first, last, cleanPhone, cleanService, cleanNotes);
  const newId = Number(info.lastInsertRowid);

  // Return the newly created record with its waiting position
  const recordStmt = db.prepare('SELECT * FROM queue_entries WHERE id = ?');
  const record = recordStmt.get(newId);

  const posStmt = db.prepare(`
    SELECT COUNT(*) as pos FROM queue_entries
    WHERE status = 'WAITING' AND id <= ?
  `);
  const posResult = posStmt.get(newId);
  record.position = posResult ? posResult.pos : 1;

  return record;
}

/**
 * Concurrency-safe Call Next Customer
 * Atomically selects the oldest WAITING customer (or specific customerId) and transitions to CALLED.
 * Multiple staff calling simultaneously will never get the same customer.
 */
function callNextCustomer(stylistName = 'Stylist', customerId = null) {
  db.exec('BEGIN IMMEDIATE');
  try {
    let nextCust;
    if (customerId) {
      const selectStmt = db.prepare(`
        SELECT id, name, phone, service, notes, created_at
        FROM queue_entries
        WHERE id = ? AND status = 'WAITING'
      `);
      nextCust = selectStmt.get(customerId);
    } else {
      const selectStmt = db.prepare(`
        SELECT id, name, phone, service, notes, created_at
        FROM queue_entries
        WHERE status = 'WAITING'
        ORDER BY id ASC
        LIMIT 1
      `);
      nextCust = selectStmt.get();
    }

    if (!nextCust) {
      db.exec('COMMIT');
      return null; // Queue is empty or customer not in waiting
    }

    const updateStmt = db.prepare(`
      UPDATE queue_entries
      SET status = 'CALLED',
          called_at = datetime('now', 'localtime'),
          stylist_name = ?,
          updated_at = datetime('now', 'localtime')
      WHERE id = ? AND status = 'WAITING'
    `);
    const updateResult = updateStmt.run(stylistName, nextCust.id);

    if (updateResult.changes === 0) {
      // Another concurrent worker just called this customer
      db.exec('COMMIT');
      return customerId ? null : callNextCustomer(stylistName);
    }

    db.exec('COMMIT');

    const getStmt = db.prepare('SELECT * FROM queue_entries WHERE id = ?');
    return getStmt.get(nextCust.id);
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch (_) {}
    throw err;
  }
}

/**
 * Mark a customer as SERVED (completed)
 * Leaves active queue, remains in historical database
 */
function markServed(id) {
  const stmt = db.prepare(`
    UPDATE queue_entries
    SET status = 'SERVED',
        served_at = datetime('now', 'localtime'),
        updated_at = datetime('now', 'localtime')
    WHERE id = ? AND status IN ('CALLED', 'WAITING')
  `);
  const result = stmt.run(id);
  if (result.changes === 0) {
    throw new Error(`Customer #${id} not found in active status to serve`);
  }
  const getStmt = db.prepare('SELECT * FROM queue_entries WHERE id = ?');
  return getStmt.get(id);
}

/**
 * Remove a customer from the queue (cancelled or no-show)
 * Leaves active queue, remains in historical database
 */
function removeCustomer(id, reason = '') {
  const stmt = db.prepare(`
    UPDATE queue_entries
    SET status = 'REMOVED',
        notes = CASE WHEN ? != '' THEN notes || ' [Removed: ' || ? || ']' ELSE notes END,
        removed_at = datetime('now', 'localtime'),
        updated_at = datetime('now', 'localtime')
    WHERE id = ? AND status IN ('WAITING', 'CALLED')
  `);
  const result = stmt.run(reason, reason, id);
  if (result.changes === 0) {
    throw new Error(`Customer #${id} not found in active queue to remove`);
  }
  const getStmt = db.prepare('SELECT * FROM queue_entries WHERE id = ?');
  return getStmt.get(id);
}

/**
 * Get active queue data for Staff Console & Reception
 * Includes full details (phone, notes, timestamps) for authorized staff.
 */
function getActiveQueue() {
  const calledStmt = db.prepare(`
    SELECT *,
      CAST(ROUND((julianday('now', 'localtime') - julianday(called_at)) * 1440) AS INTEGER) AS called_duration_min,
      CAST(ROUND((julianday(called_at) - julianday(created_at)) * 1440) AS INTEGER) AS wait_duration_min
    FROM queue_entries
    WHERE status = 'CALLED'
    ORDER BY called_at DESC, id DESC
  `);
  const called = calledStmt.all();

  const waitingStmt = db.prepare(`
    SELECT *,
      CAST(ROUND((julianday('now', 'localtime') - julianday(created_at)) * 1440) AS INTEGER) AS wait_duration_min
    FROM queue_entries
    WHERE status = 'WAITING'
    ORDER BY id ASC
  `);
  const waiting = waitingStmt.all().map((cust, idx) => ({
    ...cust,
    position: idx + 1
  }));

  // Today's summary stats
  const statsStmt = db.prepare(`
    SELECT
      COUNT(CASE WHEN status = 'WAITING' THEN 1 END) AS waiting_count,
      COUNT(CASE WHEN status = 'CALLED' THEN 1 END) AS called_count,
      COUNT(CASE WHEN status = 'SERVED' AND date(served_at) = date('now', 'localtime') THEN 1 END) AS served_today,
      COUNT(CASE WHEN status = 'REMOVED' AND date(removed_at) = date('now', 'localtime') THEN 1 END) AS removed_today,
      COUNT(CASE WHEN date(created_at) = date('now', 'localtime') THEN 1 END) AS total_today,
      CAST(ROUND(AVG(
        CASE WHEN status = 'SERVED' AND date(served_at) = date('now', 'localtime') AND called_at IS NOT NULL
        THEN (julianday(called_at) - julianday(created_at)) * 1440
        END
      )) AS INTEGER) AS avg_wait_min
    FROM queue_entries
  `);
  const stats = statsStmt.get();

  return { called, waiting, stats };
}

/**
 * Mask customer name for public TV display (e.g. "Rajesh Kumar" -> "Rajesh K.", or "Aman" -> "Aman")
 */
function maskNameForDisplay(customer) {
  const { first, last } = customerNames(typeof customer === 'string' ? { name: customer } : customer);
  return last ? first + ' ' + Array.from(last)[0].toUpperCase() + '.' : first;
}

/**
 * Format timestamp into 12-hour AM/PM string (e.g. "2:45 PM")
 */
function formatTime12h(timestampStr) {
  if (!timestampStr) return '';
  const parts = timestampStr.split(' ');
  if (parts.length < 2) return timestampStr;
  const [hStr, mStr] = parts[1].split(':');
  let h = parseInt(hStr, 10);
  const m = mStr;
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12;
  h = h ? h : 12;
  return `${h}:${m} ${ampm}`;
}

/**
 * Get sanitized TV Display queue
 * STRICT PRIVACY: NEVER returns phone numbers, internal notes, or private DB IDs.
 */
function getDisplayQueue() {
  const stmt = db.prepare(`
    SELECT id, name, first_name, last_name, service, stylist_name, status, called_at, created_at,
      CAST(ROUND((julianday('now', 'localtime') - julianday(created_at)) * 1440) AS INTEGER) AS wait_duration_min
    FROM queue_entries
    WHERE status IN ('CALLED', 'WAITING')
    ORDER BY 
      CASE WHEN status = 'CALLED' THEN 0 ELSE 1 END,
      id ASC
  `);
  const rawList = stmt.all();

  const lobby = rawList.map((cust, idx) => ({
    position: idx + 1,
    first_name: customerNames(cust).first,
    display_name: maskNameForDisplay(cust),
    service: cust.service,
    status: cust.status,
    stylist: cust.stylist_name || 'Stylist',
    called_time: cust.called_at ? formatTime12h(cust.called_at) : null,
    wait_time_minutes: Math.max(0, cust.wait_duration_min || 0)
  }));

  const called = lobby.filter(c => c.status === 'CALLED');
  const waiting = lobby.filter(c => c.status === 'WAITING');

  return {
    salon_name: 'Punjabi Family Salon',
    location: 'Frisco, Texas',
    updated_at: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    total_lobby: lobby.length,
    total_waiting: waiting.length,
    lobby,
    called,
    waiting
  };
}

/**
 * Get historical data for Excel export
 */
function getHistoricalEntries(dateStr = null) {
  let query = `
    SELECT
      id,
      name,
      first_name,
      last_name,
      phone,
      service,
      notes,
      status,
      stylist_name,
      created_at,
      called_at,
      served_at,
      removed_at,
      CAST(ROUND(
        CASE
          WHEN called_at IS NOT NULL THEN (julianday(called_at) - julianday(created_at)) * 1440
          WHEN served_at IS NOT NULL THEN (julianday(served_at) - julianday(created_at)) * 1440
          WHEN removed_at IS NOT NULL THEN (julianday(removed_at) - julianday(created_at)) * 1440
          ELSE (julianday('now', 'localtime') - julianday(created_at)) * 1440
        END
      ) AS INTEGER) AS wait_duration_minutes,
      CAST(ROUND(
        CASE
          WHEN called_at IS NOT NULL AND served_at IS NOT NULL THEN (julianday(served_at) - julianday(called_at)) * 1440
          ELSE NULL
        END
      ) AS INTEGER) AS service_duration_minutes
    FROM queue_entries
  `;

  if (dateStr) {
    query += ` WHERE date(created_at) = date(?) ORDER BY id ASC`;
    const stmt = db.prepare(query);
    return stmt.all(dateStr);
  } else {
    query += ` ORDER BY id ASC`;
    const stmt = db.prepare(query);
    return stmt.all();
  }
}

module.exports = {
  db,
  initDb,
  addCustomer,
  callNextCustomer,
  markServed,
  removeCustomer,
  getActiveQueue,
  getDisplayQueue,
  getHistoricalEntries,
  customerNames,
  maskNameForDisplay,
  formatTime12h
};
