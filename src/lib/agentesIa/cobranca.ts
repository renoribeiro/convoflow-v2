/** A cobrança dos Agentes de IA, em frases: Admin › Ajustes de IA e Configurações › Assinatura. */
import type { MotivoDoComplemento } from '@/hooks/useAgentesIaAdmin';
import { dataCurta } from '@/lib/billing/subscriptionActions';

interface Conta {
  complemento: MotivoDoComplemento;
  ate: string | null;
  assinatura: 'active' | 'trialing' | 'past_due' | null;
  /** A Revenda que paga por esta Conta. */
  revenda?: string | null;
}

/** O interruptor do complemento de uma Conta: como aparece e o que o trava. */
export function situacaoDoComplemento(conta: Conta, preco: number | null): { ligado: boolean; travado: boolean; texto: string } {
  const ligado = conta.complemento === 'pago' || conta.complemento === 'manual';
  if (conta.assinatura === 'trialing') return { ligado, travado: true, texto: 'No teste grátis o complemento não liga.' };
  if (conta.assinatura === 'past_due') {
    return { ligado, travado: true, texto: 'Pagamento pendente: o complemento só muda depois que o cartão for atualizado.' };
  }
  if (conta.complemento === 'ate_fim_do_ciclo') {
    const data = dataCurta(conta.ate);
    return { ligado, travado: conta.assinatura !== null && preco === null, texto: `Desligado. Funciona até ${data ?? 'o fim do mês já pago'}.` };
  }
  if (conta.complemento === 'pago') return { ligado, travado: false, texto: conta.revenda ? `Cobrado na assinatura da Revenda ${conta.revenda}.` : 'Cobrado na assinatura da Conta.' };
  if (conta.complemento === 'manual') return { ligado, travado: false, texto: 'Liberado sem cobrança: a Conta não paga assinatura.' };
  if (conta.assinatura && preco === null) {
    return { ligado, travado: true, texto: 'Salve o preço do complemento, no quadro "A IA", para poder ligar nesta Conta.' };
  }
  return { ligado, travado: false, texto: '' };
}

const COBRANCA: Record<string, string> = {
  absorvido: 'Não é cobrado',
  mes_aberto: 'Quando o mês acabar',
  a_lancar: 'Vai para a próxima fatura',
  lancada: 'Na próxima fatura',
  paga: 'Pago',
  nao_cobrada: 'Não cobrado',
};

/** A coluna "Na fatura" do relatório do gasto. */
export function textoDaCobranca(estado: string | null | undefined, motivo?: string | null): string {
  if (estado === 'nao_cobrada' && motivo === 'sem_assinatura') return 'Não cobrado: Conta sem assinatura';
  if (estado === 'nao_cobrada' && motivo === 'menos_de_um_centavo') return 'Não cobrado: menos de um centavo';
  return COBRANCA[estado ?? ''] ?? '';
}
