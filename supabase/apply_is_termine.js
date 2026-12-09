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

async function run() {
  const sql = fs.readFileSync("supabase/migration_20260827_add_is_termine_to_interventions.sql", "utf8");
  console.log("Applying is_termine migration...");
  const { data, error } = await supabase.rpc('exec_sql', { sql });
  if (error) {
    console.error("Migration error:", error);
  } else {
    console.log("Migration executed successfully:", data);
  }

  // Check columns
  const { data: testData, error: testErr } = await supabase.from("interventions_sur_site").select("id, is_termine").limit(2);
  if (testErr) {
    console.error("Test select error:", testErr);
  } else {
    console.log("Select test succeeded, rows:", testData);
  }
}

run();
