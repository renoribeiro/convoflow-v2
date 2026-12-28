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

// Os prazos do boleto (Termos 4.6, terceira versão; conta_acesso no banco):
// cada boleto vale 5 dias e o bloqueio é à 0h do 4º dia depois do vencimento da
// mensalidade. Aparecem no preço com ou sem o teste grátis (item 11 do ramo
// feat/assinatura-boleto). Sem o teste, a página não pode dizer "teste" nem
// "grátis" (landingTrialCopy.test.tsx): por isso há duas frases de abertura.
export const BOLETO_PRAZOS =
  'Cada boleto vale 5 dias. Sem pagamento, o acesso é bloqueado à 0h do 4º dia depois do vencimento.';
export const BOLETO_SEM_OFERTA = `No boleto, o acesso libera quando o primeiro boleto é pago. ${BOLETO_PRAZOS}`;

// "Cancele quando quiser" sem ressalva era falso com mensalidade em atraso: aí
// o botão some e o pedido é por email (FAQ, Termos 4.7).
export const CANCELAMENTO_NA_VENDA =
  'Sem multa nem fidelidade. Com a mensalidade em dia, você cancela pela tela; em atraso, pelo email.';
