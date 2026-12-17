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
export type RecusaDoPainel = Database['public']['Functions']['boleto_recusas_painel']['Returns'][number];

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
  if (!l.primeira && !l.boleto_vence_em) return { texto: 'Boleto não gerado', tom: 'warning' };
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

// -------------------------------------------------- boletos recusados
// Linhas de public.boleto_recusas_painel() (migração 20261216000001).

const MOMENTO: Record<string, string> = {
  assinar: 'Ao assinar',
  renovacao: 'Mensalidade',
  gerar_novo: 'Gerar novo boleto',
};

const CAMPO: Record<string, string> = {
  documento: 'CPF ou CNPJ',
  cep: 'CEP',
  estado: 'Estado (UF)',
  cidade: 'Cidade',
  endereco: 'Rua e número',
  nome: 'Nome',
  email: 'Email',
};

export function momentoDaRecusa(r: Pick<RecusaDoPainel, 'momento'>): string {
  return MOMENTO[r.momento] ?? r.momento;
}

/** De quem é o problema, em uma palavra ou duas. */
export function rotuloDaRecusa(r: Pick<RecusaDoPainel, 'classe' | 'campo'>): { texto: string; tom: StatusVariant } {
  if (r.classe === 'pagador') return { texto: `Dado do cliente: ${CAMPO[r.campo ?? ''] ?? 'a conferir'}`, tom: 'warning' };
  if (r.classe === 'nosso') return { texto: 'Nosso ou do Stripe', tom: 'danger' };
  return { texto: 'Motivo desconhecido', tom: 'danger' };
}

/** O que fazer, em português. O texto do Stripe vai ao lado, como ele mandou. */
export function explicacaoDaRecusa(r: Pick<RecusaDoPainel, 'classe' | 'momento' | 'mensagem'>): string {
  if (/legal entity/i.test(r.mensagem ?? '')) {
    return 'O documento do pagador é o da própria empresa que recebe. O Stripe não deixa a empresa pagar um boleto dela mesma: é preciso outro CPF ou CNPJ.';
  }
  if (r.classe === 'pagador') return 'O cliente precisa corrigir esse campo nos dados para a nota fiscal e tentar de novo. A tela dele já diz isso.';
  // Na mensalidade, o evento falha de propósito e o Stripe o manda de novo: é a nova tentativa.
  const denovo = r.momento === 'renovacao' ? ' O boleto desta mensalidade é tentado de novo sozinho nos próximos 3 dias.' : '';
  if (r.classe === 'nosso') return `Não é dado do cliente. Confira a conta do Stripe.${denovo}`;
  return `Procure o número do pedido nos registros do Stripe para ver o pedido inteiro.${denovo}`;
}
