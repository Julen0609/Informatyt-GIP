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

async function inspectAll() {
  const { data: inters } = await supabase
    .from("interventions_sur_site")
    .select("id, numero_facture, total_ca_ht, is_paye, date_du_bon, created_at, interventions_lignes_sur_site(*)")
    .order("created_at", { ascending: false })
    .limit(10);

  console.log("Recent 10 interventions in DB:");
  for (const i of (inters || [])) {
    console.log(`- Facture: ${i.numero_facture} | total_ca_ht: ${i.total_ca_ht} | is_paye: ${i.is_paye} | date: ${i.date_du_bon}`);
    console.log("  Lines:", i.interventions_lignes_sur_site);
  }
}

inspectAll();
