const testDbUrl = "https://akgvdbrbrhbfnfzsmowu.supabase.co";
const testDbAnonKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImFrZ3ZkYnJicmhiZm5menNtb3d1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzIxMTU1ODMsImV4cCI6MjA4NzY5MTU4M30.a7CVhNdltuW5nCwpYxZiC_O8Dxz0KVInYbm7UFnbcmw";

async function main() {
  for (const email of ["contact@informatyt.fr", "julen.giacomoni@gmail.com", "testeur@gmail.com"]) {
    const res = await fetch(`${testDbUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { "apikey": testDbAnonKey, "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: "test" })
    });
    const data = await res.json();
    console.log(`Auth for ${email}:`, data);
  }
}

main();
