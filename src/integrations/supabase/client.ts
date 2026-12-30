import { createClient } from '@supabase/supabase-js';
import type { Database } from './types';
import { env } from '../../lib/env';
import { logger } from '../../lib/logger';
import { CHAVE_DA_SESSAO } from '../../lib/auth/chaveDaSessao';

// Create a single supabase client for interacting with your database
export const supabase = createClient<Database>(
  env.get('SUPABASE_URL'),
  env.get('SUPABASE_ANON_KEY'),
  {
    auth: {
      persistSession: true,
      storageKey: CHAVE_DA_SESSAO,
      autoRefreshToken: true,
      detectSessionInUrl: true
    }
  }
);

// Erros do site (S11 passo 2): o logger guarda error e warn, e o envio é
// por aqui, porque o logger não pode importar este arquivo (seria um ciclo).
// A função erros-do-site tira a pessoa e a Conta da sessão que vai junto.
// Fora do site publicado o logger não manda nada (src/lib/logger.ts).
logger.definirEnvio((registros) => supabase.functions.invoke('erros-do-site', { body: { registros } }));

// Log initialization in development
if (env.isDevelopment()) {
  logger.info('Supabase client initialized', {
    url: env.get('SUPABASE_URL'),
    environment: env.get('ENVIRONMENT')
  });
}