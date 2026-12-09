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

async function setAugust23() {
  const { data } = await supabase
    .from("interventions_sur_site")
    .update({
      date_du_bon: "2026-08-23T12:00:00+02:00",
      total_ca_ht: -5000,
      ca_prestations_ht: -5000,
      is_paye: true
    })
    .ilike("numero_facture", "%test%")
    .select();

  console.log("Updated F-test to August 23:", data);

  const { data: rpcData, error } = await supabase.rpc("get_unified_analytics_stats", {
    p_from: "2026-08-01",
    p_to: "2026-08-31",
    p_granularity: "day",
    p_dimension: "beneficiaire"
  });

  if (error) console.error("RPC Error:", error);
  else {
    const b23 = (rpcData?.buckets || []).find(b => b.date === "2026-08-23");
    console.log("August 23 bucket:", JSON.stringify(b23, null, 2));
  }
}

setAugust23();
