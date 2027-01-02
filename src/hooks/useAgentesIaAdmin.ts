/**
 * Admin › Ajustes de IA. Só o superadmin: cada função do banco confere, e a
 * chave do Vercel nunca chega ao navegador (a função agentes-ia-admin só diz
 * se ela existe).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Json } from '@/integrations/supabase/types';
import { mensagemDaEdgeFunction } from '@/lib/edgeFunctionError';
import { motivoDoErro } from '@/lib/errors/mensagemDoErro';

export type Gasto = 'repassar' | 'absorver';

export type MotivoDoComplemento = 'teste_gratis' | 'pago' | 'ate_fim_do_ciclo' | 'manual' | 'desligado' | 'sem_conta';

export interface PlataformaDaIa {
  ia_ligada: boolean;
  modelo_conversa: string;
  modelo_apoio: string;
  preco_mensal_centavos: number | null;
  cotacao_dolar: number;
  /** O preço já existe no Stripe: a Conta que paga consegue ligar. */
  preco_no_stripe?: boolean;
}
export interface LojaDaIa {
  id: string;
  nome: string;
  liberada: boolean;
  teto_centavos: number | null;
  gasto_mes_centavos: number;
  agentes: number;
  ligados: number;
}
export interface ContaDaIa {
  id: string;
  nome: string;
  /** A Revenda que paga por esta Conta, ou null. */
  revenda?: string | null;
  /** Liberado sem cobrança (só Conta que não paga assinatura). */
  complemento_ligado: boolean;
  /** public.agentes_ia_complemento_estado */
  complemento: MotivoDoComplemento;
  /** Desligado, mas funciona até aqui. */
  ate: string | null;
  /** A assinatura que cobra, ou null: Conta sem assinatura. */
  assinatura: 'active' | 'trialing' | 'past_due' | null;
  gasto: Gasto;
  lojas: LojaDaIa[];
}
export interface AjustesDaIa {
  plataforma: PlataformaDaIa;
  contas: ContaDaIa[];
}
export interface GastoDaLoja {
  conta_id: string;
  conta: string | null;
  loja_id: string;
  loja: string | null;
  gasto: string;
  chamadas: number;
  tokens_entrada: number;
  tokens_saida: number;
  custo_centavos: number;
  /** absorvido, mes_aberto, a_lancar, lancada, paga ou nao_cobrada. */
  cobranca: string;
  cobranca_motivo: string | null;
}

const FUNCAO = 'agentes-ia-admin';
const CHAVE = ['agentes-ia-admin'] as const;

async function chamar<T>(body: Record<string, unknown>, fallback: string, funcao = FUNCAO): Promise<T> {
  const { data, error } = await supabase.functions.invoke(funcao, { body });
  if (error) throw new Error(await mensagemDaEdgeFunction(error, fallback, { soDoServidor: true }));
  const r = data as { ok?: boolean; error?: string } | null;
  if (!r?.ok) throw new Error(r?.error || fallback);
  return data as T;
}

const avisar = (titulo: string) => (e: unknown) => {
  toast.error(titulo, { description: e instanceof Error && !('code' in e) && e.message ? e.message : motivoDoErro(e) });
};

export function useAjustesDaIa() {
  return useQuery({
    queryKey: CHAVE,
    staleTime: 0,
    queryFn: async (): Promise<AjustesDaIa> => {
      const { data, error } = await supabase.rpc('agentes_ia_admin_ler');
      if (error) throw error;
      return data as unknown as AjustesDaIa;
    },
  });
}

/** A chave do Vercel já está no servidor? Erro conta como "não". */
export function useChaveDaIa() {
  return useQuery({
    queryKey: [...CHAVE, 'chave'],
    staleTime: 0,
    queryFn: async () => (await chamar<{ chave?: boolean }>({ acao: 'situacao' }, 'Não foi possível ver se a chave existe.')).chave === true,
  });
}

export function useGastosDaIa(mes: string) {
  return useQuery({
    queryKey: [...CHAVE, 'gastos', mes],
    queryFn: async (): Promise<GastoDaLoja[]> => {
      const { data, error } = await supabase.rpc('agentes_ia_admin_gastos', { p_mes: mes });
      if (error) throw error;
      return (data ?? []) as GastoDaLoja[];
    },
  });
}

export function useGravarAjustesDaIa() {
  const qc = useQueryClient();
  const atualizar = () => qc.invalidateQueries({ queryKey: CHAVE });

  const ligar = useMutation({
    mutationFn: () => chamar({ acao: 'ligar' }, 'Não foi possível ligar a IA agora. Tente de novo em instantes.'),
    onSuccess: () => toast.success('IA ligada. Os dois modelos responderam ao teste.'),
    onError: avisar('A IA não ligou'),
    onSettled: atualizar,
  });

  const desligar = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('agentes_ia_admin_salvar_plataforma', { p_dados: { ia_ligada: false } });
      if (error) throw error;
    },
    onSuccess: () => toast.success('IA desligada. Nenhum agente responde mais.'),
    onError: avisar('A IA não desligou'),
    onSettled: atualizar,
  });

  /**
   * Modelo novo com a IA ligada: desliga, troca e testa de novo antes de
   * religar. Se o modelo novo não responder, a IA fica desligada e a tela diz.
   */
  const salvarPlataforma = useMutation({
    mutationFn: async ({ dados, religar }: { dados: Partial<PlataformaDaIa>; religar: boolean }) => {
      const p_dados = (religar ? { ...dados, ia_ligada: false } : dados) as unknown as NonNullable<Json>;
      const { error } = await supabase.rpc('agentes_ia_admin_salvar_plataforma', { p_dados });
      if (error) throw error;
      if (!religar) return 'Ajustes salvos.';
      try {
        await chamar({ acao: 'ligar' }, 'O modelo novo não respondeu.');
      } catch (e) {
        throw new Error(`O modelo foi trocado, mas a IA ficou desligada. ${e instanceof Error ? e.message : ''}`.trim());
      }
      return 'Ajustes salvos. O modelo novo respondeu ao teste.';
    },
    onSuccess: (frase) => toast.success(frase),
    onError: avisar('Confira os ajustes'),
    onSettled: atualizar,
  });

  /** Cria o preço no Stripe. null tira o preço. */
  const salvarPreco = useMutation({
    mutationFn: (centavos: number | null) =>
      chamar({ acao: 'salvar_preco', preco_centavos: centavos }, 'O preço não foi salvo. Tente de novo em instantes.'),
    onSuccess: (_r, centavos) => toast.success(centavos === null ? 'Preço tirado.' : 'Preço salvo.'),
    onError: avisar('O preço não foi salvo'),
    onSettled: atualizar,
  });

  /** Conta que paga: o complemento entra ou sai da assinatura dela. */
  const mudarComplemento = useMutation({
    mutationFn: ({ conta, ligar }: { conta: string; ligar: boolean }) =>
      chamar({ conta_id: conta, ligar }, 'Não foi possível mudar o complemento agora. Tente de novo.', 'agentes-ia-complemento'),
    onSuccess: (_r, { ligar }) => toast.success(ligar ? 'Complemento ligado na assinatura da Conta.' : 'Complemento desligado.'),
    onError: avisar('O complemento não mudou'),
    onSettled: atualizar,
  });

  const salvarConta = useMutation({
    mutationFn: async (c: Pick<ContaDaIa, 'id' | 'complemento_ligado' | 'gasto'>) => {
      const { error } = await supabase.rpc('agentes_ia_admin_salvar_conta', {
        p_conta: c.id,
        p_complemento: c.complemento_ligado,
        p_gasto: c.gasto,
      });
      if (error) throw error;
    },
    onSuccess: () => toast.success('Conta salva.'),
    onError: avisar('Não foi possível salvar a Conta'),
    onSettled: atualizar,
  });

  const salvarLoja = useMutation({
    mutationFn: async (l: Pick<LojaDaIa, 'id' | 'liberada' | 'teto_centavos'>) => {
      const { error } = await supabase.rpc('agentes_ia_admin_salvar_loja', {
        p_loja: l.id,
        p_liberada: l.liberada,
        // Sem limite decidido: 0, que o banco guarda como vazio.
        p_teto_centavos: l.teto_centavos ?? 0,
      });
      if (error) throw error;
    },
    onSuccess: () => toast.success('Loja salva.'),
    onError: avisar('Não foi possível salvar a Loja'),
    onSettled: atualizar,
  });

  return { ligar, desligar, salvarPlataforma, salvarPreco, mudarComplemento, salvarConta, salvarLoja };
}
