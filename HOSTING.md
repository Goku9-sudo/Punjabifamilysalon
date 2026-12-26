# Hosted sign-in

Use one Node.js process with HTTPS enforced on the hosting domain. Keep the project root outside the static web root. Route all requests through server.js. The database in data/ needs persistent storage and backups before real check-ins.

1. Set SALON_ADMIN_PASSWORD in the hosting environment to a unique password from a password manager, at least 15 characters. Never put it in Git, chat or a browser URL. Missing or short passwords disable sign-in.
2. SALON_ADMIN_USER defaults to Admin. Set it only to change the username.
3. Restart the app and open /login over HTTPS. For local development use http://localhost:3000 in Chrome. Plain HTTP LAN addresses will not work with secure cookies.
4. Sign in only on trusted devices for the dashboard, console and reports. Sign out from the dashboard when finished.
5. Open /register or /display directly on dedicated devices without an admin session. Anyone with the URL can submit check-ins or see the masked live queue, including first names, last initials and services. These pages do not sign out an existing administrator.
6. Admin sessions expire after 12 hours or on process restart. Rotate the password in hosting settings and restart to revoke all sessions.

Before launch, verify a private browser cannot read /api/queue or download /api/reports/all/excel. Test sign-in, sign-out and both public pages while signed out. This version has one shared administrator account. It does not provide individual staff permissions or MFA.
