const { createClient } = require("@supabase/supabase-js");
const fs = require("fs");

const env = fs.readFileSync(".env.local", "utf8");
const lines = env.split("\n");
let supabaseUrl = "";
let supabaseAnonKey = "";
let serviceKey = "";

for (const line of lines) {
  if (line.startsWith("NEXT_PUBLIC_SUPABASE_URL=")) {
    supabaseUrl = line.split("=")[1].trim();
  }
  if (line.startsWith("NEXT_PUBLIC_SUPABASE_ANON_KEY=")) {
    supabaseAnonKey = line.split("=")[1].trim();
  }
  if (line.startsWith("SUPABASE_SERVICE_ROLE_KEY=")) {
    serviceKey = line.split("=")[1].trim();
  }
}

const supabase = createClient(supabaseUrl, serviceKey || supabaseAnonKey);

async function check() {
  const { data, error } = await supabase.from("interventions_sur_site").select("is_trsh").limit(1);
  if (error) {
    console.log("Column is_trsh check error:", error.message, error.code);
  } else {
    console.log("Column is_trsh exists in Supabase database!", data);
  }
}

check();
