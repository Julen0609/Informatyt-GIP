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

async function seedData() {
  // 1. Check points_de_vente
  const { data: existingPdv } = await supabase.from("points_de_vente").select("*");
  if (!existingPdv || existingPdv.length === 0) {
    console.log("Seeding points_de_vente...");
    const { data: newPdv, error: pdvErr } = await supabase.from("points_de_vente").insert([
      { id: '83aca699-8944-4606-8cbf-3583ade8877f', nom: 'Magasin Principal' },
      { nom: 'Boutique Centre' },
      { nom: 'Atelier / Mobile' }
    ]).select();
    console.log("Inserted PDV:", newPdv, pdvErr);
  } else {
    console.log("Points de vente already exist:", existingPdv);
  }

  // 2. Check 'Offerte' intervention type
  const { data: existingType } = await supabase
    .from("interventions_types_sur_site")
    .select("*")
    .ilike("nom", "offerte");

  if (!existingType || existingType.length === 0) {
    console.log("Seeding 'Offerte' intervention type...");
    const { data: newType, error: typeErr } = await supabase.from("interventions_types_sur_site").insert([
      { nom: 'Offerte', prix_ht: 0.00, is_hourly: false }
    ]).select();
    console.log("Inserted Offerte type:", newType, typeErr);
  } else {
    console.log("'Offerte' type already exists:", existingType);
  }
}

seedData();
