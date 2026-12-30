/**
 * Onde o supabase-js guarda a sessão no navegador (localStorage). Mora fora de
 * src/integrations/supabase/client.ts para que testes que trocam o client por
 * um falso ainda leiam o nome verdadeiro.
 */
export const CHAVE_DA_SESSAO = 'convoflow-auth';
