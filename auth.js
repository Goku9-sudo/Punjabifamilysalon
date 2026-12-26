const path = require('node:path');
const { randomBytes, createHash, timingSafeEqual } = require('node:crypto');

const publicReads = new Set([
  '/register', '/display', '/register.html', '/display.html', '/kiosk', '/checkin',
  '/api/display', '/api/events', '/css/display.css', '/css/luxury-theme.css',
  '/js/display.js', '/assets/display/brand-panel.png'
]);
const lifetime = 12 * 60 * 60 * 1000;
const digest = value => createHash('sha256').update(value).digest();

function installAuth(app) {
  const sessions = new Map();
  const username = process.env.SALON_ADMIN_USER || 'Admin';
  const password = process.env.SALON_ADMIN_PASSWORD || '';
  const configured = password.trim().length >= 15;
  const expected = digest(password);
  if (!configured) console.warn('Sign-in disabled. Set SALON_ADMIN_PASSWORD to a unique password of at least 15 characters.');

  function revoke(token) {
    const session = sessions.get(token);
    if (!session) return;
    clearTimeout(session);
    sessions.delete(token);
  }

  // Limit attempts across all clients, including reverse proxies.
  let failures = [];
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Frame-Options', 'DENY');
    res.set('X-Content-Type-Options', 'nosniff');
    if (!['GET', 'HEAD'].includes(req.method)) {
      const site = req.get('sec-fetch-site');
      if (site && site !== 'same-origin' && site !== 'none') return res.sendStatus(403);
      if (req.get('origin')) {
        try {
          if (new URL(req.get('origin')).host !== req.get('host')) return res.sendStatus(403);
        } catch { return res.sendStatus(403); }
      }
    }
    req.salonToken = /(?:^|;\s*)salon_session=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
    next();
  });

  app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'login.html')));

  app.post('/login', (req, res) => {
    if (!configured) return res.status(503).json({ error: 'Sign-in is not configured. Contact the salon administrator.' });
    const now = Date.now();
    failures = failures.filter(time => now - time < 60000);
    if (failures.length >= 10) return res.status(429).json({ error: 'Too many attempts. Try again in one minute.' });
    const { user, password: input } = req.body || {};
    if (!timingSafeEqual(digest(typeof input === 'string' ? input : ''), expected) ||
        user !== username) {
      failures.push(now);
      return res.status(401).json({ error: 'Check your username and password.' });
    }
    revoke(req.salonToken);
    const token = randomBytes(32).toString('hex');
    const timer = setTimeout(() => revoke(token), lifetime);
    timer.unref();
    sessions.set(token, timer);
    res.cookie('salon_session', token, {
      httpOnly: true, sameSite: 'strict', secure: true, maxAge: lifetime, path: '/'
    });
    res.json({ home: '/' });
  });

  app.post('/logout', (req, res) => {
    revoke(req.salonToken);
    res.clearCookie('salon_session', { path: '/', secure: true, httpOnly: true, sameSite: 'strict' });
    res.redirect(303, '/login');
  });

  app.use((req, res, next) => {
    const read = req.method === 'GET' || req.method === 'HEAD';
    const route = req.path.replace(/\/$/, '') || '/';
    if (read && (publicReads.has(route) || /^\/assets\/fonts\/[a-z0-9-]+\.woff2$/i.test(route))) return next();
    if (req.method === 'POST' && route === '/api/checkin') return next();
    if (sessions.has(req.salonToken)) return next();
    if (!read || route.startsWith('/api/')) {
      return res.status(401).json({ error: 'Please sign in again.' });
    }
    return res.redirect('/login');
  });
}

module.exports = installAuth;
