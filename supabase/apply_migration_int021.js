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
  const sql = fs.readFileSync("supabase/migration_20260806_int021_updates.sql", "utf8");
  console.log("Applying migration...");
  const { data, error } = await supabase.rpc('exec_sql', { sql });
  if (error) {
    console.error("Migration error (RPC):", error);
  } else {
    console.log("Migration executed successfully:", data);
  }
}

runMigration();
