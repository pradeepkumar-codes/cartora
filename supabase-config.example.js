/**
 * CARTORA — SUPABASE CONFIGURATION TEMPLATE
 * 
 * To connect Cartora to your live Supabase project:
 * 1. Rename or copy this file to: js/supabase-config.js
 * 2. Fill in your Supabase Project URL and Public Anon Key below.
 * 3. Include this script in HTML files before js/supabase.js:
 *    <script src="js/supabase-config.js"></script>
 * 
 * Alternatively, enter your credentials directly in the Cartora UI via
 * the "Supabase / Demo Mode" pill in the navigation bar!
 * 
 * ⚠️ SECURITY RULE: Never place your service_role secret key here!
 * Only provide the public anon key.
 */

window.CARTORA_SUPABASE_CONFIG = {
  // Your Supabase Project URL (e.g., https://xyzcompany.supabase.co)
  SUPABASE_URL: 'https://your-project-id.supabase.co',

  // Your Supabase Public Anonymous Key (found under Project Settings -> API)
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.your-anon-public-key-here',

  // Optional: App Name and Version
  APP_NAME: 'Cartora',
  VERSION: '2.0.0-phase2'
};
