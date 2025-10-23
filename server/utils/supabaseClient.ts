import { createClient, SupabaseClient } from '@supabase/supabase-js';

let cachedSupabaseClient: SupabaseClient | null = null;
let cachedCredentials: { url: string; key: string } | null = null;

export function getDynamicSupabaseClient(supabaseUrl?: string, supabaseKey?: string): SupabaseClient | null {
  if (!supabaseUrl || !supabaseKey) {
    console.log('⚠️ [SUPABASE] Credenciais não fornecidas, usando PostgreSQL local');
    return null;
  }

  if (
    cachedSupabaseClient &&
    cachedCredentials &&
    cachedCredentials.url === supabaseUrl &&
    cachedCredentials.key === supabaseKey
  ) {
    console.log('✅ [SUPABASE] Usando cliente cache');
    return cachedSupabaseClient;
  }

  try {
    console.log('🔄 [SUPABASE] Criando novo cliente...');
    cachedSupabaseClient = createClient(supabaseUrl, supabaseKey);
    cachedCredentials = { url: supabaseUrl, key: supabaseKey };
    console.log('✅ [SUPABASE] Cliente criado com sucesso:', supabaseUrl);
    return cachedSupabaseClient;
  } catch (error) {
    console.error('❌ [SUPABASE] Erro ao criar cliente:', error);
    return null;
  }
}

export function clearSupabaseClientCache() {
  cachedSupabaseClient = null;
  cachedCredentials = null;
  console.log('🗑️ [SUPABASE] Cache do cliente limpo');
}
