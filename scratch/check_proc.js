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

async function checkProc() {
  const { data, error } = await supabase.rpc("exec_sql", {
    sql: "SELECT proname, prosrc FROM pg_proc WHERE proname = 'perform_single_intervention_recalc';"
  });
  console.log("Error:", error);
  console.log("Data:", data);
}

checkProc();
