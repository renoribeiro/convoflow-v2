// =============================================================================
// Boleto nas telas (sessão 3 de 4) — o que o Gerente vê, sem React
// =============================================================================
// QUEM DECIDE SE A OPÇÃO APARECE É O SERVIDOR. A edge function cobranca-boleto
// responde { acao: 'estado' } a toda Conta, com `liberado` = interruptor
// BOLETO_LIGADO ou a Conta na lista BOLETO_CONTAS_TESTE. Sem resposta (erro,
// carregando, backend antigo), a tela segue como antes: só cartão. Não existe
// segunda chave no site para as telas; a única chave do site é a da AJUDA
// (BOLETO_NA_AJUDA, em boletoAjuda.ts), porque a página de Ajuda é igual para todos.
//
// Ligado para todos em 2026-12-17 (docs/RUNBOOK_boleto.md): o secret
// BOLETO_LIGADO=true e BOLETO_NA_AJUDA = true (boletoAjuda.ts).
//
// As regras de data são as do banco (public.boletos: em_atraso_desde e
// bloqueia_em, colunas calculadas no horário de Brasília). A tela só as lê.
// =============================================================================

import { supabase } from '@/integrations/supabase/client';
import { mensagemDaEdgeFunction } from '@/lib/edgeFunctionError';

export { BOLETO_NA_AJUDA } from '@/lib/billing/boletoAjuda';

// ------------------------------------------------------------------- textos
export const TEXTO_LIBERA = 'O acesso libera assim que o pagamento for confirmado, em até 1 dia útil.';
export const TEXTO_SEM_TESTE = `No boleto não há teste grátis. ${TEXTO_LIBERA}`;
export const TEXTO_ENVIADO_POR_EMAIL =
  'Também enviamos este boleto por email, para você e para o email da nota fiscal.';
export const TEXTO_ADICIONAIS_TRAVADOS =
  'Enquanto o boleto vencido não for pago, não dá para contratar nem mudar Lojas adicionais, atendentes extras, API e Agentes de IA: o valor novo entraria num boleto que já está atrasado. Pague o boleto e tudo volta na hora.';

// ------------------------------------------------- espelho do servidor
/** O boleto como a edge function devolve (boletoParaTela). Nada de id do Stripe. */
export interface BoletoNaTela {
  situacao: 'aberto' | 'pago' | 'anulado';
  primeira: boolean;
  valor_centavos: number;
  vence_em: string;
  em_atraso_desde: string;
  bloqueia_em: string | null;
  boleto_numero: string | null;
  boleto_url: string | null;
  boleto_pdf: string | null;
  boleto_vence_em: string | null;
  boleto_valendo: boolean;
  pode_gerar_novo: boolean;
}

/** { acao: 'estado' } (estadoParaTela em supabase/functions/_shared/boleto.ts). */
export interface EstadoDoBoleto {
  liberado: boolean;
  forma: 'boleto' | null;
  boleto: BoletoNaTela | null;
  ultimo: {
    situacao: 'aberto' | 'pago' | 'anulado';
    primeira: boolean;
    valor_centavos: number;
    vence_em: string;
    pago_em: string | null;
  } | null;
  em_atraso: boolean;
  bloqueado: boolean;
  /** Boletos de mensalidade em aberto (o servidor conta; antigo: 0). */
  renovacoes_em_aberto: number;
}

/** Estado vazio: monta o boleto recém gerado antes de o servidor responder de novo. */
export const ESTADO_SEM_BOLETO: EstadoDoBoleto = {
  liberado: true,
  forma: null,
  boleto: null,
  ultimo: null,
  em_atraso: false,
  bloqueado: false,
  renovacoes_em_aberto: 0,
};

export type ResultadoDaAssinaturaPorBoleto =
  | { situacao: 'boleto'; boleto: BoletoNaTela }
  | { situacao: 'paga_sem_boleto' };

export type ResultadoDoNovoBoleto = { situacao: 'mesmo' | 'novo' | 'pago'; boleto: BoletoNaTela };

/** Lê a resposta do servidor sem confiar no formato. */
export function lerEstado(data: unknown): EstadoDoBoleto | null {
  const d = (data ?? null) as Partial<EstadoDoBoleto> | null;
  if (!d || typeof d !== 'object' || typeof d.liberado !== 'boolean') return null;
  return {
    liberado: d.liberado,
    forma: d.forma === 'boleto' ? 'boleto' : null,
    boleto: d.boleto && typeof d.boleto === 'object' ? (d.boleto as BoletoNaTela) : null,
    ultimo: d.ultimo && typeof d.ultimo === 'object' ? d.ultimo : null,
    em_atraso: d.em_atraso === true,
    bloqueado: d.bloqueado === true,
    renovacoes_em_aberto:
      typeof d.renovacoes_em_aberto === 'number' && Number.isFinite(d.renovacoes_em_aberto) ? Math.max(0, Math.floor(d.renovacoes_em_aberto)) : 0,
  };
}

// ------------------------------------------------------------- servidor
async function pedir(corpo: Record<string, unknown>, padrao: string): Promise<Record<string, unknown>> {
  const { data, error } = await supabase.functions.invoke('cobranca-boleto', { body: corpo });
  if (error) throw new Error(await mensagemDaEdgeFunction(error, padrao));
  if (data?.error) throw new Error(typeof data.error === 'string' ? data.error : padrao);
  return (data ?? {}) as Record<string, unknown>;
}

export async function lerEstadoDoBoleto(): Promise<EstadoDoBoleto | null> {
  return lerEstado(await pedir({ acao: 'estado' }, 'Não foi possível ler o boleto da Conta.'));
}

export async function assinarPorBoleto(pedido: { extraSlots?: number; cupom?: string }): Promise<ResultadoDaAssinaturaPorBoleto> {
  const cupom = pedido.cupom?.trim();
  const r = await pedir(
    { acao: 'assinar', ...(pedido.extraSlots ? { extraSlots: pedido.extraSlots } : {}), ...(cupom ? { cupom } : {}) },
    'Não foi possível gerar o boleto. Tente de novo em alguns minutos.',
  );
  if (r.situacao === 'paga_sem_boleto') return { situacao: 'paga_sem_boleto' };
  if (!r.boleto) throw new Error('O boleto foi pedido, mas não voltou. Abra a tela de novo em alguns minutos.');
  return { situacao: 'boleto', boleto: r.boleto as BoletoNaTela };
}

export async function gerarNovoBoleto(): Promise<ResultadoDoNovoBoleto> {
  const r = await pedir({ acao: 'gerar_novo' }, 'Não foi possível gerar um novo boleto. Tente de novo em alguns minutos.');
  if (!r.boleto) throw new Error('O boleto novo não voltou. Abra a tela de novo em alguns minutos.');
  const s = r.situacao === 'novo' || r.situacao === 'pago' ? r.situacao : 'mesmo';
  return { situacao: s, boleto: r.boleto as BoletoNaTela };
}

// ---------------------------------------------------------------- datas
/** "18/12/2026", no horário de Brasília. */
export function dataDoBoleto(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
}

function diaDeBrasilia(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

/**
 * Quantos dias de uso faltam até o bloqueio, contando hoje: vence dia 10,
 * tranca à 0h do dia 14; no dia 10 faltam 4 (10, 11, 12 e 13), no dia 13 falta 1.
 */
export function diasAteOBloqueio(bloqueiaEm: string, agora: Date): number {
  const de = Date.parse(`${diaDeBrasilia(agora)}T00:00:00Z`);
  const ate = Date.parse(`${diaDeBrasilia(new Date(bloqueiaEm))}T00:00:00Z`);
  return Math.round((ate - de) / 86_400_000);
}

// -------------------------------------------------------------- situação
export type ChaveDaSituacao = 'aguardando' | 'vencido' | 'sem_boleto' | 'primeiro_vencido' | 'bloqueado' | 'pago' | 'primeiro_anulado';

export interface SituacaoDoBoleto {
  chave: ChaveDaSituacao;
  /** O selo, em palavras simples (as quatro do pedido do dono e duas do primeiro boleto). */
  titulo: string;
  descricao: string;
  tom: 'info' | 'warning' | 'danger' | 'success';
  /** "Faltam N dias" e a data do bloqueio, só para mensalidade em aberto ainda liberada. */
  bloqueio: { dias: number; data: string; frase: string } | null;
  /** Os adicionais estão travados (boleto de mensalidade vencido). */
  adicionaisTravados: boolean;
}

/**
 * O acesso bloqueado volta só com TODOS os boletos de mensalidade vencidos
 * pagos (boleto_trava_acesso olha cada um). A tela mostra um por vez.
 */
export function textoTodosOsBoletos(emAberto: number): string {
  if (emAberto > 1) {
    return `Há ${emAberto} boletos de mensalidade em aberto, e o acesso só volta quando todos forem pagos: depois de pagar este, o próximo aparece aqui. A liberação vem em até 1 dia útil depois do último pagamento.`;
  }
  return 'O acesso volta quando todos os boletos de mensalidade vencidos estiverem pagos, em até 1 dia útil depois do pagamento.';
}

/**
 * O que a tela diz sobre o boleto da Conta. Null = nada a dizer (a Conta não
 * usa boleto, ou paga com cartão).
 *
 * `temAssinatura`: a Conta tem assinatura que libera (de cartão ou de boleto).
 * Quem assinou com cartão depois de um boleto vencido não vê mais o boleto.
 */
export function situacaoDoBoleto(
  e: EstadoDoBoleto | null | undefined,
  { agora = new Date(), temAssinatura = false }: { agora?: Date; temAssinatura?: boolean } = {},
): SituacaoDoBoleto | null {
  if (!e) return null;
  const b = e.boleto;

  if (b) {
    const vence = dataDoBoleto(b.boleto_vence_em ?? b.vence_em);
    if (b.primeira) {
      return b.boleto_valendo
        ? {
          chave: 'aguardando',
          titulo: 'Boleto aguardando pagamento',
          descricao: `Pague até ${vence}. ${TEXTO_LIBERA}`,
          tom: 'info',
          bloqueio: null,
          adicionaisTravados: false,
        }
        : {
          chave: 'primeiro_vencido',
          titulo: 'Boleto vencido',
          descricao:
            'O boleto da assinatura venceu sem pagamento e nada foi cobrado. Em até 1 dia útil você pode assinar de novo, com cartão ou com outro boleto.',
          tom: 'warning',
          bloqueio: null,
          adicionaisTravados: false,
        };
    }

    if (e.bloqueado) {
      return {
        chave: 'bloqueado',
        titulo: 'Acesso bloqueado por falta de pagamento',
        descricao:
          (b.boleto_valendo
            ? 'O boleto da mensalidade passou do prazo. Pague o boleto abaixo.'
            : 'O boleto da mensalidade venceu e passou do prazo. Gere um novo boleto e pague.') +
          ' ' +
          textoTodosOsBoletos(e.renovacoes_em_aberto),
        tom: 'danger',
        bloqueio: null,
        adicionaisTravados: true,
      };
    }

    const dias = b.bloqueia_em ? diasAteOBloqueio(b.bloqueia_em, agora) : null;
    const dataBloqueio = dataDoBoleto(b.bloqueia_em);
    const bloqueio =
      dias !== null && dataBloqueio
        ? {
          dias,
          data: dataBloqueio,
          frase:
            dias <= 1
              ? `Hoje é o último dia: sem pagamento, o acesso da Conta é bloqueado à 0h de ${dataBloqueio}.`
              : `Faltam ${dias} dias para o bloqueio: sem pagamento, o acesso da Conta é bloqueado à 0h de ${dataBloqueio}.`,
        }
        : null;

    // A mensalidade saiu, o boleto não: o Stripe recusou um dado do pagador.
    if (!b.boleto_vence_em) {
      return {
        chave: 'sem_boleto',
        titulo: 'Boleto não gerado',
        descricao:
          'O boleto da mensalidade não foi gerado por causa dos dados para a nota fiscal. Confira os dados, salve e clique em "Gerar novo boleto": se algum campo não for aceito, a mensagem diz qual.',
        tom: 'warning',
        bloqueio,
        adicionaisTravados: e.em_atraso,
      };
    }

    if (!b.boleto_valendo) {
      return {
        chave: 'vencido',
        titulo: 'Boleto vencido, gere um novo',
        descricao: 'O boleto da mensalidade venceu sem pagamento. Clique em "Gerar novo boleto": o novo vale 5 dias, mas o dia do bloqueio não muda, porque conta do vencimento da mensalidade. Pague antes da data de bloqueio.',
        tom: 'warning',
        bloqueio,
        adicionaisTravados: e.em_atraso,
      };
    }
    return {
      chave: 'aguardando',
      titulo: 'Boleto aguardando pagamento',
      descricao: e.em_atraso
        ? `A mensalidade venceu em ${dataDoBoleto(b.vence_em)}. Pague este boleto até ${vence}.`
        : `A mensalidade vence em ${vence}.`,
      tom: e.em_atraso ? 'warning' : 'info',
      bloqueio,
      adicionaisTravados: e.em_atraso,
    };
  }

  // Sem boleto em aberto.
  const u = e.ultimo;
  if (e.forma === 'boleto' && u?.situacao === 'pago') {
    const pagoEm = dataDoBoleto(u.pago_em);
    return {
      chave: 'pago',
      titulo: 'Pago',
      descricao: `${pagoEm ? `O último boleto foi pago em ${pagoEm}. ` : 'O último boleto foi pago. '}O boleto da próxima mensalidade chega por email no dia da renovação, com 5 dias para pagar.`,
      tom: 'success',
      bloqueio: null,
      adicionaisTravados: false,
    };
  }
  if (!temAssinatura && u?.primeira && u.situacao === 'anulado') {
    return {
      chave: 'primeiro_anulado',
      titulo: 'Boleto vencido',
      descricao:
        'O boleto da assinatura venceu sem pagamento e nada foi cobrado. Assine de novo: escolha cartão ou gere outro boleto.',
      tom: 'warning',
      bloqueio: null,
      adicionaisTravados: false,
    };
  }
  return null;
}
