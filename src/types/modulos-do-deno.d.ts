/**
 * Só para a checagem de tipos do site (tsc), que alcança arquivos das funções
 * do servidor pelos testes. No Deno esses imports por endereço funcionam
 * sozinhos; aqui o TypeScript não sabe baixar, então diz que o módulo é o
 * mesmo pacote do npm. Não entra no JavaScript do site nem nas funções.
 */
declare module 'https://esm.sh/@supabase/supabase-js@2' {
  export * from '@supabase/supabase-js';
}
