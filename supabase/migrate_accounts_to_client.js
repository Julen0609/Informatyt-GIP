const { createClient } = require("@supabase/supabase-js");
const fs = require("fs");

const env = fs.readFileSync(".env.local", "utf8");
let supabaseUrl = "", supabaseAnonKey = "";
for (const line of env.split("\n")) {
  if (line.startsWith("NEXT_PUBLIC_SUPABASE_URL=")) supabaseUrl = line.split("=")[1].trim();
  if (line.startsWith("NEXT_PUBLIC_SUPABASE_ANON_KEY=")) supabaseAnonKey = line.split("=")[1].trim();
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

function determineAccountTypeAndBox(email, navName) {
  const cleanEmail = (email || "").trim().toLowerCase();
  const cleanNav = (navName || "").trim().toLowerCase();

  // 1. Google
  if (cleanEmail.includes("@gmail.com") || cleanEmail.includes("@googlemail.com") || (cleanNav.includes("google") && !cleanEmail.includes("icloud"))) {
    return { type: "Google", nom_boite: null };
  }

  // 2. Apple
  if (cleanEmail.includes("@icloud.com") || cleanEmail.includes("@me.com") || cleanEmail.includes("@mac.com") || cleanNav.includes("apple") || cleanNav.includes("safari")) {
    return { type: "Apple", nom_boite: null };
  }

  // 3. Mail / Custom
  let boxName = "Mail";
  if (cleanEmail.includes("@")) {
    const domain = cleanEmail.split("@")[1];
    const base = domain.split(".")[0];
    if (base) {
      boxName = base.charAt(0).toUpperCase() + base.slice(1);
    }
  } else if (navName && navName !== "Google Chrome" && navName !== "Autre") {
    boxName = navName;
  }

  return { type: "Mail", nom_boite: boxName };
}

async function runMigration() {
  const isLive = process.argv.includes("--live");
  console.log(`=== MIGRATION VERS COMPTES_CLIENT (Mode: ${isLive ? "LIVE EXECUTION" : "DRY-RUN"}) ===\n`);

  const { data: mails, error: errMails } = await supabase.from("mails_materiel").select("*, materiels(id, client_id)");
  const { data: navs, error: errNavs } = await supabase.from("navigateurs_materiel").select("*, materiels(id, client_id)");

  if (errMails || errNavs) {
    console.error("Erreur lecture tables sources:", errMails || errNavs);
    return;
  }

  console.log(`Données brutes trouvées : ${mails?.length || 0} mails_materiel, ${navs?.length || 0} navigateurs_materiel`);

  const accountsToInsert = [];

  // Traitement mails_materiel
  for (const m of (mails || [])) {
    const clientId = m.materiels?.client_id;
    const email = (m.login || "").trim();
    const password = m.password ? m.password.trim() : "";

    if (!clientId || (!email && !password)) continue;

    const { type, nom_boite } = determineAccountTypeAndBox(email, null);
    accountsToInsert.push({
      client_id: clientId,
      type,
      nom_boite,
      email,
      password
    });
  }

  // Traitement navigateurs_materiel
  for (const n of (navs || [])) {
    const clientId = n.materiels?.client_id;
    const email = (n.login || "").trim();
    const password = n.pass ? n.pass.trim() : "";

    if (!clientId || (!email && !password)) continue;

    const { type, nom_boite } = determineAccountTypeAndBox(email, n.navigateur);
    accountsToInsert.push({
      client_id: clientId,
      type,
      nom_boite,
      email,
      password
    });
  }

  // Déduplication par client_id + type + email
  const deduplicated = new Map();
  for (const acc of accountsToInsert) {
    const key = `${acc.client_id}__${acc.type}__${acc.email.toLowerCase()}`;
    if (!deduplicated.has(key)) {
      deduplicated.set(key, { ...acc });
    } else {
      const existing = deduplicated.get(key);
      if (!existing.password && acc.password) {
        existing.password = acc.password;
      }
      if (!existing.nom_boite && acc.nom_boite) {
        existing.nom_boite = acc.nom_boite;
      }
    }
  }

  const finalAccounts = Array.from(deduplicated.values());
  console.log(`\nComptes finaux dédupliqués à insérer : ${finalAccounts.length}`);

  const byType = { Google: 0, Apple: 0, Mail: 0 };
  finalAccounts.forEach(a => {
    byType[a.type] = (byType[a.type] || 0) + 1;
    console.log(`[${a.type.padEnd(6)}] Client: ${a.client_id.slice(0, 8)}... | Boite: ${(a.nom_boite || "-").padEnd(14)} | Email: ${a.email}`);
  });
  console.log("\nRépartition :", byType);

  if (!isLive) {
    console.log("\n[INFO] Pour exécuter l'insertion en base, relancez avec : node supabase/migrate_accounts_to_client.js --live");
    return;
  }

  // Check if table exists
  const { error: checkErr } = await supabase.from("comptes_client").select("id").limit(1);
  if (checkErr) {
    console.error("\n[ERREUR] La table public.comptes_client n'est pas encore accessible. Veuillez d'abord exécuter le script SQL dans Supabase SQL Editor:", checkErr.message);
    return;
  }

  console.log("\nInsertion des comptes dans public.comptes_client...");
  const { data: inserted, error: insErr } = await supabase
    .from("comptes_client")
    .insert(finalAccounts)
    .select("id");

  if (insErr) {
    console.error("Erreur lors de l'insertion :", insErr);
  } else {
    console.log(`Succès ! ${inserted.length} comptes insérés avec succès dans public.comptes_client.`);
  }
}

runMigration();
