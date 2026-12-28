/**
 * Painel "Precisa de Atenção" do Dashboard: a parte sem React (checkup 2026-12,
 * achado C19, lote D).
 *
 * Os itens vêm da função `painel_precisa_de_atencao` do banco, uma leitura por
 * tipo. A regra de cada tipo mora lá (a mesma do cartão "Esperando uma pessoa
 * agora", e a etapa final sai antes do limite). Aqui só se decide o que a tela
 * mostra a partir das três leituras:
 *
 * - **Carregando** enquanto alguma leitura não terminou a primeira vez.
 * - **Erro** quando as três falharam e não há nada lido antes.
 * - **Parcial** quando uma ou duas falharam: mostra o que veio e diz o que
 *   falta. NUNCA o texto de vazio, porque ele afirma algo sobre as três.
 * - **Vazio** só quando as três leram e não há item.
 * - **Pronto** com itens.
 * - **Sem Conta** quando o Superadmin ainda não escolheu uma Conta: não há o
 *   que ler, e o painel diz isso em vez de "Nada esperando agora".
 *
 * O Superadmin não lê as conversas sem resposta: a função do banco recusa de
 * propósito (conversations não tem regra de Superadmin). O painel nem pede essa
 * leitura para ele e mostra uma linha fixa explicando, sem "Tentar de novo".
 *
 * Dado que já estava na tela fica quando uma releitura em segundo plano falha
 * (o TanStack Query guarda a última leitura boa): leitura com dado conta como
 * lida, como em `estadoDaLista`.
 */

export type AttentionType = 'no_reply' | 'overdue_followup' | 'stalled_contact';

export const TIPOS_DO_PAINEL: AttentionType[] = ['no_reply', 'overdue_followup', 'stalled_contact'];

/** Quantos itens o painel mostra (e quantos pede de cada tipo). */
export const ITENS_NO_PAINEL = 5;

/** O que a função do banco devolve para um tipo. */
export interface RespostaDoPainel {
  total: number;
  /** Só em 'no_reply': conversas esperando há menos de 2 horas (o cartão conta, o painel ainda não). */
  abaixo_do_prazo: number | null;
  itens: Array<{
    ref_id: string;
    contato_id: string | null;
    contato_nome: string;
    desde: string;
    detalhe: string | null;
  }>;
}

export interface AttentionItem {
  /** Chave única na lista unificada. */
  key: string;
  type: AttentionType;
  contactId: string | null;
  contactName: string;
  /** Timestamp de referência (ISO), usado para ordenar por urgência. */
  since: string;
  /** Texto curto de contexto (etapa, tarefa, não lidas). */
  detail?: string;
  /** Destino da ação rápida. */
  href: string;
  /** Só em follow ups: permite concluir direto do painel. */
  followupId?: string;
}

/** Uma leitura, como o TanStack Query devolve. */
export interface LeituraDoPainel {
  data: RespostaDoPainel | undefined;
  isError: boolean;
  isLoading: boolean;
}

export type EstadoDoPainel = 'carregando' | 'erro' | 'parcial' | 'vazio' | 'pronto' | 'semConta';

/** Como a pessoa olha o painel (Superadmin sem Conta, ou sem a leitura de conversas). */
export interface OpcoesDoPainel {
  /** Superadmin que ainda não escolheu uma Conta: nada a ler. */
  semConta?: boolean;
  /** Superadmin: a leitura de conversas não é feita (o banco recusa de propósito). */
  semConversas?: boolean;
}

export interface PainelMontado {
  estado: EstadoDoPainel;
  /** Até ITENS_NO_PAINEL itens, do mais antigo para o mais novo. */
  itens: AttentionItem[];
  /** Soma dos totais REAIS das leituras que vieram (não só do que coube no painel). */
  total: number;
  counts: Record<AttentionType, number>;
  /** Tipos cuja leitura falhou sem dado anterior. */
  faltando: AttentionType[];
  /** Conversas esperando há menos de 2 horas (null se a leitura de conversas não veio). */
  abaixoDoPrazo: number | null;
  /** A leitura de conversas não foi feita de propósito (Superadmin): o painel diz isso numa linha fixa. */
  conversasOcultas: boolean;
}

const HREF: Record<AttentionType, string> = {
  no_reply: '/dashboard/conversations',
  overdue_followup: '/dashboard/followups',
  stalled_contact: '/dashboard/funnel',
};

/** Como cada leitura que faltou aparece na frase "Não foi possível ver ...". */
export const O_QUE_FALTOU: Record<AttentionType, string> = {
  no_reply: 'as conversas sem resposta',
  overdue_followup: 'os follow ups atrasados',
  stalled_contact: 'os contatos parados no funil',
};

export const TITULO_DO_ERRO_DO_PAINEL = 'Não foi possível ver o que precisa de atenção.';
export const TITULO_DO_VAZIO_DO_PAINEL = 'Nada esperando agora.';
export const FRASE_DO_VAZIO_DO_PAINEL =
  'Nenhuma conversa sem resposta de uma pessoa há mais de 2 horas, nenhum follow up atrasado e nenhum contato parado há mais de 7 dias.';
/** O vazio do Superadmin, que não lê as conversas: não afirma nada sobre elas. */
export const FRASE_DO_VAZIO_SEM_CONVERSAS =
  'Nenhum follow up atrasado e nenhum contato parado há mais de 7 dias.';
export const TITULO_SEM_CONTA_DO_PAINEL = 'Nenhuma Conta escolhida.';
export const FRASE_SEM_CONTA_DO_PAINEL = 'Escolha uma Conta no topo da tela para ver o que precisa de atenção.';
export const FRASE_CONVERSAS_OCULTAS = 'As conversas sem resposta só aparecem para quem é da Conta.';


/** "as conversas sem resposta e os follow ups atrasados" */
export function juntarComE(partes: string[]): string {
  if (partes.length <= 1) return partes[0] ?? '';
  return `${partes.slice(0, -1).join(', ')} e ${partes[partes.length - 1]}`;
}

/** A frase do aviso parcial: o que não deu para ver. */
export function fraseDoQueFaltou(faltando: AttentionType[]): string {
  return `Não foi possível ver ${juntarComE(faltando.map((t) => O_QUE_FALTOU[t]))}.`;
}

/**
 * A linha que impede o painel de contradizer o cartão "Esperando uma pessoa
 * agora": ele conta toda conversa esperando; o painel, só as de mais de 2 horas.
 */
export function fraseAbaixoDoPrazo(n: number): string | null {
  if (n <= 0) return null;
  return n === 1
    ? 'Agora, 1 conversa espera resposta há menos de 2 horas. Ela entra aqui quando passar de 2 horas.'
    : `Agora, ${n} conversas esperam resposta há menos de 2 horas. Elas entram aqui quando passarem de 2 horas.`;
}

function paraItens(tipo: AttentionType, resposta: RespostaDoPainel): AttentionItem[] {
  return (resposta.itens ?? []).map((i) => ({
    key: `${tipo}-${i.ref_id}`,
    type: tipo,
    contactId: i.contato_id,
    contactName: i.contato_nome || 'Contato',
    since: i.desde,
    detail: i.detalhe ?? undefined,
    href: HREF[tipo],
    followupId: tipo === 'overdue_followup' ? i.ref_id : undefined,
  }));
}

export function montarPainel(
  leituras: Record<AttentionType, LeituraDoPainel>,
  opcoes: OpcoesDoPainel = {},
): PainelMontado {
  const counts: Record<AttentionType, number> = { no_reply: 0, overdue_followup: 0, stalled_contact: 0 };
  if (opcoes.semConta) {
    return { estado: 'semConta', itens: [], total: 0, counts, faltando: [], abaixoDoPrazo: null, conversasOcultas: false };
  }
  const conversasOcultas = opcoes.semConversas === true;
  const tipos = conversasOcultas ? TIPOS_DO_PAINEL.filter((t) => t !== 'no_reply') : TIPOS_DO_PAINEL;
  const faltando: AttentionType[] = [];
  let carregando = false;
  let itens: AttentionItem[] = [];

  for (const tipo of tipos) {
    const l = leituras[tipo];
    if (l.data !== undefined) {
      counts[tipo] = Number(l.data.total) || 0;
      itens = itens.concat(paraItens(tipo, l.data));
    } else if (l.isError) {
      faltando.push(tipo);
    } else if (l.isLoading) {
      carregando = true;
    }
  }

  itens.sort((a, b) => new Date(a.since).getTime() - new Date(b.since).getTime());
  const total = counts.no_reply + counts.overdue_followup + counts.stalled_contact;
  const conversas = conversasOcultas ? undefined : leituras.no_reply.data;
  const abaixoDoPrazo = conversas ? Number(conversas.abaixo_do_prazo ?? 0) || 0 : null;

  let estado: EstadoDoPainel;
  if (carregando) estado = 'carregando';
  else if (faltando.length === tipos.length) estado = 'erro';
  else if (faltando.length > 0) estado = 'parcial';
  else if (itens.length === 0) estado = 'vazio';
  else estado = 'pronto';

  return { estado, itens: itens.slice(0, ITENS_NO_PAINEL), total, counts, faltando, abaixoDoPrazo, conversasOcultas };
}
