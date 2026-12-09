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

async function runMigration() {
  console.log("Checking interventions_sur_site before migration...");
  const { data: beforeInters } = await supabase
    .from("interventions_sur_site")
    .select("id, materiel_id");

  if (beforeInters) {
    const withMat = beforeInters.filter(i => !!i.materiel_id);
    console.log(`Total interventions: ${beforeInters.length}, with materiel_id: ${withMat.length}`);
  }

  const sql = fs.readFileSync("supabase/migration_20260827_multi_devices_per_intervention.sql", "utf8");
  console.log("Applying migration via exec_sql...");
  const { data, error } = await supabase.rpc('exec_sql', { sql });
  if (error) {
    console.error("Migration error:", error);
    return;
  }
  console.log("Migration executed successfully:", data);

  const { data: links, error: linkErr } = await supabase
    .from("interventions_materiels")
    .select("id, intervention_id, materiel_id");
  if (linkErr) {
    console.error("Query interventions_materiels error:", linkErr);
  } else {
    console.log(`Found ${links?.length || 0} links in interventions_materiels.`);
  }
}

runMigration();
