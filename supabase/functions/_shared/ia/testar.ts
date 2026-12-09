// O chat de "Testar e ligar": o MESMO caminho da conversa de verdade (passagem
// automática, IA, conferência), sem tocar em conversa, contato ou WhatsApp.
// Puro: a edge function agente-ia-teste liga os fios.

import { fraseDoMotivo } from '../agentes-ia.ts';
import { chamarIA, type ContextoDaChamada, type DependenciasDaChamada, type MensagemDaConversa } from './chamar-ia.ts';
import { detectarPassagem } from './passagem.ts';

export const MENSAGENS_NO_MAXIMO = 20;
export const LETRAS_NO_MAXIMO = 1000;

/** O que veio do navegador. null = pedido estragado. */
export function lerConversa(bruto: unknown): MensagemDaConversa[] | null {
  if (!Array.isArray(bruto) || bruto.length === 0) return null;
  const conversa: MensagemDaConversa[] = [];
  for (const m of bruto.slice(-MENSAGENS_NO_MAXIMO)) {
    const o = m as { de?: unknown; texto?: unknown } | null;
    if ((o?.de !== 'cliente' && o?.de !== 'agente') || typeof o.texto !== 'string') return null;
    const texto = o.texto.trim().slice(0, LETRAS_NO_MAXIMO);
    if (texto) conversa.push({ de: o.de, texto });
  }
  return conversa[conversa.length - 1]?.de === 'cliente' ? conversa : null;
}

export type ResultadoDoTeste =
  | { acao: 'responder'; texto: string }
  | { acao: 'passar'; motivo: string; frase: string; texto: string; detalhe?: string };

export async function testarAgente(
  ctx: Omit<ContextoDaChamada, 'primeiraResposta'>,
  passagem: { palavras?: unknown; depoisDeMensagens?: unknown; mensagem?: unknown } | null,
  mensagemAoPassar: string,
  deps: DependenciasDaChamada,
): Promise<ResultadoDoTeste> {
  const passou = (motivo: string, detalhe?: string): ResultadoDoTeste => ({
    acao: 'passar',
    motivo,
    frase: fraseDoMotivo(motivo),
    texto: mensagemAoPassar,
    ...(detalhe ? { detalhe } : {}),
  });
  const respostas = ctx.conversa.filter((m) => m.de === 'agente').length;
  const doCliente = ctx.conversa.filter((m) => m.de === 'cliente').length;
  const ultima = ctx.conversa[ctx.conversa.length - 1];
  const automatico = detectarPassagem([{ id: '', de: 'cliente', tipo: 'text', texto: ultima?.texto ?? '', em: '' }], passagem, respostas, doCliente);
  if (automatico) return passou(automatico);
  const r = await chamarIA({ ...ctx, primeiraResposta: respostas === 0 }, deps);
  if (r.ok) return { acao: 'responder', texto: r.texto };
  return passou(r.motivo, r.motivo === 'resposta_segurada' ? r.detalhe : undefined);
}
