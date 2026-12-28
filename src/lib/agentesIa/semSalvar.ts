/**
 * O que ainda não foi salvo num passo do Agente de IA (checkup C17).
 *
 * Nenhum passo salva sozinho: cada um tem o botão Salvar (ou "Adicionar"). O
 * painel pergunta antes de trocar de passo ou fechar quando o passo aberto
 * mudou algo que não foi salvo. Estas funções só comparam o que está na tela
 * com o que veio do banco; não gravam nada.
 */
import type { AgenteIa } from '@/hooks/useAgentesIa';
import { lerHorario, lerPassagem, separarPalavras, type Horario, type Passagem } from './passos';

export const TEXTO_DO_PAINEL = 'Cada passo tem o botão Salvar. Salve antes de ir para outro passo.';
export const PERGUNTA_SEM_SALVAR = 'Você mudou este passo e não salvou. Sair sem salvar?';
export const DETALHE_SEM_SALVAR = 'O que você mudou aqui se perde. Para guardar, clique em "Continuar aqui" e depois no botão Salvar do passo.';
export const BOTAO_FICAR = 'Continuar aqui';
export const BOTAO_SAIR = 'Sair sem salvar';

const limpo = (s: string | null | undefined) => (s ?? '').trim();

export function mudouQuem(
  agente: Pick<AgenteIa, 'nome' | 'funcao' | 'tom'> | null,
  tela: { nome: string; funcao: string; tom: string },
): boolean {
  return (
    limpo(tela.nome) !== limpo(agente?.nome) ||
    (tela.funcao ?? '') !== ((agente?.funcao as string | undefined) ?? '') ||
    (tela.tom ?? '') !== ((agente?.tom as string | undefined) ?? 'amigavel')
  );
}

/** O passo "O que ele sabe": texto, pergunta ou resposta escritos e não adicionados. */
export function mudouSabe(tela: { texto: string; pergunta: string; resposta: string }): boolean {
  return !!(limpo(tela.texto) || limpo(tela.pergunta) || limpo(tela.resposta));
}

const mesmoHorario = (a: Horario, b: Horario) => {
  if (a.modo !== b.modo) return false;
  if (a.modo !== 'personalizado') return true;
  return a.inicio === b.inicio && a.fim === b.fim && [...a.dias].sort().join() === [...b.dias].sort().join();
};

export function mudouOnde(
  agente: Pick<AgenteIa, 'instancias' | 'horario' | 'passagem' | 'contatos' | 'site' | 'modo_sugestao'>,
  tela: {
    instancias: string[];
    horario: Horario;
    passagem: Passagem;
    palavras: string;
    depois: string;
    contatos: string;
    site: string;
    modoSugestao: boolean;
  },
): boolean {
  const p = lerPassagem(agente.passagem);
  const instancias = (l: readonly string[] | null | undefined) => [...(l ?? [])].sort().join();
  return (
    instancias(tela.instancias) !== instancias(agente.instancias) ||
    !mesmoHorario(tela.horario, lerHorario(agente.horario)) ||
    limpo(tela.passagem.mensagem) !== limpo(p.mensagem) ||
    separarPalavras(tela.palavras).join('\n') !== p.palavras.join('\n') ||
    limpo(tela.depois) !== (p.depoisDeMensagens?.toString() ?? '') ||
    tela.contatos !== (agente.contatos === 'novos' ? 'novos' : 'todos') ||
    limpo(tela.site) !== limpo(agente.site) ||
    tela.modoSugestao !== (agente.modo_sugestao !== false)
  );
}

export function mudouFollowup(
  agente: Pick<AgenteIa, 'followup_ligado' | 'followup_sequencia_id'>,
  tela: { ligado: boolean; sequenciaId: string | null },
): boolean {
  if (tela.ligado !== agente.followup_ligado) return true;
  return tela.ligado && (tela.sequenciaId ?? null) !== (agente.followup_sequencia_id ?? null);
}
