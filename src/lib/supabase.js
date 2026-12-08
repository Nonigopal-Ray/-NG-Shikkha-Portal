import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error(
    'Missing Supabase env vars. Copy .env.example to .env.local and set ' +
      'VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (on Vercel: Project Settings -> Environment Variables).'
  );
}

/**
 * Single shared Supabase client.
 * The anon key is safe in the browser: all data access is protected by the
 * RLS policies from migration 001.
 */
export const supabase = createClient(url, anonKey, {
  auth: {
    persistSession: true,      // keep login across reloads (needed for offline use)
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
