const { createClient } = require(" @supabase/supabase-js\);
const fs = require(\fs\);

const env = fs.readFileSync(\.env.local\, \utf8\);
const lines = env.split(\\n\);
let supabaseUrl = \\;
let supabaseAnonKey = \\;

for (const line of lines) {
 if (line.startsWith(\NEXT_PUBLIC_SUPABASE_URL=\)) {
 supabaseUrl = line.split(\=\)[1].trim();
 }
 if (line.startsWith(\NEXT_PUBLIC_SUPABASE_ANON_KEY=\)) {
 supabaseAnonKey = line.split(\=\)[1].trim();
 }
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function run() {
 console.log(\1. Checking initial state...\);
 const { data: beforeInters, error: countErr } = await supabase
 .from(\interventions_sur_site\)
 .select(\id materiel_id\);

 if (countErr) {
 console.log(\interventions_sur_site query note:\, countErr.message);
 } else {
 const withMat = (beforeInters || []).filter(i => !!i.materiel_id);
 console.log(Total interventions: , with materiel_id: );
 }

 const sql = fs.readFileSync(\supabase/migration_20260827_multi_devices_per_intervention.sql\, \utf8\);
 console.log(\2. Applying migration via exec_sql...\);
 const { data, error } = await supabase.rpc(\exec_sql\, { sql });
 if (error) {
 console.error(\Migration error:\, error);
 return;
 }
 console.log(\Migration result:\, data);

 console.log(\3. Verifying interventions_materiels table...\);
 const { data: newLinks, error: linkErr } = await supabase
 .from(\interventions_materiels\)
 .select(\id intervention_id materiel_id\);

 if (linkErr) {
 console.error(\Error querying interventions_materiels:\, linkErr);
 } else {
 console.log(Success! Found records in interventions_materiels.);
 }
}

run();
