export async function onRequestGet() {
  return new Response(JSON.stringify({ publicKey: 'BPfIYEG7OolvOYFK0Ul0DNtSMeTaiHzNRDLLyk8VhjSWrclpA27Emz_ojuK7I1bn1_vzjelEQEqSJoidrsZyIOA' }),
    { headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'public, max-age=3600' } });
}
