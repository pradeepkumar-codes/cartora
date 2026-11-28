# Cartora — Supabase Setup & Deployment Guide
**Phase 2: Authentication & Database Foundation**

This comprehensive guide walks you through setting up a Supabase project from scratch, executing Cartora's 16-table database migrations, configuring Row Level Security (RLS), and connecting your live credentials to Cartora.

---

## 1. Quick Prerequisites
- A free account on [Supabase.com](https://supabase.com).
- Modern web browser (Chrome, Edge, Firefox, Safari).
- Cartora codebase running on your local server (e.g., `http://localhost:8080`).

---

## 2. Step 1: Create a Supabase Project

1. Log into your [Supabase Dashboard](https://app.supabase.com).
2. Click **New project** and select your preferred organization.
3. Enter your project details:
   - **Name**: `Cartora-Production` (or your preferred name)
   - **Database Password**: Choose a strong password and save it securely.
   - **Region**: Select a region close to your target users (e.g., `Central India (Mumbai)` or `East US`).
   - **Pricing Plan**: Free tier is 100% sufficient for Cartora.
4. Click **Create new project** and wait 1-2 minutes for provisioning.

---

## 3. Step 2: Run Database Migrations in SQL Editor

Cartora includes 5 version-controlled SQL migration files located in `supabase/migrations/`:

| Order | Migration File | Description |
| :--- | :--- | :--- |
| **1** | `20261127000001_initial_schema.sql` | DDL for all 16 tables, constraints, UUID primary keys, and updated_at triggers |
| **2** | `20261127000002_security_roles_functions.sql` | Security definer functions, user profile auto-creation trigger, room bootstrap trigger, ownership transfer |
| **3** | `20261127000003_row_level_security.sql` | Enables RLS across all 16 tables and installs comprehensive security policies |
| **4** | `20261127000004_seed_data.sql` | Seed data comments and test fixtures |
| **5** | `20261127000005_phase3_rooms_invitations_membership.sql` | Phase 3 room creation procedures, membership approval workflow, invitation management & security definer procedures |

### How to Execute:
1. In the Supabase left navigation bar, click on **SQL Editor**.
2. Click **New query**.
3. Open `supabase/migrations/20261127000001_initial_schema.sql` in Cartora, copy the complete contents, paste into the query window, and click **Run** (or `Ctrl+Enter`).
4. Repeat this sequentially for `20261127000002_security_roles_functions.sql`, `20261127000003_row_level_security.sql`, `20261127000004_seed_data.sql`, and `20261127000005_phase3_rooms_invitations_membership.sql`.
5. Verify in the **Table Editor** that all 16 tables appear with a small lock icon indicating RLS is active.

---

## 4. Step 3: Configure Authentication Providers

Cartora supports Email/Password authentication, Password Reset Links, and Anonymous Guest access.

### 4.1. Email & Password Provider
1. In Supabase, navigate to **Authentication** > **Providers** > **Email**.
2. Ensure **Enable Email provider** is toggled **ON**.
3. **Confirm email**:
   - For frictionless local development/evaluation: You may temporarily toggle **Confirm email** to **OFF** (auto-confirms new signups).
   - For production: Leave **Confirm email** **ON**. Cartora's `register.html` includes full UI handling for email verification alerts!

### 4.2. Anonymous Sign-In (Guest Access)
1. In **Authentication** > **Providers**, find **Anonymous Sign-ins**.
2. Toggle **Enable Anonymous Sign-in** to **ON**.
3. Click **Save**.

### 4.3. URL Configuration & Password Reset
1. Navigate to **Authentication** > **URL Configuration**.
2. Set **Site URL** to:
   ```
   http://localhost:8080
   ```
3. In **Redirect URLs**, add:
   ```
   http://localhost:8080/reset-password.html
   http://localhost:8080/dashboard.html
   http://localhost:8080/login.html
   ```
4. Click **Save**.

---

## 5. Step 4: Obtain Client API Keys

> [!CAUTION]
> **CRITICAL SECURITY REQUIREMENT**: Never use the `service_role` secret key in frontend code or Git! Only use the public `anon` key. The `anon` key is strictly bounded by Row Level Security policies.

1. In Supabase, navigate to **Project Settings** > **API**.
2. Locate the following two values:
   - **Project URL**: e.g., `https://xyzcompany.supabase.co`
   - **Project API Keys** -> `anon` / `public`: e.g., `eyJhbGciOiJIUzI1NiIsInR5cCI6...`

---

## 6. Step 5: Connect Cartora to Supabase

Cartora provides two ways to connect your credentials:

### Method A: In-App Connection Modal (Zero Code Changes)
1. Open Cartora in your browser at `http://localhost:8080/login.html` or `http://localhost:8080/dashboard.html`.
2. Notice the connection status pill in the top-right navbar:
   - Yellow badge: `🟡 Demo Mode`
3. Click the status pill to open the **Supabase Connection Settings** modal.
4. Paste your **Supabase Project URL** and **Public Anon Key**.
5. Click **Test Connection** to verify database connectivity.
6. Click **Save & Connect**. The badge will turn green (`🟢 Supabase Live`) and your session will reload with real database persistence!

### Method B: Static Script Configuration (`supabase-config.js`)
1. In your project root, copy `supabase-config.example.js` to `js/supabase-config.js`:
   ```bash
   cp supabase-config.example.js js/supabase-config.js
   ```
2. Edit `js/supabase-config.js`:
   ```javascript
   window.CARTORA_SUPABASE_CONFIG = {
     SUPABASE_URL: 'https://your-project-id.supabase.co',
     SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
     APP_NAME: 'Cartora'
   };
   ```
3. Ensure `js/supabase-config.js` is added to `.gitignore`.

---

## 7. Troubleshooting & Diagnostics

### Error: `Failed to load rooms from Supabase: new row violates row-level security policy`
- **Cause**: Attempting to insert into a table without passing the authenticated `auth.uid()`, or trying to modify items in another room.
- **Remedy**: Verify you are signed in via `CartoraAuth.signIn()` or `CartoraAuth.signInAnonymously()`. RLS policies require a valid JWT token.

### Error: `Supabase client is not configured`
- **Cause**: No URL or Anon Key was found in localStorage or `window.CARTORA_SUPABASE_CONFIG`.
- **Remedy**: Click the `🟡 Demo Mode` pill in the navbar and enter your Supabase URL and anon key.

### Error: `Password update failed / Token expired`
- **Cause**: Recovery token link in `reset-password.html` was clicked after the default 1-hour expiration window.
- **Remedy**: Trigger a new password reset request from `login.html` -> "Forgot Password?".
