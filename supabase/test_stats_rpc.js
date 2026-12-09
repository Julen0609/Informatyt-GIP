const { createClient } = require("@supabase/supabase-js");
const fs = require("fs");

const env = fs.readFileSync(".env.local", "utf8");
const lines = env.split("\n");
let supabaseUrl = "";
let supabaseAnonKey = "";

for (const line of lines) {
  if (line.startsWith("NEXT_PUBLIC_SUPABASE_URL=")) {
    supabaseUrl = line.split("=")[1].trim();
  }
  if (line.startsWith("NEXT_PUBLIC_SUPABASE_ANON_KEY=")) {
    supabaseAnonKey = line.split("=")[1].trim();
  }
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function testStats() {
  const { data: inters, error: iErr } = await supabase
    .from("interventions_sur_site")
    .select("id, numero_facture, total_ca_ht, is_paye, is_trsh, date_du_bon, client_id, interventions_lignes_sur_site(id, nom_prestation, prix_ht, quantite, remise)")
    .order("created_at", { ascending: false })
    .limit(5);

  console.log("Recent interventions:", JSON.stringify(inters, null, 2));

  const { data: rpcData, error: rpcErr } = await supabase.rpc("get_unified_analytics_stats", {
    p_from: "2026-08-01",
    p_to: "2026-08-31",
    p_granularity: "day",
    p_dimension: "beneficiaire"
  });

  if (rpcErr) {
    console.error("RPC Error:", rpcErr);
  } else {
    console.log("RPC KPIs:", rpcData?.kpis);
    const nonZeroBuckets = (rpcData?.buckets || []).filter(b => b.caTotal !== 0 || b.charges !== 0);
    console.log("Non zero buckets count:", nonZeroBuckets.length);
    console.log("Non zero buckets:", JSON.stringify(nonZeroBuckets, null, 2));
  }
}

testStats();
