const { db, initDb } = require('./database');

function seedDemo() {
  initDb();

  // Clear existing active queue
  db.exec("DELETE FROM queue_entries WHERE status IN ('WAITING', 'CALLED')");

  // Insert Raj (Called #1)
  db.prepare(`
    INSERT INTO queue_entries (name, phone, service, status, stylist_name, created_at, called_at, updated_at)
    VALUES ('Raj', '(469) 555-0101', 'Haircut + Beard', 'CALLED', 'Stylist 1 (Gurpreet)', datetime('now', '-15 minutes', 'localtime'), datetime('now', '-2 minutes', 'localtime'), datetime('now', 'localtime'))
  `).run();

  // Insert Aman (Called #2)
  db.prepare(`
    INSERT INTO queue_entries (name, phone, service, status, stylist_name, created_at, called_at, updated_at)
    VALUES ('Aman', '(469) 555-0102', 'Haircut', 'CALLED', 'Stylist 2 (Simran)', datetime('now', '-12 minutes', 'localtime'), datetime('now', '-1 minute', 'localtime'), datetime('now', 'localtime'))
  `).run();

  // Insert Priya (Waiting #3)
  db.prepare(`
    INSERT INTO queue_entries (name, phone, service, status, created_at, updated_at)
    VALUES ('Priya', '(469) 555-0103', 'Hair Color', 'WAITING', datetime('now', '-10 minutes', 'localtime'), datetime('now', 'localtime'))
  `).run();

  // Insert Ravi (Waiting #4)
  db.prepare(`
    INSERT INTO queue_entries (name, phone, service, status, created_at, updated_at)
    VALUES ('Ravi', '(469) 555-0104', 'Beard', 'WAITING', datetime('now', '-8 minutes', 'localtime'), datetime('now', 'localtime'))
  `).run();

  // Insert Sam (Waiting #5)
  db.prepare(`
    INSERT INTO queue_entries (name, phone, service, status, created_at, updated_at)
    VALUES ('Sam', '(469) 555-0105', 'Haircut', 'WAITING', datetime('now', '-5 minutes', 'localtime'), datetime('now', 'localtime'))
  `).run();

  console.log('✅ Demo data seeded successfully with Raj, Aman, Priya, Ravi, and Sam!');
}

seedDemo();
