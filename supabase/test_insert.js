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

async function test() {
  const columns = [
    "tech_id",
    "technicien_id",
    "beneficiaire_id",
    "vendeur_id",
    "cree_par",
    "beneficiaire",
    "vendeur"
  ];

  for (const col of columns) {
    const payload = { prix: 0 };
    payload[col] = "3fd432b6-ac8a-44ba-aa92-3e81a49b93b3"; // Tytos Leglise ID

    const { error } = await supabase.from("interventions_sur_site").insert([payload]);
    if (error) {
      console.log(`Column '${col}' error details:`, error.message, error.code);
    } else {
      console.log(`Column '${col}' Success!`);
    }
  }
}

test();
