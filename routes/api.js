const express = require('express');
const {
  addCustomer,
  callNextCustomer,
  markServed,
  removeCustomer,
  getActiveQueue,
  getDisplayQueue,
  maskNameForDisplay
} = require('../database');
const reportsRouter = require('./reports');

const router = express.Router();
const sseClients = new Set();

function extractFirstName(fullName) {
  if (!fullName || typeof fullName !== 'string') return '';
  return fullName.trim().split(/\s+/)[0] || '';
}

function broadcastEvent(type, payload = {}) {
  const message = `data: ${JSON.stringify({
    type,
    timestamp: Date.now(),
    ...payload
  })}\n\n`;

  for (const client of sseClients) {
    try {
      client.write(message);
    } catch (_) {
      sseClients.delete(client);
    }
  }
}

router.get('/health', (req, res) => {
  res.json({ ok: true, salon: 'Punjabi Family Salon', location: 'Frisco, Texas' });
});

router.get('/events', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  sseClients.add(res);
  res.write(`data: ${JSON.stringify({ type: 'connected', timestamp: Date.now() })}\n\n`);

  const keepAlive = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch (_) {
      clearInterval(keepAlive);
      sseClients.delete(res);
    }
  }, 25000);
  if (typeof keepAlive.unref === 'function') {
    keepAlive.unref();
  }

  req.on('close', () => {
    clearInterval(keepAlive);
    sseClients.delete(res);
  });
});

router.get('/queue', (req, res) => {
  try {
    const data = getActiveQueue();
    res.json(data);
  } catch (err) {
    console.error('GET /api/queue error:', err);
    res.status(500).json({ error: 'Failed to load staff queue' });
  }
});

router.get('/display', (req, res) => {
  try {
    const data = getDisplayQueue();
    res.json(data);
  } catch (err) {
    console.error('GET /api/display error:', err);
    res.status(500).json({ error: 'Failed to load display queue' });
  }
});

router.post('/checkin', (req, res) => {
  try {
    const { name, phone, service, notes } = req.body || {};
    const customer = addCustomer({ name, phone, service, notes });
    broadcastEvent('customer_checked_in', {
      display_name: maskNameForDisplay(customer.name),
      position: customer.position
    });
    res.status(201).json({
      success: true,
      customer,
      position: customer.position
    });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Invalid check-in request' });
  }
});

router.post('/call-next', (req, res) => {
  try {
    const body = req.body || {};
    const stylistName = (body.stylist_name || body.stylistName || body.stylist || 'Stylist').trim();
    const rawCustomerId = body.customer_id ?? body.customerId ?? null;
    const customerId = rawCustomerId !== null && rawCustomerId !== '' ? Number(rawCustomerId) : null;

    if (customerId !== null && (!Number.isInteger(customerId) || customerId <= 0)) {
      return res.status(400).json({ error: 'Invalid customer ID' });
    }

    const called = callNextCustomer(stylistName || 'Stylist', customerId);
    if (!called) {
      return res.json({
        success: true,
        called: null,
        message: customerId ? 'Selected customer is no longer waiting' : 'No waiting customers in queue'
      });
    }

    // Broadcast strictly sanitized display data (no phone/notes/ID)
    broadcastEvent('customer_called', {
      called: {
        first_name: extractFirstName(called.name),
        display_name: maskNameForDisplay(called.name),
        service: called.service,
        stylist: called.stylist_name || stylistName
      }
    });

    res.json({ success: true, called });
  } catch (err) {
    console.error('POST /api/call-next error:', err);
    res.status(500).json({ error: err.message || 'Failed to call next customer' });
  }
});

router.post('/serve/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid customer ID' });
    }
    const customer = markServed(id);
    broadcastEvent('customer_served');
    res.json({ success: true, customer });
  } catch (err) {
    res.status(404).json({ error: err.message || 'Customer not found' });
  }
});

router.post('/remove/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'Invalid customer ID' });
    }
    const reason = (req.body && req.body.reason ? String(req.body.reason) : '').trim();
    const customer = removeCustomer(id, reason);
    broadcastEvent('customer_removed');
    res.json({ success: true, customer });
  } catch (err) {
    res.status(404).json({ error: err.message || 'Customer not found' });
  }
});

router.use('/reports', reportsRouter);

module.exports = router;
