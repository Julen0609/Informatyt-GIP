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

async function checkInter() {
  const { data, error } = await supabase
    .from("interventions_sur_site")
    .select("id, numero_facture, total_ca_ht, is_paye, date_du_bon, created_at, ca_prestations_ht, interventions_lignes_sur_site(*)")
    .ilike("numero_facture", "%test%");

  console.log("Inter F-test:", JSON.stringify(data, null, 2));
}

checkInter();
