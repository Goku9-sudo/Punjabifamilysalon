# Punjabi Family Salon — Walk-In Queue Management System
**Location:** Frisco, Texas  
**Architecture:** Local-First, Zero-Cloud, High-Concurrency Web Application  
**Runtime:** Node.js 22+ with native `node:sqlite`, Express.js, ExcelJS, Vanilla HTML5/CSS3/ES6

---

## 1. Project Overview

The **Punjabi Family Salon Walk-In Queue Management System** replaces traditional paper-based waiting sheets with a modern, high-reliability local digital system. It provides salon reception with rapid customer intake, allows 7 stylists to simultaneously call next customers without race conditions, projects a high-contrast violet-and-gold status screen onto waiting-room TVs, and generates Excel reports for owners.

### Key Architectural Tenets
1. **Local-First & Offline Resilient:** Operates entirely within the salon's local Wi-Fi network without third-party cloud subscriptions, external databases, or API keys.
2. **Concurrency-Safe:** Employs SQLite `BEGIN IMMEDIATE` transactions in WAL mode, guaranteeing that even if 7 stylists press "CALL NEXT CUSTOMER" at the exact same millisecond, each stylist gets a unique customer and no customer is ever called twice.
3. **Strict Privacy Architecture:** The waiting-room display (`/display`) consumes a dedicated sanitized API endpoint (`/api/display`) that strips phone numbers, internal notes, and database IDs, masking customer names (e.g. `Gurpreet S.`).
4. **Historical Preservation (No Hard Deletes):** Customers who are served or removed are never permanently deleted from SQLite; they are updated with timestamps (`called_at`, `served_at`, `removed_at`), preserving complete operational history for Excel exports.

---

## 2. Application Routes & Screens

| Route | View | Description |
|---|---|---|
| `/` | **Main Portal** | Gateway directing staff to operations, TV display, or reporting |
| `/console` | **Operations Console** | Unified salon console: Reception intake + 7 Stylist queue controls |
| `/reception` | **Reception Route** | Reception alias to the operations console |
| `/staff` | **Staff Route** | Stylist alias to the operations console |
| `/display` | **Customer TV Screen** | Fullscreen violet-and-gold high-contrast lounge display |
| `/api/queue` | **Staff Queue API** | Full queue data including phone numbers and notes |
| `/api/display` | **Sanitized TV API** | Privacy-safe queue data (masked names, no phones, no notes) |
| `/api/events` | **Server-Sent Events** | Real-time cross-device synchronization stream |
| `/api/reports/today/excel` | **Daily Report** | Formatted `.xlsx` spreadsheet for today's operations |
| `/api/reports/all/excel` | **All-Time Report** | Formatted `.xlsx` spreadsheet for historical records |

---

## 3. Screen Specifications

### Screen 1: Reception & Customer Check-In
- **Fast Input Controls:** Customer Name, Phone Number with auto-formatting `(469) 555-0199`, Requested Service, and Optional Notes.
- **Quick Service Selector Chips:** 9 popular salon services:
  - ✂️ Men's Haircut
  - 🧔 Beard Trim & Shape
  - 👑 Royal Hot Towel Shave
  - 💇‍♀️ Women's Haircut & Styling
  - 💨 Signature Blowout
  - 🎨 Hair Color / Highlights
  - 🧒 Kids Haircut
  - 💆 Facial & Head Massage
  - 💍 Bridal & Groom Package
- **Duplicate Prevention:** Form submission debounce and button disable while processing.
- **Instant Position Feedback:** Toast notification immediately alerts reception to the newly assigned queue position (e.g. `Added Jaswinder Singh to waitlist (Position #3)`).

### Screen 2: Staff Operations Console
- **7 Stylist Identity Selector:** Stylists (Stylist 1 Gurpreet through Stylist 7 Raj) select their station before calling next.
- **Prominent CALL NEXT Button:** Atomic one-click action to seat the oldest waiting guest.
- **NOW CALLED List:**
  - Displays all currently seated / called customers.
  - Shows called timestamp, wait duration, and calling stylist.
  - **Mark Served** action completes service and updates history.
  - **Remove** action allows cancelling / no-show with confirmation modal.
  - *Critical Rule:* Called customers remain visible until explicitly served or removed.
- **WAITING IN LINE List:**
  - Strict FIFO order with position badges (`#1`, `#2`, `#3`...).
  - Live wait duration timers.
  - Full details for staff assistance.

### Screen 3: Customer Waiting-Room TV Screen
- **Aesthetic:** High-contrast violet and gold theme (`#070412`, `#F59E0B`, `#8B5CF6`) with glowing borders and clean typography readable from 25+ feet away.
- **Live Digital Clock:** Formatted with seconds for waiting room orientation.
- **NOW CALLING Section:** Large hero cards displaying called guests, requested service, assigned stylist station, and pulsing status border.
- **WAITING IN LINE Section:** Queue position, masked customer name (`Manpreet K.`), and estimated wait duration.
- **Audio Chime:** Dual-tone synthesized chime on Call Next events (Web Audio API, no external MP3 files required).
- **Zero Privacy Leak:** No phone numbers, no internal notes, no database IDs.

### Screen 4: Owner Reporting (ExcelJS)
- Generates professional `.xlsx` workbooks.
- Styled header with brand colors and salon details.
- KPI Summary Cards: Total Walk-Ins, Completed (Served), Cancelled/Removed, Average Wait Time.
- Color-coded status column (Green for Served, Amber for Called, Blue for Waiting, Red for Removed).
- Check-in, called, served, and removed timestamps, wait time in minutes, and service turnaround times.

---

## 4. Concurrency & Queue Rules

1. **Initial State:** Every registered customer enters with `status = 'WAITING'`.
2. **Atomic Call Next:** The `callNextCustomer()` function uses `BEGIN IMMEDIATE` to lock SQLite write access, selects the oldest `WAITING` record (`ORDER BY id ASC LIMIT 1`), and updates it to `CALLED`.
3. **Race Condition Prevention:** Verified by automated tests simulating 7 simultaneous calls at the same millisecond; each stylist receives an independent customer.
4. **Display Rule:** Called customers remain in `CALLED` status and visible on both the operations console and the waiting-room TV until marked `SERVED` or `REMOVED`.
5. **No Permanent Deletions:** Serving or removing sets `status = 'SERVED'` or `'REMOVED'` and timestamps; records remain in `data/salon.db` for owner reporting.

---

## 5. Quick Start Instructions

### Prerequisites
- Node.js 22.5.0 or newer (uses built-in `node:sqlite`).

### Installation
```bash
# Navigate to project directory
cd "C:\Users\Owner\.gemini\antigravity\scratch\punjabi-family-salon"

# Install production dependencies (Express & ExcelJS)
npm install
```

### Running the Application
```bash
# Start the local salon server
npm start
```
The server will boot and display the local Wi-Fi IP addresses:
```
====================================================
  PUNJABI FAMILY SALON — WALK-IN QUEUE SYSTEM       
  Location: Frisco, Texas                           
====================================================
  Local Machine Access:    http://localhost:3000
  Wi-Fi / Network Access:  http://192.168.1.xxx:3000
----------------------------------------------------
  Reception & Staff:       http://localhost:3000/console
  Customer TV Display:     http://localhost:3000/display
  Excel Report (Today):    http://localhost:3000/api/reports/today/excel
====================================================
```

### Accessing From Salon Devices
- **Front Desk Reception Tablet/PC:** Open `http://<salon-server-ip>:3000/console` (or `/reception`)
- **Stylist Stations (Mobile / Tablet):** Open `http://<salon-server-ip>:3000/console` (or `/staff`)
- **Lounge TV Screen:** Open Chrome / Edge in fullscreen (`F11`) to `http://<salon-server-ip>:3000/display`
- **Owner Laptop:** Download Excel reports at `http://<salon-server-ip>:3000/api/reports/today/excel`

---

## 6. Automated Verification Test Suite

A comprehensive 5-part test suite is included:
```bash
npm test
# Or: node test/run-all-tests.js
```

### What the Tests Verify:
1. `test/concurrency.test.js`: Simulates 7 stylists simultaneously calling next customer; verifies 100% uniqueness with zero duplicate customer assignments.
2. `test/persistence.test.js`: Verifies data survival across database reconnections and confirms historical preservation of served/removed customers.
3. `test/privacy.test.js`: Confirms zero leakage of phone numbers, private notes, or database IDs on the TV display endpoint, and tests name masking.
4. `test/excel.test.js`: Generates an Excel `.xlsx` workbook using ExcelJS, verifying worksheet creation, KPI headers, data rows, and binary stream validity.
5. `test/e2e.test.js`: Boots the HTTP Express server on an ephemeral port and tests end-to-end HTTP routes, JSON payloads, SSE endpoints, and Excel stream delivery.

---

## 7. Future V2 Roadmap: Smart Stylist Assignment

The foundation is built to seamlessly upgrade to V2:
- **Stylist Availability States:** `Available`, `Busy`, `Break`, `Off Shift`.
- **Stylist Preferences & Skills:** Customer indicates requested stylist or specific service capability (e.g. skin fade specialist, bridal expert).
- **Auto-Matching Engine:** Automatically matches the oldest waiting compatible customer with the next available stylist station.
- **Staff PIN Authentication:** Secure per-stylist PIN login.
- **Customer Self-Service Kiosk:** Dedicated walk-in iPad check-in stand at the salon entrance.
#   P u n j a b i f a m i l y s a l o n  
 