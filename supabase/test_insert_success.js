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
  // Insert a dummy row
  const { data, error } = await supabase
    .from("interventions_sur_site")
    .insert([{ prix: 1.5 }])
    .select("*");

  if (error) {
    console.error("Insert error:", error);
  } else if (data && data.length > 0) {
    console.log("Columns of interventions_sur_site:", Object.keys(data[0]));
    // Clean up
    const { error: delError } = await supabase
      .from("interventions_sur_site")
      .delete()
      .eq("id", data[0].id);
    if (delError) console.error("Clean up error:", delError);
  } else {
    console.log("No data returned");
  }
}

test();
