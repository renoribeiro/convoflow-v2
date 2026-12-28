// O chat de "Testar e ligar": o MESMO caminho da conversa de verdade (passagem
// automática, IA, conferência), sem tocar em conversa, contato ou WhatsApp.
// Puro: a edge function agente-ia-teste liga os fios.

import { fraseDoMotivo } from '../agentes-ia.ts';
import { chamarIA, comApresentacao, type ContextoDaChamada, type DependenciasDaChamada, type MensagemDaConversa } from './chamar-ia.ts';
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
  | { acao: 'passar'; motivo: string; frase: string; texto: string; detalhe?: string; erro?: string };

export async function testarAgente(
  ctx: Omit<ContextoDaChamada, 'primeiraResposta'>,
  passagem: { palavras?: unknown; depoisDeMensagens?: unknown; mensagem?: unknown } | null,
  mensagemAoPassar: string,
  deps: DependenciasDaChamada,
): Promise<ResultadoDoTeste> {
  const respostas = ctx.conversa.filter((m) => m.de === 'agente').length;
  // Na primeira mensagem ele se apresenta, mesmo passando direto (como na conversa de verdade).
  const aoPassar = respostas === 0 ? comApresentacao(mensagemAoPassar, ctx.agente.nome, ctx.nomeDaLoja) : mensagemAoPassar;
  const passou = (motivo: string, detalhe?: string): ResultadoDoTeste => ({
    acao: 'passar',
    motivo,
    frase: fraseDoMotivo(motivo),
    texto: aoPassar,
    ...(detalhe ? { detalhe } : {}),
  });
  const doCliente = ctx.conversa.filter((m) => m.de === 'cliente').length;
  const ultima = ctx.conversa[ctx.conversa.length - 1];
  const automatico = detectarPassagem([{ id: '', de: 'cliente', tipo: 'text', texto: ultima?.texto ?? '', em: '' }], passagem, respostas, doCliente);
  if (automatico) return passou(automatico);
  const r = await chamarIA({ ...ctx, primeiraResposta: respostas === 0 }, deps);
  if (r.ok) return { acao: 'responder', texto: r.texto };
  // O porquê aparece na tela do teste; erro técnico (Gateway, bloqueio) não: vai só para o servidor avisar.
  const tecnico = r.motivo === 'falha_da_ia' || r.motivo === 'bloqueado' || r.motivo === 'ia_nao_configurada';
  const saida = passou(r.motivo, tecnico ? undefined : r.detalhe);
  return tecnico && r.detalhe && saida.acao === 'passar' ? { ...saida, erro: r.detalhe } : saida;
}
