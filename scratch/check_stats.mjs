import pg from "pg";
const { Client } = pg;

const connectionString = "postgresql://postgres.akgvdbrbrhbfnfzsmowu:%5B-654)123XimisT%40K-124%5D%2B@aws-1-eu-central-1.pooler.supabase.com:5432/postgres";

async function main() {
  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } });
  await client.connect();

  const stats = await client.query(`
    SELECT query, calls, total_exec_time 
    FROM pg_stat_statements 
    WHERE query ILIKE '%auth%' 
    ORDER BY calls DESC 
    LIMIT 10;
  `);
  console.log("pg_stat_statements queries:", stats.rows);

  await client.end();
}

main().catch(err => console.error("Error:", err));
