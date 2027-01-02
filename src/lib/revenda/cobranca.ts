/**
 * A cobrança da Revenda nas telas (fase F4): o resumo que a função
 * revenda-cobranca devolve, as frases e as ações.
 *
 *   Superadmin (Administração › Marcas): o preço padrão por Conta, que vale
 *   para toda Revenda sem preço próprio; e, em Cobrança de cada Revenda, o
 *   preço próprio (ou voltar ao padrão), dados fiscais, criar a assinatura,
 *   sincronizar, faturas e histórico do preço.
 *   Revenda (painel, aba Pagamento): o plano, as Contas que entram na
 *   cobrança, a próxima fatura, as faturas, cadastrar ou trocar o cartão
 *   (portal do Stripe) e pagar uma fatura em aberto.
 *
 * Quem alcança o quê é decidido no servidor (alvoDaAcao em
 * supabase/functions/_shared/revenda-cobranca.ts). As leituras não confiam
 * na resposta: o que não tem a forma certa some.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { formularioDaLinha, normalizarDadosFiscais, type DadosFiscais, type FormularioDadosFiscais } from '@/lib/billing/dadosFiscais';

export interface FaturaDaRevenda {
  id: string;
  numero: string | null;
  situacao: 'open' | 'paid' | 'void' | 'uncollectible';
  valorCentavos: number;
  pagoCentavos: number;
  criadaEm: string | null;
  pagaEm: string | null;
  periodoInicio: string | null;
  periodoFim: string | null;
  contas: number | null;
  link: string | null;
  pdf: string | null;
  /** A nota fiscal da fatura (null = fatura sem nota, como a que não foi paga). */
  notaFiscal: NotaDaFatura | null;
}

export type SituacaoDaNota = 'aguardando_dados' | 'aguardando' | 'emitida' | 'erro' | 'cancelada' | 'desligada' | 'sem_nota';

export interface NotaDaFatura {
  situacao: SituacaoDaNota;
  numero: string | null;
  emitidaEm: string | null;
  /** O que falta nos dados fiscais (aguardando_dados) ou o motivo do erro. */
  motivo: string | null;
  temPdf: boolean;
  /** Nota da homologação, sem valor fiscal. */
  teste: boolean;
}

export interface ResumoDaCobranca {
  revendaId: string;
  configurado: boolean;
  /** O preço da marca, lido do Stripe; null = não deu para ler (a tela não inventa valor). */
  marcaCentavos: number | null;
  /** O preço por Conta que vale para esta Revenda (o próprio ou o padrão). */
  atacadoCentavos: number | null;
  /** Só o Superadmin recebe: de onde vem o preço que vale e o padrão de hoje. */
  atacadoOrigem: 'proprio' | 'padrao' | null;
  padraoCentavos: number | null;
  contasAtivas: number;
  contasCobradas: number | null;
  dadosFiscais: boolean;
  temCliente: boolean;
  cartao: { marca: string | null; final: string | null } | null;
  assinatura: { situacao: string | null; periodoFim: string | null; cancelaNoFim: boolean } | null;
  proximaFatura: { centavos: number; em: string | null; contas: number | null } | null;
  faturas: FaturaDaRevenda[];
  pendente: { sincronizar: boolean; erro: string | null };
  /** depois null = a Revenda voltou ao preço padrão. */
  historicoDoPreco: Array<{ antes: number | null; depois: number | null; em: string; nota: string | null }>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const inteiro = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);
const texto = (v: unknown, max = 200): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const https = (v: unknown): string | null => (typeof v === 'string' && /^https:\/\/[^\s]+$/.test(v) ? v : null);
const lista = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : [];
const SITUACOES_DE_FATURA = ['open', 'paid', 'void', 'uncollectible'] as const;
const SITUACOES_DA_NOTA: readonly SituacaoDaNota[] = ['aguardando_dados', 'aguardando', 'emitida', 'erro', 'cancelada', 'desligada', 'sem_nota'];

export function lerNotaDaFatura(raw: unknown): NotaDaFatura | null {
  const n = (raw ?? null) as Record<string, unknown> | null;
  if (!n || !(SITUACOES_DA_NOTA as readonly string[]).includes(String(n.situacao))) return null;
  return {
    situacao: n.situacao as SituacaoDaNota,
    numero: texto(n.numero, 40),
    emitidaEm: texto(n.emitidaEm, 40),
    motivo: texto(n.motivo, 400),
    temPdf: n.temPdf === true,
    teste: n.teste === true,
  };
}

export function lerResumo(raw: unknown): ResumoDaCobranca | null {
  const r = (raw ?? null) as Record<string, unknown> | null;
  if (!r || typeof r.revendaId !== 'string' || !UUID.test(r.revendaId)) return null;
  const cartao = (r.cartao ?? null) as Record<string, unknown> | null;
  const assinatura = (r.assinatura ?? null) as Record<string, unknown> | null;
  const prox = (r.proximaFatura ?? null) as Record<string, unknown> | null;
  const pendente = (r.pendente ?? {}) as Record<string, unknown>;
  return {
    revendaId: r.revendaId,
    configurado: r.configurado === true,
    marcaCentavos: inteiro(r.marcaCentavos),
    atacadoCentavos: inteiro(r.atacadoCentavos),
    atacadoOrigem: r.atacadoOrigem === 'proprio' || r.atacadoOrigem === 'padrao' ? r.atacadoOrigem : null,
    padraoCentavos: inteiro(r.padraoCentavos),
    contasAtivas: inteiro(r.contasAtivas) ?? 0,
    contasCobradas: inteiro(r.contasCobradas),
    dadosFiscais: r.dadosFiscais === true,
    temCliente: r.temCliente === true,
    cartao: cartao ? { marca: texto(cartao.marca, 20), final: texto(cartao.final, 4) } : null,
    assinatura: assinatura
      ? { situacao: texto(assinatura.situacao, 30), periodoFim: texto(assinatura.periodoFim, 40), cancelaNoFim: assinatura.cancelaNoFim === true }
      : null,
    proximaFatura: prox && inteiro(prox.centavos) !== null
      ? { centavos: inteiro(prox.centavos) as number, em: texto(prox.em, 40), contas: inteiro(prox.contas) }
      : null,
    faturas: lista(r.faturas)
      .filter((f) => typeof f.id === 'string' && (SITUACOES_DE_FATURA as readonly string[]).includes(String(f.situacao)))
      .map((f) => ({
        id: f.id as string,
        numero: texto(f.numero, 40),
        situacao: f.situacao as FaturaDaRevenda['situacao'],
        valorCentavos: inteiro(f.valorCentavos) ?? 0,
        pagoCentavos: inteiro(f.pagoCentavos) ?? 0,
        criadaEm: texto(f.criadaEm, 40),
        pagaEm: texto(f.pagaEm, 40),
        periodoInicio: texto(f.periodoInicio, 40),
        periodoFim: texto(f.periodoFim, 40),
        contas: inteiro(f.contas),
        link: https(f.link),
        pdf: https(f.pdf),
        notaFiscal: lerNotaDaFatura(f.notaFiscal),
      })),
    pendente: { sincronizar: pendente.sincronizar === true, erro: texto(pendente.erro, 500) },
    historicoDoPreco: lista(r.historicoDoPreco)
      .filter((h) => typeof h.em === 'string')
      .map((h) => ({ antes: inteiro(h.antes), depois: inteiro(h.depois), em: String(h.em), nota: texto(h.nota, 500) })),
  };
}

/** O preço padrão por Conta (tela do Superadmin, Administração › Marcas). */
export interface PrecoPadrao {
  configurado: boolean;
  /** null = ainda não há padrão: a assinatura de quem segue o padrão não é criada. */
  centavos: number | null;
  mudadoEm: string | null;
  seguem: number;
  comPrecoProprio: number;
  historico: Array<{ antes: number | null; depois: number | null; em: string; nota: string | null }>;
}

export function lerPrecoPadrao(raw: unknown): PrecoPadrao | null {
  const r = (raw ?? null) as Record<string, unknown> | null;
  if (!r || typeof r !== 'object') return null;
  return {
    configurado: r.configurado === true,
    centavos: inteiro(r.centavos),
    mudadoEm: texto(r.mudadoEm, 40),
    seguem: inteiro(r.seguem) ?? 0,
    comPrecoProprio: inteiro(r.comPrecoProprio) ?? 0,
    historico: lista(r.historico)
      .filter((h) => typeof h.em === 'string')
      .map((h) => ({ antes: inteiro(h.antes), depois: inteiro(h.depois), em: String(h.em), nota: texto(h.nota, 500) })),
  };
}

// ------------------------------------------------------------------ frases

export function reais(centavos: number | null | undefined): string {
  const n = typeof centavos === 'number' && Number.isFinite(centavos) ? centavos : 0;
  return (n / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** "01/12/2026" de um ISO, no horário de Fortaleza. */
export function dia(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('pt-BR', { timeZone: 'America/Fortaleza' });
}

const contas = (n: number) => (n === 1 ? '1 Conta' : `${n} Contas`);

/** "R$ 299,00 por mês pela marca", com o valor do Stripe; sem ele, sem número. */
export function fraseDaMarca(marcaCentavos: number | null): string {
  return marcaCentavos === null ? 'A mensalidade da marca' : `${reais(marcaCentavos)} por mês pela marca`;
}

/** "R$ 299,00 da marca + 3 Contas x R$ 49,90 = R$ 448,70 por mês". */
export function fraseDoPlano(r: Pick<ResumoDaCobranca, 'marcaCentavos' | 'atacadoCentavos' | 'contasAtivas'>): string {
  if (r.atacadoCentavos === null) return `${fraseDaMarca(r.marcaCentavos)}, mais o preço por Conta de cliente (ainda não definido).`;
  const porContas = `${contas(r.contasAtivas)} x ${reais(r.atacadoCentavos)}`;
  if (r.marcaCentavos === null) return `A mensalidade da marca + ${porContas} por mês`;
  const total = r.marcaCentavos + r.contasAtivas * r.atacadoCentavos;
  return `${reais(r.marcaCentavos)} da marca + ${porContas} = ${reais(total)} por mês`;
}

export type EtapaDaCobranca =
  | 'nao_configurado'
  | 'sem_preco'
  | 'sem_dados'
  | 'sem_cartao'
  | 'pronta_para_criar'
  | 'ativa'
  | 'em_atraso';

/**
 * Em que pé está a cobrança desta Revenda (a ordem é a do que falta fazer).
 * Assinatura encerrada conta como nenhuma: o Superadmin pode criar outra.
 */
export function etapaDaCobranca(r: ResumoDaCobranca): EtapaDaCobranca {
  const s = r.assinatura?.situacao ?? null;
  if (s && ['past_due', 'unpaid'].includes(s)) return 'em_atraso';
  if (s && ['active', 'trialing', 'incomplete'].includes(s)) return 'ativa';
  if (!r.configurado) return 'nao_configurado';
  if (r.atacadoCentavos === null) return 'sem_preco';
  if (!r.dadosFiscais) return 'sem_dados';
  if (!r.cartao) return 'sem_cartao';
  return 'pronta_para_criar';
}

export const SITUACAO_DA_ASSINATURA: Record<string, { rotulo: string; tom: 'success' | 'warning' | 'danger' | 'neutral' }> = {
  active: { rotulo: 'Assinatura ativa', tom: 'success' },
  trialing: { rotulo: 'Assinatura ativa', tom: 'success' },
  past_due: { rotulo: 'Pagamento recusado', tom: 'danger' },
  unpaid: { rotulo: 'Pagamento recusado', tom: 'danger' },
  incomplete: { rotulo: 'Esperando o primeiro pagamento', tom: 'warning' },
  incomplete_expired: { rotulo: 'Encerrada sem pagamento', tom: 'neutral' },
  canceled: { rotulo: 'Encerrada', tom: 'neutral' },
};

export const SITUACAO_DA_FATURA: Record<FaturaDaRevenda['situacao'], { rotulo: string; tom: 'success' | 'warning' | 'danger' | 'neutral' }> = {
  paid: { rotulo: 'Paga', tom: 'success' },
  open: { rotulo: 'Em aberto', tom: 'warning' },
  uncollectible: { rotulo: 'Não paga', tom: 'danger' },
  void: { rotulo: 'Cancelada', tom: 'neutral' },
};

/** Como a nota fiscal de cada fatura aparece nas duas telas. */
export const SITUACAO_DA_NOTA: Record<SituacaoDaNota, { rotulo: string; tom: 'success' | 'warning' | 'danger' | 'neutral' }> = {
  aguardando_dados: { rotulo: 'Nota esperando dados fiscais', tom: 'warning' },
  aguardando: { rotulo: 'Nota aguardando emissão', tom: 'neutral' },
  emitida: { rotulo: 'Nota emitida', tom: 'success' },
  erro: { rotulo: 'Nota com erro', tom: 'danger' },
  cancelada: { rotulo: 'Nota cancelada', tom: 'neutral' },
  desligada: { rotulo: 'Sem nota (antes de ligar a nota)', tom: 'neutral' },
  sem_nota: { rotulo: 'Sem nota (R$ 0)', tom: 'neutral' },
};

/** As faturas pagas cuja nota espera os dados fiscais (para o aviso no topo das telas). */
export function faturasEsperandoDados(faturas: FaturaDaRevenda[]): FaturaDaRevenda[] {
  return faturas.filter((f) => f.notaFiscal?.situacao === 'aguardando_dados');
}

/** Centavos a partir do que a pessoa digita ("49,90", "49.90", "R$ 49,9"); null se não der. */
export function centavosDigitados(valor: string): number | null {
  const limpo = valor.replace(/[^\d,.]/g, '');
  if (!limpo) return null;
  const [inteiros, decimais = ''] = limpo.replace(/\./g, ',').split(',').reduce<[string, string]>(
    (acc, parte, i, todas) => (i === todas.length - 1 && todas.length > 1 ? [acc[0], parte] : [acc[0] + parte, acc[1]]),
    ['', ''],
  );
  if (decimais.length > 2) return null;
  const n = Number(inteiros || '0') * 100 + Number((decimais + '00').slice(0, 2));
  return Number.isFinite(n) ? n : null;
}

// ---------------------------------------------------------------- servidor

/** A função devolve { error: { message } } com status de erro. */
async function chamar(corpo: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('revenda-cobranca', { body: corpo });
  if (error) {
    const resposta = (error as { context?: Response }).context;
    if (resposta && typeof resposta.json === 'function') {
      const corpoDoErro = (await resposta.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (corpoDoErro?.error?.message) throw new Error(corpoDoErro.error.message);
    }
    throw error;
  }
  return data as Record<string, unknown>;
}

const CHAVE = ['revendas', 'cobranca'] as const;
const quem = (revendaId?: string | null) => revendaId ?? 'minha';

/** O resumo da cobrança. Superadmin passa a Revenda; a Revenda não passa nada. */
export function useResumoDaCobranca(revendaId?: string | null, ativo = true) {
  return useQuery({
    queryKey: [...CHAVE, 'resumo', quem(revendaId)],
    enabled: ativo,
    queryFn: async () => lerResumo(await chamar({ acao: 'resumo', ...(revendaId ? { revenda_id: revendaId } : {}) })),
  });
}

function useInvalidar() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['revendas'] });
}

export function useDefinirAtacado(revendaId: string) {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: (a: { centavos: number; nota?: string }) => chamar({ acao: 'definir_atacado', revenda_id: revendaId, ...a }),
    onSuccess: invalidar,
  });
}

/** A Revenda deixa o preço próprio e volta a seguir o preço padrão. */
export function useUsarAtacadoPadrao(revendaId: string) {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: (a: { nota?: string } = {}) => chamar({ acao: 'usar_atacado_padrao', revenda_id: revendaId, ...a }),
    onSuccess: invalidar,
  });
}

/** O preço padrão por Conta (só o Superadmin). */
export function usePrecoPadrao(ativo = true) {
  return useQuery({
    queryKey: [...CHAVE, 'padrao'],
    enabled: ativo,
    queryFn: async () => lerPrecoPadrao(await chamar({ acao: 'padrao' })),
  });
}

/** Troca o preço padrão: vale para toda Revenda sem preço próprio, da próxima fatura. */
export function useDefinirAtacadoPadrao() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async (a: { centavos: number; nota?: string }) => {
      const r = await chamar({ acao: 'definir_atacado_padrao', ...a });
      return { mudou: r.mudou === true, seguem: inteiro(r.seguem) ?? 0, pendentes: inteiro(r.pendentes) ?? 0 };
    },
    onSuccess: invalidar,
  });
}

export function useCriarAssinatura(revendaId: string) {
  const invalidar = useInvalidar();
  return useMutation({ mutationFn: () => chamar({ acao: 'criar_assinatura', revenda_id: revendaId }), onSuccess: invalidar });
}

export function useSincronizarCobranca(revendaId: string) {
  const invalidar = useInvalidar();
  return useMutation({ mutationFn: () => chamar({ acao: 'sincronizar', revenda_id: revendaId }), onSuccess: invalidar });
}

/** A própria Revenda: abre o portal do Stripe (cadastrar ou trocar o cartão). */
export function useAbrirPortal() {
  return useMutation({
    mutationFn: async () => {
      const r = await chamar({ acao: 'portal' });
      const url = typeof r.url === 'string' && /^https:\/\//.test(r.url) ? r.url : null;
      if (!url) throw new Error('Não foi possível abrir o portal agora. Tente de novo.');
      return url;
    },
  });
}

/** A própria Revenda: cobra agora a fatura em aberto, no cartão cadastrado. */
export function usePagarPendente() {
  const invalidar = useInvalidar();
  return useMutation({
    mutationFn: async () => {
      const r = await chamar({ acao: 'pagar_pendente' });
      return { pagas: inteiro(r.pagas) ?? 0, recusadas: inteiro(r.recusadas) ?? 0 };
    },
    onSuccess: invalidar,
  });
}

/** O PDF da nota de uma fatura (link de 2 minutos). Superadmin passa a Revenda. */
export function useAbrirNota(revendaId?: string | null) {
  return useMutation({
    mutationFn: async (fatura: string) => {
      const r = await chamar({ acao: 'nota_pdf', fatura, ...(revendaId ? { revenda_id: revendaId } : {}) });
      const url = https(r.url);
      if (!url) throw new Error('Não foi possível abrir o PDF da nota agora. Tente de novo.');
      return url;
    },
  });
}

// -------------------------------------------------------- dados fiscais

const argumento = (revendaId?: string | null) => (revendaId ? { p_revenda: revendaId } : { p_revenda: null });

export function useDadosFiscaisDaRevenda(revendaId?: string | null, ativo = true) {
  return useQuery({
    queryKey: [...CHAVE, 'fiscais', quem(revendaId)],
    enabled: ativo,
    queryFn: async (): Promise<{ existe: boolean; form: FormularioDadosFiscais; linha: DadosFiscais | null }> => {
      const { data, error } = await supabase.rpc('revenda_dados_fiscais_ler' as never, argumento(revendaId) as never);
      if (error) throw error;
      const linha = (data ?? null) as DadosFiscais | null;
      return { existe: !!linha, form: formularioDaLinha(linha), linha };
    },
  });
}

export function useSalvarDadosFiscaisDaRevenda(revendaId?: string | null) {
  const invalidar = useInvalidar();
  return useMutation({
    // Devolve a linha relida. CNPJ: antes de reler, a função dados-fiscais-receita
    // consulta a cidade na Receita (falha aqui não desfaz o salvar).
    mutationFn: async (form: FormularioDadosFiscais): Promise<DadosFiscais | null> => {
      const dados = normalizarDadosFiscais('', form) as Record<string, unknown>;
      delete dados.tenant_id;
      const { error } = await supabase.rpc('revenda_salvar_dados_fiscais' as never, { ...argumento(revendaId), p_dados: dados } as never);
      if (error) throw error;
      if (form.person_type === 'cnpj') {
        await supabase.functions
          .invoke('dados-fiscais-receita', { body: { revenda: true, ...(revendaId ? { revenda_id: revendaId } : {}) } })
          .catch(() => null);
      }
      const { data } = await supabase.rpc('revenda_dados_fiscais_ler' as never, argumento(revendaId) as never);
      return (data ?? null) as DadosFiscais | null;
    },
    onSuccess: invalidar,
  });
}
