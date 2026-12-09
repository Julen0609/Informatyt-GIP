import { createClient as createSupabaseClient, SupabaseClient } from "@supabase/supabase-js";
import { Database } from "../../types/database.types";

// 1. Récupération universelle des variables par défaut (.env native pour Next.js ET Vite)
const defaultUrl =
  (typeof process !== "undefined" && (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL)) ||
  (typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_SUPABASE_URL) ||
  "";

const defaultKey =
  (typeof process !== "undefined" && (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY)) ||
  (typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_SUPABASE_ANON_KEY) ||
  "";

let cachedClient: SupabaseClient<Database> | null = null;
let cachedUrl: string | null = null;

export function getAppSupabaseClient(): SupabaseClient<Database> {
  let targetUrl = defaultUrl;
  let targetKey = defaultKey;

  // 2. Détection synchrone du court-circuitage dans le localStorage
  if (typeof window !== "undefined") {
    const bypassRaw = localStorage.getItem("tracker_db_bypass");
    if (bypassRaw) {
      try {
        const bypass = JSON.parse(bypassRaw);
        if (bypass.isBypassed && bypass.supabaseUrl && bypass.supabaseAnonKey) {
          targetUrl = bypass.supabaseUrl;
          targetKey = bypass.supabaseAnonKey;
        }
      } catch (e) {
        console.error("Erreur lecture tracker_db_bypass:", e);
      }
    }
  }

  // 3. Cache mémoire : si déjà connecté sur la bonne base, retour immédiat en 0 ms
  if (cachedClient && cachedUrl === targetUrl) {
    return cachedClient;
  }

  // 4. Initialisation ou changement de base de données
  cachedUrl = targetUrl;
  cachedClient = createSupabaseClient<Database>(targetUrl, targetKey);
  return cachedClient;
}

// 5. Export singleton dynamique universel
export const supabase = new Proxy({} as SupabaseClient<Database>, {
  get(_target, prop) {
    const client = getAppSupabaseClient();
    const value = (client as any)[prop];
    return typeof value === "function" ? value.bind(client) : value;
  },
});

export function createClient(): SupabaseClient<any> {
  return getAppSupabaseClient() as any;
}

// 6. Invalidation du cache en direct lors d'une bascule de base sans rechargement
if (typeof window !== "undefined") {
  window.addEventListener("tracker-db-bypass", () => {
    cachedClient = null;
    cachedUrl = null;
  });
}
