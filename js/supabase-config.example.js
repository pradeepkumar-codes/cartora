/**
 * CARTORA — SUPABASE CONFIGURATION TEMPLATE
 * Copy this file to `js/supabase-config.js` and populate your credentials from the Supabase Dashboard:
 * Settings -> API -> Project URL & Project API Keys (anon / public).
 *
 * CRITICAL SECURITY INSTRUCTION:
 * - Only supply your public ANON key (`eyJ...`).
 * - NEVER commit or expose your service_role secret key in browser code!
 *   Row Level Security (RLS) protects your data when using the anon key.
 */

window.CARTORA_SUPABASE_CONFIG = {
  // Your Supabase Project URL (e.g. https://xyzcompany.supabase.co)
  url: 'https://YOUR_PROJECT_ID.supabase.co',

  // Your Supabase Anonymous Public Key (Project Settings -> API -> anon public)
  anonKey: 'YOUR_SUPABASE_ANON_PUBLIC_KEY',

  // Client session options
  options: {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
      storage: window.localStorage
    }
  }
};
