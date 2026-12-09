// =============================================================================
// chamar-ia — o ÚNICO caminho do servidor para chamar "a IA"
// =============================================================================
// Fase 1 dos Agentes de IA (2026-12-09): o dono ainda não escolheu o
// fornecedor. Por isso este arquivo tem a porta, as regras e nenhum fornecedor:
// provedorEmUso() devolve null e toda chamada termina em "ia_nao_escolhida",
// sem sair nada para fora.
//
// QUANDO O FORNECEDOR FOR ESCOLHIDO
//   1. Escreva o adaptador dele em _shared/ia/provedores/<nome>.ts, com a forma
//      ProvedorDeIA (recebe o PedidoParaIA, devolve o texto e o custo em
//      centavos). Só o adaptador conhece o fornecedor: endereço, chave (secret
//      do Supabase, nunca no código) e formato.
//   2. Troque provedorEmUso() para devolvê-lo.
//   3. Nada mais muda: as regras de segurança, o teto de gasto e a conferência
//      da resposta ficam aqui e valem para qualquer fornecedor.
//
// O QUE TODA CHAMADA PASSA, NESTA ORDEM
//   - agente ligado (na fase 1 nenhum liga: o banco recusa);
//   - teto de gasto do mês da Loja (agentes_ia_lojas.teto_gasto_mensal_centavos;
//     0 = não gasta nada) ANTES de chamar;
//   - as instruções fixas (src/lib/agentesIa/regrasDeSeguranca.ts) no começo do
//     pedido, acima do que a Loja escreveu;
//   - a conferência da resposta (PIX, boleto, conta, link de pagamento): se
//     pegar, o cliente recebe a frase de passar para a equipe e a conversa vai
//     para uma pessoa.
// Em toda recusa, passarParaPessoa = true: o cliente nunca fica sem ninguém.
//
// Arquivo sem Deno.* nem rede: os testes do site importam direto
// (src/lib/agentesIa/chamarIA.test.ts).
// =============================================================================

import { MENSAGEM_AO_SEGURAR, conferirResposta, instrucoesDeSeguranca } from '../agentes-ia.ts';

export interface MensagemDaConversa {
  de: 'cliente' | 'agente' | 'equipe';
  texto: string;
}

/** O que vai para o fornecedor. Igual para todos. */
export interface PedidoParaIA {
  /** Regras fixas primeiro, depois quem é o agente. */
  instrucoes: string;
  /** O que a Loja ensinou (texto, perguntas e respostas, arquivos). */
  conhecimento: string;
  conversa: MensagemDaConversa[];
}

export interface RespostaDoProvedor {
  texto: string;
  /** Quanto a chamada custou, em centavos de real. */
  custoCentavos: number;
}

/** A forma que todo fornecedor de IA tem de ter. */
export interface ProvedorDeIA {
  nome: string;
  responder(pedido: PedidoParaIA): Promise<RespostaDoProvedor>;
}

/**
 * O fornecedor em uso. Fase 1: nenhum (o dono ainda não escolheu). É a ÚNICA
 * linha que muda quando escolher.
 */
export function provedorEmUso(): ProvedorDeIA | null {
  return null;
}

export interface AgenteParaChamar {
  nome: string;
  funcao: string;
  tom: string;
  ligado: boolean;
}

export interface ContextoDaChamada {
  agente: AgenteParaChamar;
  nomeDaLoja: string;
  conhecimento: string;
  conversa: MensagemDaConversa[];
  /** agentes_ia_lojas.teto_gasto_mensal_centavos (0 = nada). */
  tetoMensalCentavos: number;
  /** Quanto a Loja já gastou neste mês, em centavos. */
  gastoDoMesCentavos: number;
}

export type MotivoDaRecusa =
  | 'ia_nao_escolhida'
  | 'agente_desligado'
  | 'teto_atingido'
  | 'falha_do_provedor'
  | 'resposta_segurada';

export type ResultadoDaChamada =
  | { ok: true; texto: string; custoCentavos: number }
  | {
      ok: false;
      motivo: MotivoDaRecusa;
      passarParaPessoa: true;
      /** O que o cliente recebe, ou null quando nada deve sair (a equipe responde). */
      mensagemAoCliente: string | null;
      detalhe?: string;
    };

const TOM: Readonly<Record<string, string>> = {
  amigavel: 'amigável e acolhedor',
  profissional: 'profissional e educado',
  descontraido: 'descontraído e leve, sem gíria pesada',
};

const FUNCAO: Readonly<Record<string, string>> = {
  atendimento: 'tirar dúvidas sobre a Loja, os produtos e os serviços',
  vendas: 'apresentar os produtos e levar o cliente até a compra com a equipe',
  agendamento: 'ajudar o cliente a escolher dia e horário, para a equipe confirmar',
};

/** O pedido, montado do mesmo jeito para qualquer fornecedor. As regras fixas vêm primeiro. */
export function montarPedido(ctx: ContextoDaChamada): PedidoParaIA {
  const quem = [
    `Você é ${ctx.agente.nome}, assistente virtual da Loja ${ctx.nomeDaLoja || 'a Loja'}.`,
    `Seu trabalho: ${FUNCAO[ctx.agente.funcao] ?? 'atender os clientes da Loja'}.`,
    `Seu jeito de falar: ${TOM[ctx.agente.tom] ?? 'educado'}. Escreva em português do Brasil, em mensagens curtas de WhatsApp.`,
  ].join('\n');
  return {
    instrucoes: `${instrucoesDeSeguranca(ctx.nomeDaLoja)}\n\n${quem}`,
    conhecimento: ctx.conhecimento,
    conversa: ctx.conversa,
  };
}

const recusa = (
  motivo: MotivoDaRecusa,
  mensagemAoCliente: string | null,
  detalhe?: string,
): ResultadoDaChamada => ({ ok: false, motivo, passarParaPessoa: true, mensagemAoCliente, ...(detalhe ? { detalhe } : {}) });

export interface DependenciasDaChamada {
  /** undefined = o fornecedor em uso (provedorEmUso). Os testes passam um falso. */
  provedor?: ProvedorDeIA | null;
  /** Grava o custo da chamada (no piloto: na tabela de gasto da Loja). */
  registrarGasto?: (centavos: number) => Promise<void>;
}

/** A porta única. Nunca lança. */
export async function chamarIA(ctx: ContextoDaChamada, deps: DependenciasDaChamada = {}): Promise<ResultadoDaChamada> {
  const provedor = deps.provedor === undefined ? provedorEmUso() : deps.provedor;
  if (!provedor) return recusa('ia_nao_escolhida', null);
  if (!ctx.agente.ligado) return recusa('agente_desligado', null);

  const teto = Number.isFinite(ctx.tetoMensalCentavos) ? ctx.tetoMensalCentavos : 0;
  const gasto = Number.isFinite(ctx.gastoDoMesCentavos) ? ctx.gastoDoMesCentavos : Number.POSITIVE_INFINITY;
  if (teto <= 0 || gasto >= teto) return recusa('teto_atingido', null);

  let resposta: RespostaDoProvedor;
  try {
    resposta = await provedor.responder(montarPedido(ctx));
  } catch (e) {
    return recusa('falha_do_provedor', null, e instanceof Error ? e.message : String(e));
  }

  const custo = Number.isFinite(resposta.custoCentavos) && resposta.custoCentavos > 0 ? resposta.custoCentavos : 0;
  if (deps.registrarGasto && custo > 0) await deps.registrarGasto(custo).catch(() => undefined);

  const conferida = conferirResposta(resposta.texto);
  if (!conferida.ok) return recusa('resposta_segurada', MENSAGEM_AO_SEGURAR, conferida.motivo);

  const texto = (resposta.texto ?? '').trim();
  if (!texto) return recusa('falha_do_provedor', null, 'resposta vazia');
  return { ok: true, texto, custoCentavos: custo };
}
