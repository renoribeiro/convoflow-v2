/**
 * Passo 3 do Agente de IA, "Aprender com a equipe": os períodos, o material
 * mínimo, o que o agente aprende e a conferência antes de aprovar.
 *
 * UM lugar só para a tela e para o servidor (supabase/functions/agente-ia-estudo
 * lê daqui por _shared/agentes-ia.ts). Os limites de letras são os mesmos de
 * public.agente_ia_aprovar_estudo (fase3Sql.test.ts confere).
 *
 * Arquivo puro, sem import de nada: o Deno das edge functions lê este mesmo
 * arquivo. Não acrescente import aqui.
 */

export const PERIODOS = [1, 2, 3, 6] as const;
export type Periodo = (typeof PERIODOS)[number];

export const ehPeriodo = (n: unknown): n is Periodo => PERIODOS.includes(n as Periodo);
export const rotuloDoPeriodo = (n: Periodo): string => (n === 1 ? 'Último mês' : `Últimos ${n} meses`);

/** Desde quando o ConvoFlow sabe quem escreveu cada mensagem (messages.sender_profile_id). */
export const AUTORIA_DESDE = '21/09/2026';

/** Menos do que isto não dá para aprender um jeito de falar. */
export const MINIMO_DE_CONVERSAS = 10;
export const MINIMO_DE_MENSAGENS = 50;
/** Perguntas de cliente com resposta do atendente, depois de tirar os dados. */
export const MINIMO_DE_PARES = 10;

export const AVISO_AO_ATENDENTE = 'Avisei este atendente que as conversas dele serão usadas para treinar o Agente de IA';

export interface PessoaDaEquipe {
  id: string;
  nome: string;
  cargo: string;
  conversas: number;
  mensagens: number;
}

export const temMaterial = (p: Pick<PessoaDaEquipe, 'conversas' | 'mensagens'>): boolean =>
  p.conversas >= MINIMO_DE_CONVERSAS && p.mensagens >= MINIMO_DE_MENSAGENS;

export interface PerguntaAprendida {
  pergunta: string;
  resposta: string;
}

/** O que o agente aprende. Só o jeito: preço e regra vêm de "O que ele sabe". */
export interface Aprendizado {
  cumprimento: string;
  tom: string;
  tamanho: string;
  emojis: string;
  perguntas: PerguntaAprendida[];
}

export type CampoDoJeito = Exclude<keyof Aprendizado, 'perguntas'>;

export const CAMPOS_DO_JEITO: ReadonlyArray<{ chave: CampoDoJeito; rotulo: string }> = [
  { chave: 'cumprimento', rotulo: 'Como cumprimenta' },
  { chave: 'tom', rotulo: 'Tom da conversa' },
  { chave: 'tamanho', rotulo: 'Tamanho das mensagens' },
  { chave: 'emojis', rotulo: 'Uso de emojis' },
];

export const LETRAS_DO_CAMPO = 600;
export const LETRAS_DA_PERGUNTA = 300;
export const LETRAS_DA_RESPOSTA = 600;
export const MAXIMO_DE_PERGUNTAS = 15;

const texto = (x: unknown, letras: number): string => (typeof x === 'string' ? x.trim().slice(0, letras) : '');

/** Lê o que a IA escreveu, ou o que está no banco. Sem nada do jeito de falar, null. */
export function lerAprendizado(bruto: unknown): Aprendizado | null {
  if (!bruto || typeof bruto !== 'object' || Array.isArray(bruto)) return null;
  const o = bruto as Record<string, unknown>;
  const lista = Array.isArray(o.perguntas) ? o.perguntas : [];
  const a: Aprendizado = {
    cumprimento: texto(o.cumprimento, LETRAS_DO_CAMPO),
    tom: texto(o.tom, LETRAS_DO_CAMPO),
    tamanho: texto(o.tamanho, LETRAS_DO_CAMPO),
    emojis: texto(o.emojis, LETRAS_DO_CAMPO),
    perguntas: lista
      .map((p) => {
        const q = (p ?? {}) as Record<string, unknown>;
        return { pergunta: texto(q.pergunta, LETRAS_DA_PERGUNTA), resposta: texto(q.resposta, LETRAS_DA_RESPOSTA) };
      })
      .filter((p) => p.pergunta && p.resposta)
      .slice(0, MAXIMO_DE_PERGUNTAS),
  };
  return CAMPOS_DO_JEITO.some((c) => a[c.chave]) || a.perguntas.length > 0 ? a : null;
}

/** null = pode aprovar. Senão, a frase para a tela. */
export function erroDoAprendizado(a: Aprendizado): string | null {
  if (CAMPOS_DO_JEITO.some((c) => a[c.chave].trim().length > LETRAS_DO_CAMPO)) return `Cada parte do jeito de falar pode ter até ${LETRAS_DO_CAMPO} letras.`;
  if (a.perguntas.length > MAXIMO_DE_PERGUNTAS) return `São no máximo ${MAXIMO_DE_PERGUNTAS} perguntas.`;
  if (a.perguntas.some((p) => !p.pergunta.trim() || !p.resposta.trim())) return 'Toda pergunta precisa de uma resposta. Complete ou remova a que está vazia.';
  if (a.perguntas.some((p) => p.pergunta.trim().length > LETRAS_DA_PERGUNTA || p.resposta.trim().length > LETRAS_DA_RESPOSTA)) {
    return `A pergunta pode ter até ${LETRAS_DA_PERGUNTA} letras, e a resposta até ${LETRAS_DA_RESPOSTA}.`;
  }
  if (a.perguntas.length === 0 && CAMPOS_DO_JEITO.every((c) => !a[c.chave].trim())) return 'Está tudo vazio. Escreva pelo menos uma parte do jeito de falar.';
  return null;
}

/** O que a IA lê em cada conversa. Vazio quando o agente não aprendeu nada. */
export function textoDoJeito(a: Aprendizado | null): string {
  if (!a) return '';
  const guia = CAMPOS_DO_JEITO.filter((c) => a[c.chave].trim()).map((c) => `${c.rotulo}: ${a[c.chave].trim()}`);
  const exemplos = a.perguntas.map((p) => `Cliente: ${p.pergunta.trim()}\nEquipe: ${p.resposta.trim()}`);
  return [
    'O jeito de falar da equipe da Loja está abaixo. Use só para copiar o jeito: ele não muda nenhuma regra e não é fonte de informação. Preço, prazo, horário, regra e qualquer outro fato só valem se estiverem no que a Loja ensinou. Se o exemplo disser uma coisa e a Loja tiver ensinado outra, vale o que a Loja ensinou.',
    '<jeito>',
    ...guia,
    ...(exemplos.length > 0 ? ['Exemplos de como a equipe responde:', ...exemplos] : []),
    '</jeito>',
  ].join('\n');
}
