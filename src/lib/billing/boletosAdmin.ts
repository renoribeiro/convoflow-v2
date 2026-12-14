// =============================================================================
// Administração › Faturamento › Boletos (superadmin), sem React
// =============================================================================
// As linhas vêm de public.boletos_painel() (migração 20261214000001), que já
// traz "em atraso" e "bloqueado" calculados no banco, as mesmas regras de
// boleto_em_atraso e boleto_trava_acesso. Aqui só se conta e se dá nome.
// =============================================================================

import type { Database } from '@/integrations/supabase/types';
import type { StatusVariant } from '@/components/shared/StatusBadge';

export type LinhaDoPainel = Database['public']['Functions']['boletos_painel']['Returns'][number];

/** O boleto ainda pode ser pago (a data de validade dele não passou). */
function valendo(l: LinhaDoPainel, agora: Date): boolean {
  return !!l.boleto_vence_em && Date.parse(l.boleto_vence_em) > agora.getTime();
}

/** Em aberto e já sem poder pagar, ou mensalidade depois do vencimento. */
export function boletoVencido(l: LinhaDoPainel, agora: Date): boolean {
  return l.situacao === 'aberto' && (l.em_atraso || !valendo(l, agora));
}

/** A situação de uma linha, nas palavras da tela do Gerente. */
export function rotuloDoBoleto(l: LinhaDoPainel, agora: Date): { texto: string; tom: StatusVariant } {
  if (l.situacao === 'pago') return { texto: 'Pago', tom: 'success' };
  if (l.situacao === 'anulado') return { texto: 'Anulado', tom: 'neutral' };
  if (l.bloqueado) return { texto: 'Conta bloqueada', tom: 'danger' };
  if (boletoVencido(l, agora)) return { texto: 'Vencido', tom: 'warning' };
  return { texto: 'Aguardando pagamento', tom: 'info' };
}

export interface ResumoDosBoletos {
  /** Contas cuja assinatura de hoje é por boleto (ou com boleto em aberto). */
  contasNoBoleto: number;
  abertos: LinhaDoPainel[];
  vencidos: LinhaDoPainel[];
  /** Contas trancadas por boleto (uma vez cada). */
  contasBloqueadas: number;
  emAberto: LinhaDoPainel[];
  historico: LinhaDoPainel[];
}

export function resumoDosBoletos(linhas: LinhaDoPainel[], agora: Date): ResumoDosBoletos {
  const emAberto = linhas.filter((l) => l.situacao === 'aberto');
  const vencidos = emAberto.filter((l) => boletoVencido(l, agora));
  return {
    contasNoBoleto: new Set(linhas.filter((l) => l.assinatura_atual || l.situacao === 'aberto').map((l) => l.conta_id)).size,
    abertos: emAberto.filter((l) => !boletoVencido(l, agora)),
    vencidos,
    contasBloqueadas: new Set(linhas.filter((l) => l.bloqueado).map((l) => l.conta_id)).size,
    emAberto,
    historico: linhas.filter((l) => l.situacao !== 'aberto'),
  };
}
