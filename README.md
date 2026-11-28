# Cartora — Shop Together. Shop Smarter.

> **Concept:** One Room. One Cart. Multiple Members.  
> **Milestone:** Phase 3: Room Creation, Joining & Invitation System  
> **Status:** Production Ready  

---

## 1. Project Overview

**Cartora** is a collaborative shopping management platform designed to streamline shared grocery runs, roommate pantry supplies, office equipment purchases, and group event provisioning. 

Unlike traditional e-commerce marketplaces where individual consumers shop alone, Cartora introduces **Room-Based Collaborative Cart Management**, providing real-time financial transparency, administrative approval workflows, automatic free delivery optimization, and multi-member expense allocation.

### Core Value Propositions
- **Unified Collaborative Carts:** Multiple users collaborate within a shared shopping room in real-time.
- **Admin Approval Safeguards:** Prevent unauthorized or duplicate purchases with **Open Mode** vs. **Approval Mode**. Unapproved items are kept strictly separate from the approved cart total and budget progress bar.
- **7 Standard & Custom Categories:** Grocery Shopping, Hostel Shopping, Family Shopping, Office Supplies, Party Shopping, Travel Shopping, and custom user-defined categories.
- **Live Financial Guardrails:** Visual budget gauges, per-member spending limits, 80% threshold warnings, and free delivery trackers ensure groups never overspend.
- **Dynamic Invitations & Built-in SVG QR Generator:** Instant room joining via cryptographic invite links, room codes, native Web Share API, and zero-dependency SVG QR codes.
- **Granular Member Roles & Gatekeeper Approvals:** Distinct `owner`, `co-admin`, and `member` roles with administrative approvals for new member requests.
- **Default INR (₹) Currency with Multi-Currency Customization:** Native support for Indian Rupee (`₹`) along with USD (`$`), EUR (`€`), and GBP (`£`).
- **Dual-Mode Data Architecture:** Seamlessly operates in **Live Supabase Mode** (backed by PostgreSQL with Row Level Security) or **Local Demo Mode** (client-side LocalStorage with cross-tab sync).

---

## 2. Technology Stack

Cartora strictly adheres to modern, lightweight frontend standards without heavy frameworks (React, Angular, Next.js, or Vue):

| Component | Technology | Description |
|---|---|---|
| **Structure** | HTML5 | Semantic markup, accessible ARIA attributes, structured metadata |
| **Styling** | CSS3 & Custom Design System | CSS custom properties, responsive typography, dark/light theme tokens |
| **Grid & Utilities** | Bootstrap 5.3.3 | Responsive grid system, modal scaffolding, offcanvas navigation |
| **Scripting** | Vanilla JavaScript (ES6+) | Modular controllers, DOM manipulation, custom event dispatching |
| **Iconography** | Lucide Icons | Clean, modern SVG icon set with dynamic re-rendering |
| **QR Code Engine** | Cartora Native SVG QR | Pure mathematical SVG QR matrix rendering without third-party network fetches |
| **Backend / DB** | Supabase (PostgreSQL 15+) | Authentication, 16 relational tables, triggers, and Row Level Security (RLS) |
| **Client SDK** | `@supabase/supabase-js` v2 | Official Supabase JavaScript SDK supporting modern publishable (`sb_pub_`) and legacy anon keys |
| **Demo Storage** | LocalStorage API | Local demonstration state for sandbox evaluation and offline testing |
| **Cross-Tab Sync** | JavaScript Storage Events | Real-time synchronization across open browser tabs in demo mode |

---

## 3. Project Directory Structure

```text
Cartora/
├── index.html                           # Marketing landing page with hero, features, FAQ, and previews
├── login.html                           # Authentication interface (Supabase auth, demo quick-fill, guest access)
├── register.html                        # Registration interface with password strength meter & verification
├── reset-password.html                  # Secure password recovery interface for cryptographic reset tokens
├── join.html                            # Dedicated room joining page with minimal public preview & password check
├── dashboard.html                       # Main dashboard: stats, room cards, activity, tabs, and creation wizard
├── room.html                            # Shopping workspace: 8-tab workspace, roster management & admin suite
├── .env.example                         # Example environment variables reference
├── supabase-config.example.js           # External Supabase configuration template
├── supabase/
│   └── migrations/
│       ├── 20261127000001_initial_schema.sql         # 16-table PostgreSQL DDL migration
│       ├── 20261127000002_security_roles_functions.sql # Security definer functions & triggers
│       ├── 20261127000003_row_level_security.sql     # Row Level Security (RLS) policies
│       ├── 20261127000004_seed_data.sql              # Seed data comments & test fixtures
│       └── 20261127000005_phase3_rooms_invitations_membership.sql # Phase 3 room procedures & membership extensions
├── css/
│   ├── variables.css                    # Design tokens, color palette, dark/light theme definitions
│   ├── global.css                       # Typography, resets, scrollbars, accessibility, reduced-motion
│   ├── components.css                   # Reusable buttons, cards, badges, modals, switches, toasts
│   ├── dashboard.css                    # Dashboard grid layout, topbar, stats widgets, activity feed
│   ├── room.css                         # Shopping workspace, budget gauge, cart items, chat, admin controls
│   └── responsive.css                   # Breakpoints: 360px, 390px, 768px, 1024px, 1440px, 1920px
├── js/
│   ├── app.js                           # Global application bootstrap, icons, theme events, routing
│   ├── theme.js                         # Light/dark theme engine with LocalStorage & OS preference sync
│   ├── utils.js                         # INR currency & date formatters, copy-to-clipboard, debounce
│   ├── qrcode.js                        # Zero-dependency SVG QR code generator (SimpleQRCode)
│   ├── supabase.js                      # Supabase client manager, status indicator, diagnostic modal
│   ├── auth.js                          # Auth service: signup, login, guest auth, reset, route guards
│   ├── profile.js                       # User profile management: name, currency, theme, notifications
│   ├── repository.js                    # Modular repository abstraction (Supabase vs LocalStorage)
│   ├── storage.js                       # LocalStorage engine with demo seed data & storage sync
│   ├── validation.js                    # Client-side form validation for rooms, items, and auth
│   ├── room-service.js                  # Room categories, creation validation, preview, and lifecycle
│   ├── invitation-service.js            # Cryptographic invite tokens, dynamic origin share URLs, share modal
│   ├── membership-service.js            # Roster management, join approvals, roles, and owner transfers
│   ├── dashboard.js                     # Dashboard state, metrics, room filters, create/join wizards
│   └── room.js                          # Room workspace controller, approvals, chat, admin suite
├── assets/
│   └── logo/
│       ├── cartora-icon.svg             # Stylized cart and collaborative node icon mark
│       └── cartora-logo.svg             # Full brand mark with typography and color accents
├── docs/
│   ├── SUPABASE_SETUP.md                # Comprehensive Supabase project setup guide
│   ├── DATABASE_SCHEMA.md               # 16-table schema specification with Mermaid ER diagram
│   ├── PHASE_01_IMPLEMENTATION_REPORT.md# Phase 1 frontend engineering report
│   ├── PHASE_02_IMPLEMENTATION_REPORT.md# Phase 2 architecture & security implementation report
│   ├── PHASE_03_IMPLEMENTATION_REPORT.md# Phase 3 room creation, joining & invitation report
│   └── screenshots/                     # Multi-device screenshot captures
├── tests/
│   └── test_phase3_logic.js             # Automated 31-test verification suite
├── test_and_screenshot.py               # Automated route verification and multi-viewport headless capture
└── README.md                            # Project documentation
```

---

## 4. Key Capabilities (Phase 3 Deliverables)

### 🚪 Functional Room Creation Wizard
- **7 Standardized & Custom Categories:** Grocery Shopping, Hostel Shopping, Family Shopping, Office Supplies, Party Shopping, Travel Shopping, and Custom Shopping (with dynamic text input).
- **Collision-Resistant Room Codes:** Automatic unique code generation formatted as `CART-XXXX`.
- **Operating Modes:** Open Mode (direct cart addition) vs. Approval Mode (admin review queue). Unapproved items do not count toward approved totals.
- **Budget Ceilings & Per-Member Limits:** Room budget cap, per-member spending limits, and free delivery threshold.
- **Shopping Deadline Validation:** Enforces future shopping deadlines with instant client-side validation.
- **Optional Room Password:** Hashed and verified securely; prevents unauthorized entry.
- **Master & Granular Admin Notifications:** 8 notification triggers configured per administrator.

### 🔗 Dynamic Invitations & Native SVG QR Sharing
- **Dynamic Origin URLs:** Automatically generates join URLs based on `window.location.origin` (e.g. `http://localhost:8080/join.html?invite=...`).
- **Zero-Dependency SVG QR Codes:** Generates high-contrast, scalable SVG QR codes in memory without external third-party API dependencies.
- **Web Share API Integration:** Direct one-click sharing to native mobile sharing sheets (WhatsApp, Messages, AirDrop).
- **Token Expiration & Usage Limits:** Configurable invite token lifespans and usage ceilings.

### 🛡️ Minimal Public Room Preview & Secure Joining
- **Dedicated Join Page (`join.html`):** Renders public room preview card (name, category, mode, capacity gauge, deadline, privacy banner).
- **No Password Leaks:** Exposes zero password hashes or private cart items to non-members.
- **Gatekeeper Join Approvals:** Rooms with approval requirement stage incoming members as `pending` until approved by the owner or co-admin.
- **Database RLS Boundary:** Non-approved members are strictly barred by Row Level Security from accessing internal cart items or expenses.

### 👥 Room Membership & Role Management
- **Hierarchical Roles:** `Owner`, `Co-Admin`, and `Member`.
- **Role Escalation:** Owners can promote members to co-admin or demote co-admins to members.
- **Member Removal:** Admins can remove members with automatic capacity recalculation.
- **Owner Leave Constraint:** An owner cannot abandon an active room with other members without first transferring ownership.
- **Room Lifecycle:** Switch between Active, Locked, and Archived states, or permanently delete the room.

### 📊 Dashboard Integration & Role-Aware Filtering
- **Role Badges on Room Cards:** Displays Owner (crown), Co-Admin (shield), or Member (user) badge.
- **Filter Tabs:** All Rooms, My Rooms (created/owned), Joined Rooms, Pending Requests, and Archived.
- **Visual Budget Progress:** Real-time spent vs. budget bar with warning states (90% red, 75% amber).

---

## 5. Quick Start & Setup

### 5.1. Running Locally
Start a lightweight web server in the project root:

```bash
# Option A: Python 3 (Recommended)
python -m http.server 8080

# Option B: Node.js (npx serve)
npx serve -l 8080 .
```

Open your browser at: **`http://localhost:8080`**

### 5.2. Connecting to Live Supabase
Cartora can connect to your Supabase project in seconds:
1. Follow the step-by-step instructions in [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md) to run the 3 SQL migrations in `supabase/migrations/`.
2. Open Cartora at `http://localhost:8080`.
3. Click the `🟡 Demo Mode` pill in the navigation bar.
4. Enter your **Supabase Project URL** and **Public Anon Key**.
5. Click **Test Connection**, then **Save & Connect**.
6. The pill turns `🟢 Supabase Live` and Cartora runs against your cloud database!

---

## 6. Testing & Viewport Verification Matrix

All interfaces have been verified across responsive viewport widths:

| Viewport Width | Device Class | Verification Status |
|---|---|---|
| **360px** | Compact Mobile | ✅ Verified — No horizontal scroll, adaptive forms |
| **390px** | Standard Mobile (iPhone) | ✅ Verified — Touch targets ≥ 44px, full offcanvas navigation |
| **768px** | Tablet (iPad) | ✅ Verified — 2-column room grid, collapsible sidebar |
| **1024px** | Laptop | ✅ Verified — Sticky headers, desktop navigation bar |
| **1440px** | Desktop | ✅ Verified — 3-column room grid, side-by-side workspace |
| **1920px** | Ultra-Wide | ✅ Verified — Centered 1800px max-width layout |

---

## 7. Documentation Links

- [docs/SUPABASE_SETUP.md](docs/SUPABASE_SETUP.md) — Comprehensive Supabase setup & SQL execution guide
- [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) — Complete 16-table schema specification & ER diagram
- [docs/PHASE_02_IMPLEMENTATION_REPORT.md](docs/PHASE_02_IMPLEMENTATION_REPORT.md) — Phase 2 engineering implementation report
- [docs/PHASE_01_IMPLEMENTATION_REPORT.md](docs/PHASE_01_IMPLEMENTATION_REPORT.md) — Phase 1 UI/UX foundational report

---

## 8. License

Developed for the Cartora Collaborative Commerce project. All rights reserved.
