# Punjabi Family Salon — Client Laptop Handover & Setup Guide
**Location:** Frisco, Texas  
**System:** Local-First Walk-In Queue & Staff Operations System

---

## 1. System Overview

This application runs **locally** inside the salon. It does not require cloud hosting, database servers, or monthly subscriptions.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        Salon Local Wi-Fi                               │
│                                                                        │
│   Front Desk Laptop/Tablet          Waiting Lounge Smart TV            │
│   http://<server-ip>:3000/console   http://<server-ip>:3000/display    │
│                 │                                  │                   │
│                 └─────────────────┬────────────────┘                   │
│                                   ▼                                    │
│                    Salon Server (Client Laptop)                        │
│                         Node.js + SQLite                               │
└────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Setting Up on the Client's Laptop (3-Minute Setup)

### Step 1: Copy the Project Folder
Copy the entire `punjabi-family-salon` folder onto the client's laptop (e.g., inside `C:\PunjabiFamilySalon` or `Documents\PunjabiFamilySalon`).

### Step 2: Run the 1-Click Setup Wizard
Inside the folder, double-click:
👉 **`SETUP-CLIENT-LAPTOP.bat`**

What this wizard does automatically:
1. Verifies that **Node.js** (LTS) is installed. (If not, it opens the official download page so the client can click install).
2. Installs the production packages (`npm install`).
3. **Creates a "Punjabi Family Salon" shortcut directly on their Windows Desktop!**

---

## 3. Daily Salon Operations Routine

### Morning Opening (30 Seconds)
1. Turn on the client laptop.
2. Double-click the **Punjabi Family Salon** icon on the Windows Desktop.
3. The server starts and automatically opens the Salon Portal (`http://localhost:3000`).

### On the Waiting Lounge TV
1. Open the TV's web browser (or connected mini-PC / HDMI stick).
2. Go to: `http://<salon-server-ip>:3000/display`
3. Click the golden **`⛶ FULLSCREEN`** button in the top right.

### On Reception / Stylist Tablets
1. Connect the tablet to the salon's Wi-Fi network.
2. Open Safari / Chrome to `http://<salon-server-ip>:3000/console`.
3. Add the page to the tablet's Home Screen for a native 1-tap app experience.

### Evening Closing
1. On the Operations Console, click **`📊 Export Today's Excel`** to download the day's record of customer visits, wait times, and service durations.
2. Close or minimize the black server window. All queue history is permanently saved in `data/salon.db`.

---

## 4. How the Code Works (Architecture Tour)

| File | Role |
|---|---|
| `server.js` | Express web server that hosts all pages, API routes, and prints local Wi-Fi IP addresses on startup. |
| `database.js` | Embedded SQLite engine (`node:sqlite`). Implements WAL mode, atomic `BEGIN IMMEDIATE` transactions for Call Next, name masking for TV privacy, and data queries. |
| `routes/api.js` | REST API endpoints (`/checkin`, `/call-next`, `/serve/:id`, `/remove/:id`, `/display`, `/queue`) and Server-Sent Events (`/events`) for real-time cross-device sync. |
| `routes/reports.js` | Generates formatted Excel spreadsheets (`.xlsx`) using ExcelJS with salon brand colors and KPI summaries. |
| `public/display.html` | Luxury waiting-room TV display with the illuminated neon showcase, gold calligraphy, and unified Lobby list. |
| `public/css/display.css` | Electric lightning glow keyframes (`@keyframes lightningPulse`), sound wave animations, and luxury fonts. |
| `public/js/display.js` | Handles real-time SSE updates, live digital clock & date, Fullscreen API toggle, and audio chime. |
| `public/console.html` | Staff console with reception form, multi-select service chips, stylist station selector, and split Call buttons. |
| `public/js/console.js` | Form validation, phone number auto-formatter, specific customer selection, and audio chime. |
| `START-SALON.bat` | 1-click startup script that checks Node.js, launches the browser, and starts the server. |
| `SETUP-CLIENT-LAPTOP.bat` | 1-click installer for the client laptop that sets up dependencies and creates a desktop shortcut. |
