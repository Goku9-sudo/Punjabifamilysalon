const express = require('express');
const path = require('path');
const os = require('os');
const apiRouter = require('./routes/api');
const { initDb } = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;

// Ensure database tables exist
initDb();

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
require('./auth')(app);
app.use(express.static(path.join(__dirname, 'public')));

// Mount API routes
app.use('/api', apiRouter);

// HTML Screen Routes
// 1. Main Salon Portal
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'portal.html'));
});

// 2. Customer Self Check-In Kiosk
app.get('/register', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'register.html'));
});

app.get('/checkin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'register.html'));
});

app.get('/kiosk', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'register.html'));
});

// 3. Unified Operations Console
app.get('/console', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'console.html'));
});

// 3. Reception-compatible route (aliases to console with reception focus)
app.get('/reception', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'console.html'));
});

// 4. Staff-compatible route (aliases to console with stylist operations focus)
app.get('/staff', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'console.html'));
});

// 5. Customer Waiting-Room TV Screen
app.get('/display', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'display.html'));
});

// Helper to get local network IP addresses
function getLocalNetworkAddresses() {
  const interfaces = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        addresses.push(iface.address);
      }
    }
  }
  return addresses;
}

if (require.main === module) {
  const server = app.listen(PORT, '0.0.0.0', () => {
    const localIps = getLocalNetworkAddresses();
    console.log('====================================================');
    console.log('  PUNJABI FAMILY SALON — WALK-IN QUEUE SYSTEM       ');
    console.log('  Location: Frisco, Texas                           ');
    console.log('====================================================');
    console.log(`  Local Machine Access:    http://localhost:${PORT}`);
    localIps.forEach(ip => {
      console.log(`  Wi-Fi / Network Access:  http://${ip}:${PORT}`);
    });
    console.log('----------------------------------------------------');
    console.log(`  Customer Check-In Kiosk: http://localhost:${PORT}/register`);
    console.log(`  Reception & Staff:       http://localhost:${PORT}/console`);
    console.log(`  Customer TV Display:     http://localhost:${PORT}/display`);
    console.log(`  Excel Report (Today):    http://localhost:${PORT}/api/reports/today/excel`);
    console.log('====================================================');
  });

  // Graceful shutdown
  const shutdown = () => {
    console.log('\nClosing Punjabi Family Salon server gracefully...');
    server.close(() => {
      console.log('Server closed.');
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

module.exports = app;
