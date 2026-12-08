// VibeHub: cliente Supabase partilhado pelas páginas secundárias.
// Usa apenas a chave pública (publishable/anon), nunca uma service_role.
const VIBE_SUPABASE_URL = "https://rmwsxujutqirqmkkbuny.supabase.co";
const VIBE_SUPABASE_KEY = "sb_publishable_dNU9bQC0E3jSwj6cyr9cEg_Bys2ZY8t";
window.vibeSupabase = window.supabase?.createClient(VIBE_SUPABASE_URL,VIBE_SUPABASE_KEY) || null;
window.vibeSession = async function(){
 if(!window.vibeSupabase) return null;
 const {data,error}=await window.vibeSupabase.auth.getSession();
 if(error) console.warn("Sessão VibeHub:",error.message);
 return data?.session || null;
};