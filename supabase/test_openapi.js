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

async function test() {
  const url = `${supabaseUrl}/rest/v1/?apikey=${supabaseAnonKey}`;
  const res = await fetch(url);
  const json = await res.json();
  const paths = Object.keys(json.paths || {}).filter(p => p.startsWith("/rpc/"));
  console.log("RPC Paths:", paths);
}

test();
