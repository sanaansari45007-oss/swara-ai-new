import { createClient } from '@supabase/supabase-js';

export const SUPABASE_PROJECT_ID = 'khcakrseoepltybdyqyb';

function formatSupabaseUrl(rawUrl?: string): string {
  const defaultUrl = 'https://khcakrseoepltybdyqyb.supabase.co';
  if (!rawUrl || typeof rawUrl !== 'string') return defaultUrl;
  let trimmed = rawUrl.trim();
  if (!trimmed || trimmed === 'undefined' || trimmed === 'null') return defaultUrl;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.includes('.')) return `https://${trimmed}`;
  return `https://${trimmed}.supabase.co`;
}

const metaEnv = (import.meta as any).env || {};
export const SUPABASE_URL = formatSupabaseUrl(metaEnv.VITE_SUPABASE_URL || metaEnv.SUPABASE_URL);
export const SUPABASE_ANON_KEY = metaEnv.VITE_SUPABASE_ANON_KEY || metaEnv.SUPABASE_ANON_KEY || 'sb_publishable_c1fiuDVx1cSQpt9uGirW5A_qQqQMBJ6';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

