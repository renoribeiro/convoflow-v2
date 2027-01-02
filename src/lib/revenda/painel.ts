/**
 * Os dados do painel da Revenda (fase F6) e as ações dele.
 *
 * Tudo vem das funções do banco da migração 20261128000002, que decidem o
 * alcance pela mesma regra (minha_revenda_id / revenda_child_conta_ids): o
 * login de Revenda só alcança a própria Revenda; o Superadmin passa
 * `revendaId` e alcança qualquer uma. Nada aqui lê tabela de dado de Conta.
 *
 *   revenda_painel        resumo: pagamento (só leitura) e quantas Contas
 *   revenda_contas        a lista de Contas de cliente
 *   revenda_conta_dados   nome e dados fiscais de uma Conta (janela Editar)
 *   revenda_editar_conta  grava nome e dados fiscais
 *   revenda_suspender_conta  suspende e reativa
 *   revenda_logins / revenda_definir_login  a equipe da Revenda
 *   função revenda-painel  criar Conta (e convidar o Gerente) e convidar login;
 *                          F7: reenviar o convite e trocar o email do Gerente
 *   revenda_trocas_pendentes  F7: a troca de email esperando confirmação
 *
 * As leituras não confiam na resposta: o que não tem a forma certa some.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import type { MarcaGravada } from '@/components/admin/marcas/EditorDeMarca';
import type { FormularioDadosFiscais } from '@/lib/billing/dadosFiscais';
import { formularioDaLinha, normalizarDadosFiscais, type DadosFiscais } from '@/lib/billing/dadosFiscais';

export type SituacaoDaConta = 'ativa' | 'suspensa' | 'bloqueada';

export interface ContaDoCliente {
  id: string;
  nome: string;
  situacao: SituacaoDaConta;
  lojas: number;
  criadaEm: string | null;
  suspensaEm: string | null;
  gerenteEmail: string | null;
  /** 'pending' = o convite ainda não foi aceito. */
  gerenteStatus: string | null;
}

export interface PainelDaRevenda {
  revendaId: string;
  nome: string;
  emAtraso: boolean;
  emAtrasoDesde: string | null;
  diasDeAtraso: number | null;
  bloqueiaEm: string | null;
  bloqueando: boolean;
  contasTotal: number;
  /** Não suspensas pela Revenda: o número que a cobrança da Revenda conta (F4). */
  contasAtivas: number;
  contasSuspensas: number;
}

export interface LoginDaRevenda {
  perfilId: string;
  nome: string | null;
  email: string;
  status: 'active' | 'suspended' | 'pending';
  criadoEm: string | null;
  souEu: boolean;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const texto = (v: unknown, max = 200): string | null =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;
const inteiro = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
const linhas = (raw: unknown): Record<string, unknown>[] =>
  Array.isArray(raw) ? raw.filter((l): l is Record<string, unknown> => !!l && typeof l === 'object') : [];

export function lerContas(raw: unknown): ContaDoCliente[] {
  return linhas(raw)
    .filter((l) => typeof l.conta_id === 'string' && UUID.test(l.conta_id))
    .map((l) => ({
      id: l.conta_id as string,
      nome: texto(l.nome, 80) ?? 'Conta sem nome',
      situacao: l.situacao === 'suspensa' || l.situacao === 'bloqueada' ? l.situacao : 'ativa',
      lojas: inteiro(l.lojas),
      criadaEm: texto(l.criada_em, 40),
      suspensaEm: texto(l.suspensa_em, 40),
      gerenteEmail: texto(l.gerente_email, 254),
      gerenteStatus: texto(l.gerente_status, 20),
    }));
}

export function lerPainel(raw: unknown): PainelDaRevenda | null {
  const l = linhas(raw)[0];
  if (!l || typeof l.revenda_id !== 'string' || !UUID.test(l.revenda_id)) return null;
  const emAtraso = l.pagamento_situacao === 'em_atraso';
  return {
    revendaId: l.revenda_id,
    nome: texto(l.nome, 80) ?? 'Revenda',
    emAtraso,
    emAtrasoDesde: emAtraso ? texto(l.em_atraso_desde, 10) : null,
    diasDeAtraso: emAtraso && typeof l.dias_de_atraso === 'number' ? l.dias_de_atraso : null,
    bloqueiaEm: emAtraso ? texto(l.bloqueia_em, 10) : null,
    bloqueando: l.bloqueando === true,
    contasTotal: inteiro(l.contas_total),
    contasAtivas: inteiro(l.contas_ativas),
    contasSuspensas: inteiro(l.contas_suspensas),
  };
}

export function lerLogins(raw: unknown): LoginDaRevenda[] {
  return linhas(raw)
    .filter((l) => typeof l.perfil_id === 'string' && UUID.test(l.perfil_id) && typeof l.email === 'string')
    .map((l) => ({
      perfilId: l.perfil_id as string,
      nome: texto(l.nome, 120),
      email: (l.email as string).slice(0, 254),
      status: l.status === 'active' || l.status === 'suspended' ? l.status : 'pending',
      criadoEm: texto(l.criado_em, 40),
      souEu: l.sou_eu === true,
    }));
}

/** Rótulo e cor do selo de cada situação (StatusBadge). */
export const SITUACAO_DA_CONTA: Record<SituacaoDaConta, { rotulo: string; tom: 'success' | 'warning' | 'danger'; explica: string }> = {
  ativa: { rotulo: 'Ativa', tom: 'success', explica: 'O cliente usa o sistema normalmente.' },
  suspensa: {
    rotulo: 'Suspensa pela revenda',
    tom: 'warning',
    explica: 'Você suspendeu esta Conta. O cliente vê a tela de acesso suspenso com a sua marca até você reativar.',
  },
  bloqueada: {
    rotulo: 'Bloqueada por atraso',
    tom: 'danger',
    explica: 'O pagamento da sua Revenda passou da tolerância de 7 dias. Todas as Contas voltam quando o pagamento for registrado.',
  },
};

/** "28/11/2026" a partir de um ISO; vazio quando não há data. */
export function dataCurta(iso: string | null | undefined): string {
  if (!iso) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** A frase do quadro de pagamento da Revenda (só leitura). */
export function fraseDoPagamento(p: PainelDaRevenda): string {
  if (!p.emAtraso) return 'Pagamento em dia. Suas Contas de cliente funcionam normalmente.';
  if (p.bloqueando) {
    return `Pagamento em atraso desde ${dataCurta(p.emAtrasoDesde)}: passou da tolerância de 7 dias e as Contas dos seus clientes estão bloqueadas. Elas voltam assim que o pagamento for registrado.`;
  }
  return `Pagamento em atraso desde ${dataCurta(p.emAtrasoDesde)} (dia ${p.diasDeAtraso ?? 0} de 7). Suas Contas funcionam até a tolerância; se o pagamento não for registrado, elas são bloqueadas em ${dataCurta(p.bloqueiaEm)}.`;
}

/** Erro do banco ou da função para uma frase da tela. */
export function mensagemDoErroDoPainel(erro: unknown): string {
  const e = erro as { message?: string; code?: string; context?: unknown } | null;
  const msg = typeof e?.message === 'string' ? e.message.trim() : '';
  if (e?.code === '42501') return msg || 'Sem permissão para isto.';
  if (msg && /^[A-ZÀ-Ú]/.test(msg) && !/fetch|network|edge function|non-2xx/i.test(msg)) return msg;
  return 'Não deu certo agora. Tente de novo em alguns minutos.';
}

// ------------------------------------------------------------------ consultas
const CHAVE = ['revendas', 'painel'] as const;
const quem = (revendaId?: string | null) => revendaId ?? 'minha';
const argumento = (revendaId?: string | null) => (revendaId ? { p_revenda: revendaId } : {});

export function usePainelDaRevenda(revendaId?: string | null) {
  return useQuery({
    queryKey: [...CHAVE, 'resumo', quem(revendaId)],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('revenda_painel' as never, argumento(revendaId) as never);
      if (error) throw error;
      return lerPainel(data);
    },
  });
}

export function useContasDaRevenda(revendaId?: string | null) {
  return useQuery({
    queryKey: [...CHAVE, 'contas', quem(revendaId)],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('revenda_contas' as never, argumento(revendaId) as never);
      if (error) throw error;
      return lerContas(data);
    },
  });
}

export function useLoginsDaRevenda(revendaId?: string | null, ativo = true) {
  return useQuery({
    queryKey: [...CHAVE, 'logins', quem(revendaId)],
    enabled: ativo,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('revenda_logins' as never, argumento(revendaId) as never);
      if (error) throw error;
      return lerLogins(data);
    },
  });
}

/** Nome e dados fiscais de uma Conta, já no formato do formulário. */
export function useDadosDaConta(contaId: string | null) {
  return useQuery({
    queryKey: [...CHAVE, 'conta', contaId],
    enabled: !!contaId,
    queryFn: async (): Promise<{ nome: string; fiscais: FormularioDadosFiscais }> => {
      const { data, error } = await supabase.rpc('revenda_conta_dados' as never, { p_conta: contaId } as never);
      if (error) throw error;
      const d = (data ?? {}) as { nome?: unknown; dados_fiscais?: unknown };
      return {
        nome: texto(d.nome, 80) ?? '',
        fiscais: formularioDaLinha((d.dados_fiscais ?? null) as DadosFiscais | null),
      };
    },
  });
}

/** A Revenda logada e a marca dela (para as abas Marca e Domínios). */
export function useMarcaDaRevendaLogada(revendaId: string | null) {
  return useQuery({
    queryKey: [...CHAVE, 'marca', revendaId],
    enabled: !!revendaId,
    queryFn: async (): Promise<MarcaGravada | null> => {
      const { data, error } = await supabase
        .from('marcas' as never)
        .select('id, nome, logo_path, logo_escuro_path, icone_path, cor_primaria, cor_secundaria, email_suporte, whatsapp_suporte, site_url, termos_url, ativa, marca_dominios(dominio, situacao)')
        .eq('revenda_id', revendaId as string)
        .maybeSingle();
      if (error) throw error;
      const m = data as unknown as (Omit<MarcaGravada, 'dominios' | 'whatsapp_suporte' | 'site_url' | 'termos_url'> & {
        whatsapp_suporte: string | null;
        site_url: string | null;
        termos_url: string | null;
        marca_dominios: Array<{ dominio: string; situacao: string }> | null;
      }) | null;
      if (!m) return null;
      return {
        id: m.id,
        nome: m.nome,
        logo_path: m.logo_path,
        logo_escuro_path: m.logo_escuro_path,
        icone_path: m.icone_path,
        cor_primaria: m.cor_primaria,
        cor_secundaria: m.cor_secundaria,
        email_suporte: m.email_suporte,
        whatsapp_suporte: m.whatsapp_suporte ?? '',
        site_url: m.site_url ?? '',
        termos_url: m.termos_url ?? '',
        ativa: m.ativa,
        dominios: [...(m.marca_dominios ?? [])].sort((a, b) => a.dominio.localeCompare(b.dominio)),
      };
    },
  });
}

/** O servidor já tem a chave do Vercel? Sem ela, domínio novo fica pendente. */
export function useServidorDeDominios(ativo: boolean) {
  return useQuery({
    queryKey: [...CHAVE, 'servidor-de-dominios'],
    enabled: ativo,
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.functions.invoke('dominio-da-marca', { body: { acao: 'estado' } });
      if (error) throw error;
      return (data as { vercel_pronto?: boolean } | null)?.vercel_pronto === true;
    },
  });
}

// ------------------------------------------------------------------- ações
function useInvalidarPainel() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['revendas'] });
}

/** A função do servidor devolve { error: { message } } com status de erro. */
async function chamarFuncao(corpo: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke('revenda-painel', { body: corpo });
  if (error) {
    // A frase do servidor vem no corpo da resposta de erro.
    const resposta = (error as { context?: Response }).context;
    if (resposta && typeof resposta.json === 'function') {
      const corpoDoErro = (await resposta.json().catch(() => null)) as { error?: { message?: string } } | null;
      if (corpoDoErro?.error?.message) throw new Error(corpoDoErro.error.message);
    }
    throw error;
  }
  return data as Record<string, unknown>;
}

export interface NovaConta {
  nome: string;
  gerente: { email: string; nome: string; sobrenome: string };
  fiscais: FormularioDadosFiscais;
}

export function useCriarConta(revendaId?: string | null) {
  const invalidar = useInvalidarPainel();
  return useMutation({
    mutationFn: (n: NovaConta) => {
      const dados = normalizarDadosFiscais('', n.fiscais) as Record<string, unknown>;
      delete dados.tenant_id;
      return chamarFuncao({
        acao: 'criar_conta',
        ...(revendaId ? { revenda_id: revendaId } : {}),
        nome: n.nome,
        gerente: n.gerente,
        dados_fiscais: dados,
      });
    },
    onSuccess: invalidar,
  });
}

export function useEditarConta() {
  const invalidar = useInvalidarPainel();
  return useMutation({
    mutationFn: async (a: { contaId: string; nome: string; fiscais?: FormularioDadosFiscais }) => {
      let dados: Record<string, unknown> | null = null;
      if (a.fiscais) {
        dados = normalizarDadosFiscais(a.contaId, a.fiscais) as Record<string, unknown>;
        delete dados.tenant_id;
      }
      const { error } = await supabase.rpc('revenda_editar_conta' as never, {
        p_conta: a.contaId, p_nome: a.nome, p_dados_fiscais: dados,
      } as never);
      if (error) throw error;
    },
    onSuccess: invalidar,
  });
}

export function useSuspenderConta() {
  const invalidar = useInvalidarPainel();
  return useMutation({
    mutationFn: async (a: { contaId: string; suspender: boolean }) => {
      const { error } = await supabase.rpc('revenda_suspender_conta' as never, {
        p_conta: a.contaId, p_suspender: a.suspender,
      } as never);
      if (error) throw error;
    },
    onSuccess: invalidar,
  });
}

export function useConvidarLogin(revendaId?: string | null) {
  const invalidar = useInvalidarPainel();
  return useMutation({
    mutationFn: (p: { email: string; nome: string; sobrenome: string }) =>
      chamarFuncao({ acao: 'convidar_login', ...(revendaId ? { revenda_id: revendaId } : {}), ...p }),
    onSuccess: invalidar,
  });
}

export function useDefinirLogin() {
  const invalidar = useInvalidarPainel();
  return useMutation({
    mutationFn: async (a: { perfilId: string; ativo: boolean }) => {
      const { error } = await supabase.rpc('revenda_definir_login' as never, { p_perfil: a.perfilId, p_ativo: a.ativo } as never);
      if (error) throw error;
    },
    onSuccess: invalidar,
  });
}

// ------------------------------------------------- F7: convite e troca de email
export interface TrocaPendente {
  contaId: string;
  emailNovo: string;
  faltaNovo: boolean;
  faltaAtual: boolean;
  expiraEm: string | null;
}

export function lerTrocas(raw: unknown): TrocaPendente[] {
  return linhas(raw)
    .filter((l) => typeof l.conta_id === 'string' && UUID.test(l.conta_id) && typeof l.email_novo === 'string')
    .map((l) => ({
      contaId: l.conta_id as string,
      emailNovo: (l.email_novo as string).slice(0, 254),
      faltaNovo: l.falta_novo !== false,
      faltaAtual: l.falta_atual !== false,
      expiraEm: texto(l.expira_em, 40),
    }));
}

/** O que falta numa troca pendente, em uma frase. */
export function fraseDaTroca(t: TrocaPendente): string {
  const falta = t.faltaNovo && t.faltaAtual
    ? 'falta a confirmação nos dois emails'
    : t.faltaNovo ? 'falta a confirmação no email novo' : 'falta o Gerente de hoje confirmar';
  return `Troca para ${t.emailNovo} esperando: ${falta}.`;
}

export function useTrocasPendentes(revendaId?: string | null) {
  return useQuery({
    queryKey: [...CHAVE, 'trocas', quem(revendaId)],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('revenda_trocas_pendentes' as never, argumento(revendaId) as never);
      if (error) throw error;
      return lerTrocas(data);
    },
  });
}

export function useReenviarConvite(revendaId?: string | null) {
  const invalidar = useInvalidarPainel();
  return useMutation({
    mutationFn: (contaId: string) =>
      chamarFuncao({ acao: 'reenviar_convite', conta_id: contaId, ...(revendaId ? { revenda_id: revendaId } : {}) }),
    onSuccess: invalidar,
  });
}

export function useTrocarEmailDoGerente(revendaId?: string | null) {
  const invalidar = useInvalidarPainel();
  return useMutation({
    mutationFn: (a: { contaId: string; email: string }) =>
      chamarFuncao({ acao: 'trocar_email_gerente', conta_id: a.contaId, email: a.email, ...(revendaId ? { revenda_id: revendaId } : {}) }),
    onSuccess: invalidar,
  });
}

/** O clique no link da troca (página /confirmar-email, sem login). */
export async function confirmarTrocaDeEmail(codigo: string): Promise<'trocado' | 'falta_outro'> {
  const r = await chamarFuncao({ acao: 'confirmar_email', codigo });
  return r?.situacao === 'trocado' ? 'trocado' : 'falta_outro';
}
