import { createClient } from '@supabase/supabase-js'

const supabaseUrl =
  process.env.NEXT_PUBLIC_TRACKER_SUPABASE_URL ||
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  'https://gvpmktishewwwfffzvsf.supabase.co'

const supabaseAnonKey =
  process.env.NEXT_PUBLIC_TRACKER_SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imd2cG1rdGlzaGV3d3dmZmZ6dnNmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA0ODI5MDYsImV4cCI6MjA5NjA1ODkwNn0.VoOlHj4dCHTAiTGkWjL_VzP4fqyFUJWOFKJM1hrIpX4'

export const trackerSupabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storageKey: 'project-tracker-widget-auth-token',
  },
})
