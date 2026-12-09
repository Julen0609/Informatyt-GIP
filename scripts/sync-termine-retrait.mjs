import { createClient } from "@supabase/supabase-js";
import fs from "fs";
import path from "path";

// Charger les variables d'environnement depuis .env.local
const envPath = path.resolve(process.cwd(), ".env.local");
let supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
let supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, "utf-8");
  for (const line of envContent.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const [key, ...rest] = trimmed.split("=");
    const val = rest.join("=").trim();
    if (key.trim() === "NEXT_PUBLIC_SUPABASE_URL" && !supabaseUrl) supabaseUrl = val;
    if (key.trim() === "NEXT_PUBLIC_SUPABASE_ANON_KEY" && !supabaseAnonKey) supabaseAnonKey = val;
  }
}

if (!supabaseUrl || !supabaseAnonKey) {
  console.error("❌ Variables Supabase introuvables dans .env.local");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function main() {
  console.log("🔍 Recherche des interventions avec date_retrait mais is_termine !== true...");

  // Récupérer toutes les interventions concernées
  const { data: inters, error: fetchErr } = await supabase
    .from("interventions_sur_site")
    .select("id, numero_facture, date_retrait, date_retour_estimee, is_termine")
    .not("date_retrait", "is", null);

  if (fetchErr) {
    console.error("❌ Erreur lors de la récupération :", fetchErr);
    process.exit(1);
  }

  const toUpdate = (inters || []).filter(i => !i.is_termine);

  console.log(`📊 Interventions avec date_retrait trouvées : ${inters?.length || 0}`);
  console.log(`⚠️  Interventions nécessitant une mise à jour (is_termine = false/null) : ${toUpdate.length}`);

  if (toUpdate.length === 0) {
    console.log("✅ Toutes les interventions avec date_retrait ont déjà is_termine à true ! Rien à faire.");
    return;
  }

  let updatedCount = 0;
  for (const inter of toUpdate) {
    const updatePayload = {
      is_termine: true,
      date_retour_estimee: inter.date_retour_estimee || inter.date_retrait
    };

    const { error: updErr } = await supabase
      .from("interventions_sur_site")
      .update(updatePayload)
      .eq("id", inter.id);

    if (updErr) {
      console.error(`❌ Échec pour l'intervention ${inter.id} (${inter.numero_facture || "sans numéro"}) :`, updErr.message);
    } else {
      updatedCount++;
      console.log(`✔️ [${updatedCount}/${toUpdate.length}] Intervention ${inter.id} (${inter.numero_facture || "sans N°"}) -> is_termine = true`);
    }
  }

  console.log(`\n🎉 Terminé ! ${updatedCount}/${toUpdate.length} interventions mises à jour avec succès.`);
}

main().catch(err => {
  console.error("Erreur inattendue :", err);
  process.exit(1);
});
