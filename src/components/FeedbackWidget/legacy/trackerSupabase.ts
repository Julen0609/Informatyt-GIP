import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_TRACKER_SUPABASE_URL || ''
const supabaseAnonKey = process.env.NEXT_PUBLIC_TRACKER_SUPABASE_ANON_KEY || ''

export const trackerSupabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storageKey: 'project-tracker-widget-auth-token',
  },
})
