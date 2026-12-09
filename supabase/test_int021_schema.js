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

async function checkSchema() {
  console.log("Checking interventions_lignes_sur_site...");
  const { data: lineData, error: lineErr } = await supabase.from("interventions_lignes_sur_site").select("*").limit(1);
  console.log("interventions_lignes_sur_site sample:", lineData, lineErr);

  console.log("Checking clients...");
  const { data: cliData, error: cliErr } = await supabase.from("clients").select("*").limit(1);
  console.log("clients sample:", cliData, cliErr);

  console.log("Checking points_de_vente...");
  const { data: pdvData, error: pdvErr } = await supabase.from("points_de_vente").select("*");
  console.log("points_de_vente:", pdvData, pdvErr);

  console.log("Checking interventions_types_sur_site for 'Offerte'...");
  const { data: typeData, error: typeErr } = await supabase.from("interventions_types_sur_site").select("*");
  console.log("interventions_types_sur_site:", typeData, typeErr);
}

checkSchema();
