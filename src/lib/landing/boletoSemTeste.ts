// =============================================================================
// O boleto não tem teste grátis: a frase da página inicial
// =============================================================================
// A assinatura por boleto nasce sem teste e o acesso libera quando o primeiro
// boleto é pago (CLAUDE.md, "Boleto"; na tela de bloqueio é o TEXTO_SEM_TESTE
// de src/lib/billing/boletoNaTela.ts, que não é importado aqui porque traz o
// cliente do Supabase para a página inicial).
//
// Aparece no preço e na FAQ só com BOLETO_NA_AJUDA ligado
// (src/lib/billing/boletoAjuda.ts), o mesmo interruptor da ajuda do boleto.
// =============================================================================

export const BOLETO_SEM_TESTE =
  'No boleto não há teste grátis: o acesso libera quando o primeiro boleto é pago.';
