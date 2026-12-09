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

async function fixRow() {
  const { data: inters } = await supabase
    .from("interventions_sur_site")
    .select("id")
    .ilike("numero_facture", "%test%");

  for (const i of (inters || [])) {
    const { error } = await supabase
      .from("interventions_sur_site")
      .update({
        total_ca_ht: -5000,
        ca_prestations_ht: -5000,
        is_paye: true // Set to PAYÉ so it enters the analytics stats
      })
      .eq("id", i.id);

    console.log("Updated row", i.id, "error:", error);
  }

  // Now test stats RPC
  const { data: rpcData, error: rpcErr } = await supabase.rpc("get_unified_analytics_stats", {
    p_from: "2026-08-01",
    p_to: "2026-08-31",
    p_granularity: "day",
    p_dimension: "beneficiaire"
  });

  if (rpcErr) {
    console.error("RPC Error:", rpcErr);
  } else {
    const august23 = (rpcData?.buckets || []).find(b => b.date === "2026-08-23");
    console.log("August 23 bucket in RPC:", JSON.stringify(august23, null, 2));
  }
}

fixRow();
