// =============================================================================
// primeiraCobranca — o que a tela diz ANTES de assinar: total e quando cobra
// =============================================================================
// Uma Conta sem assinatura (liberada à mão, ou que nunca assinou) assina pela
// aba Assinatura. O servidor decide o teste grátis (trialDaysForCheckout em
// supabase/functions/_shared/subscription-state.ts): Conta que nunca assinou,
// oferta ligada (PUBLIC_SIGNUP_ENABLED, que no site é TRIAL_OFFER_ENABLED) e
// documento que nunca teve teste (public.teste_gratis_disponivel). A tela
// pergunta a mesma coisa e, na dúvida, não promete nada (achado C24).
// No boleto não há teste grátis.
// =============================================================================

import { INCLUDED_SLOTS, PLAN_PRICE_CENTAVOS, SLOT_PRICE_CENTAVOS, emReais } from '@/lib/billing/checkout';
import { TRIAL_DAYS, trialChargeDateLabel } from '@/lib/billing/trialOffer';

export type RespostaDoTeste = 'disponivel' | 'documento_ja_usou' | 'conta_ja_assinou' | string | null | undefined;

/** O total por mês: o plano mais as Lojas extras. */
export function totalDaAssinatura(lojasExtras: number): number {
  return PLAN_PRICE_CENTAVOS + Math.max(0, Math.floor(lojasExtras)) * SLOT_PRICE_CENTAVOS;
}

/** O servidor vai dar o teste? true, false, ou null quando não dá para saber. */
export function temTesteGratis(ofertaLigada: boolean, resposta: RespostaDoTeste): boolean | null {
  if (!ofertaLigada) return false;
  if (resposta === 'disponivel') return true;
  if (resposta === 'documento_ja_usou' || resposta === 'conta_ja_assinou') return false;
  return null;
}

/**
 * A frase da primeira cobrança. Cartão: com teste, o dia real (hoje + 7 dias,
 * Brasília); sem teste, hoje; sem saber, manda conferir na página do Stripe.
 */
export function textoDaPrimeiraCobranca(i: {
  forma: 'cartao' | 'boleto';
  ofertaLigada: boolean;
  resposta: RespostaDoTeste;
  lojasExtras?: number;
  agora?: Date;
}): string {
  const total = emReais(totalDaAssinatura(i.lojasExtras ?? 0));
  if (i.forma === 'boleto') {
    return `Um boleto de ${total} sai agora e vale 5 dias. No boleto não há teste grátis.`;
  }
  const teste = temTesteGratis(i.ofertaLigada, i.resposta);
  if (teste === true) {
    return `Você ganha ${TRIAL_DAYS} dias grátis. A primeira cobrança no cartão, de ${total}, é em ${trialChargeDateLabel(i.agora)}.`;
  }
  if (teste === false) return `A primeira cobrança no cartão, de ${total}, é hoje.`;
  return `A primeira cobrança no cartão é de ${total}. A data aparece na página de pagamento do Stripe, antes de você confirmar.`;
}

/** "Assinar com 2 Lojas extras" (o botão de quem ainda não assinou). */
export function rotuloDeAssinarComLojas(lojasExtras: number): string {
  const n = Math.max(1, Math.floor(lojasExtras));
  return `Assinar com ${n} Loja${n > 1 ? 's' : ''} extra${n > 1 ? 's' : ''}`;
}

/** As linhas da confirmação: o que entra no total. */
export function linhasDaConfirmacao(lojasExtras: number): string[] {
  const n = Math.max(1, Math.floor(lojasExtras));
  return [
    `Plano Gerente com ${INCLUDED_SLOTS} Lojas incluídas: ${emReais(PLAN_PRICE_CENTAVOS)} por mês.`,
    `${n} Loja${n > 1 ? 's' : ''} extra${n > 1 ? 's' : ''}: ${emReais(n * SLOT_PRICE_CENTAVOS)} por mês.`,
    `Total: ${emReais(totalDaAssinatura(n))} por mês.`,
  ];
}
