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

async function checkAugust24() {
  const { data: rpcData, error } = await supabase.rpc("get_unified_analytics_stats", {
    p_from: "2026-08-01",
    p_to: "2026-08-31",
    p_granularity: "day",
    p_dimension: "beneficiaire"
  });

  if (error) console.error("RPC Error:", error);
  else {
    const b24 = (rpcData?.buckets || []).find(b => b.date === "2026-08-24");
    console.log("August 24 bucket:", JSON.stringify(b24, null, 2));
    const allNonZero = (rpcData?.buckets || []).filter(b => b.caTotal !== 0);
    console.log("All non zero buckets:", JSON.stringify(allNonZero.map(b => ({ date: b.date, caTotal: b.caTotal, count: b.interventionsCount })), null, 2));
  }
}

checkAugust24();
