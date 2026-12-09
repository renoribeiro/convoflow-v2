/**
 * Dados da página Agentes de IA: os agentes da Loja, o que cada um sabe, os
 * números e as sequências de follow up da Loja, e as gravações.
 *
 * Quem decide o que cada um pode é o banco (agentes_ia_alcance nas políticas,
 * gatilhos ab_agentes_ia_*): Gerente e Gestor gravam, Atendente só lê. Arquivo
 * entra e sai só pela função agentes-ia-arquivos, que lê o texto no servidor e
 * guarda o original no depósito privado da Loja; apagar o agente também passa
 * por ela, para os arquivos irem junto.
 *
 * Fase 1: nada aqui liga o agente. A coluna `ligado` nem é gravável pelo
 * navegador.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Json, Tables } from '@/integrations/supabase/types';
import { mensagemDaEdgeFunction } from '@/lib/edgeFunctionError';
import { motivoDoErro } from '@/lib/errors/mensagemDoErro';
import type { DadosFollowup, DadosOnde, DadosQuem } from '@/lib/agentesIa/passos';

export type AgenteIa = Tables<'agentes_ia'>;
export type ConhecimentoIa = Tables<'agentes_ia_conhecimento'>;

export interface NumeroDaLoja {
  id: string;
  name: string;
  phone_number: string | null;
}

export interface SequenciaDaLoja {
  id: string;
  name: string;
  is_active: boolean;
}

const FUNCAO = 'agentes-ia-arquivos';

export const CHAVES = {
  agentes: (tenantId: string | null | undefined) => ['agentes-ia', tenantId] as const,
  conhecimento: (agenteId: string | null | undefined) => ['agentes-ia-conhecimento', agenteId] as const,
  numeros: (tenantId: string | null | undefined) => ['agentes-ia-numeros', tenantId] as const,
  sequencias: (tenantId: string | null | undefined) => ['agentes-ia-sequencias', tenantId] as const,
};

export function useAgentesDaLoja(tenantId: string | null | undefined, ativo = true) {
  return useQuery({
    queryKey: CHAVES.agentes(tenantId),
    enabled: ativo && !!tenantId,
    queryFn: async (): Promise<AgenteIa[]> => {
      const { data, error } = await supabase
        .from('agentes_ia')
        .select('*')
        .eq('tenant_id', tenantId as string)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
}

export function useConhecimentoDoAgente(agenteId: string | null | undefined) {
  return useQuery({
    queryKey: CHAVES.conhecimento(agenteId),
    enabled: !!agenteId,
    queryFn: async (): Promise<ConhecimentoIa[]> => {
      const { data, error } = await supabase
        .from('agentes_ia_conhecimento')
        .select('*')
        .eq('agente_id', agenteId as string)
        .order('created_at', { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** Os números da Loja, só nome e telefone (nada de credencial). */
export function useNumerosDaLoja(tenantId: string | null | undefined, ativo = true) {
  return useQuery({
    queryKey: CHAVES.numeros(tenantId),
    enabled: ativo && !!tenantId,
    queryFn: async (): Promise<NumeroDaLoja[]> => {
      const { data, error } = await supabase
        .from('whatsapp_instances')
        .select('id, name, phone_number')
        .eq('tenant_id', tenantId as string)
        .order('name', { ascending: true });
      if (error) throw error;
      return (data ?? []) as NumeroDaLoja[];
    },
  });
}

export function useSequenciasDaLoja(tenantId: string | null | undefined, ativo = true) {
  return useQuery({
    queryKey: CHAVES.sequencias(tenantId),
    enabled: ativo && !!tenantId,
    queryFn: async (): Promise<SequenciaDaLoja[]> => {
      const { data, error } = await supabase
        .from('followup_sequences')
        .select('id, name, is_active')
        .eq('tenant_id', tenantId as string)
        .order('name', { ascending: true });
      if (error) throw error;
      return (data ?? []) as SequenciaDaLoja[];
    },
  });
}

/**
 * A frase do aviso: a função já escreve em pt-BR (Error sem código); o banco
 * manda código (42501, CF422...) e passa por motivoDoErro.
 */
const textoDoErro = (erro: unknown): string =>
  erro instanceof Error && !('code' in erro) && erro.message ? erro.message : motivoDoErro(erro);

const avisarErro = (titulo: string) => (erro: unknown) => {
  toast.error(titulo, { description: textoDoErro(erro) });
};

/** Lê a resposta da função; erro vira a frase em pt-BR que ela escreveu. */
async function chamarFuncao<T>(corpo: FormData | Record<string, unknown>, fallback: string): Promise<T> {
  const { data, error } = await supabase.functions.invoke(FUNCAO, { body: corpo });
  if (error) throw new Error(await mensagemDaEdgeFunction(error, fallback, { soDoServidor: true }));
  const r = data as { ok?: boolean; error?: string } | null;
  if (!r?.ok) throw new Error(r?.error || fallback);
  return data as T;
}

export function useGravarAgentes(tenantId: string | null | undefined) {
  const qc = useQueryClient();
  const atualizarLista = () => qc.invalidateQueries({ queryKey: CHAVES.agentes(tenantId) });

  const criar = useMutation({
    mutationFn: async (dados: DadosQuem): Promise<AgenteIa> => {
      const { data, error } = await supabase
        .from('agentes_ia')
        .insert({ tenant_id: tenantId as string, nome: dados.nome, funcao: dados.funcao, tom: dados.tom })
        .select('*')
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success('Agente criado. Ele fica desligado até a IA ser escolhida.');
      atualizarLista();
    },
    onError: avisarErro('Não foi possível criar o agente'),
  });

  const salvarQuem = useMutation({
    mutationFn: async ({ id, dados }: { id: string; dados: DadosQuem }) => {
      const { error } = await supabase.from('agentes_ia').update({ nome: dados.nome, funcao: dados.funcao, tom: dados.tom }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Salvo.');
      atualizarLista();
    },
    onError: avisarErro('Não foi possível salvar'),
  });

  const salvarOnde = useMutation({
    mutationFn: async ({ id, dados }: { id: string; dados: DadosOnde }) => {
      const { error } = await supabase
        .from('agentes_ia')
        .update({
          instancias: dados.instancias,
          horario: dados.horario as unknown as NonNullable<Json>,
          passagem: dados.passagem as unknown as NonNullable<Json>,
        })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Salvo. Vale quando o agente for ligado.');
      atualizarLista();
    },
    onError: avisarErro('Não foi possível salvar'),
  });

  const salvarFollowup = useMutation({
    mutationFn: async ({ id, dados }: { id: string; dados: DadosFollowup }) => {
      const { error } = await supabase
        .from('agentes_ia')
        .update({ followup_ligado: dados.ligado, followup_sequencia_id: dados.ligado ? dados.sequenciaId : null })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Salvo. Vale quando o agente for ligado.');
      atualizarLista();
    },
    onError: avisarErro('Não foi possível salvar'),
  });

  const apagar = useMutation({
    mutationFn: (agenteId: string) =>
      chamarFuncao<{ ok: true }>({ acao: 'apagar_agente', agente_id: agenteId }, 'Não foi possível apagar o agente. Tente de novo.'),
    onSuccess: () => {
      toast.success('Agente apagado, com tudo o que ele sabia.');
      atualizarLista();
    },
    onError: avisarErro('Não foi possível apagar o agente'),
  });

  return { criar, salvarQuem, salvarOnde, salvarFollowup, apagar };
}

export function useGravarConhecimento(agenteId: string, tenantId: string) {
  const qc = useQueryClient();
  const atualizar = () => qc.invalidateQueries({ queryKey: CHAVES.conhecimento(agenteId) });

  const adicionar = useMutation({
    mutationFn: async (item: { tipo: 'texto' | 'pergunta'; titulo: string | null; conteudo: string }) => {
      const { error } = await supabase.from('agentes_ia_conhecimento').insert({
        agente_id: agenteId,
        tenant_id: tenantId,
        tipo: item.tipo,
        titulo: item.titulo,
        conteudo: item.conteudo,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Adicionado ao que o agente sabe.');
      atualizar();
    },
    onError: avisarErro('Não foi possível adicionar'),
  });

  const editar = useMutation({
    mutationFn: async ({ id, titulo, conteudo }: { id: string; titulo: string | null; conteudo: string }) => {
      const { error } = await supabase.from('agentes_ia_conhecimento').update({ titulo, conteudo }).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Salvo.');
      atualizar();
    },
    onError: avisarErro('Não foi possível salvar'),
  });

  /** Texto e pergunta saem direto; arquivo sai pela função (leva o original junto). */
  const remover = useMutation({
    mutationFn: async (item: Pick<ConhecimentoIa, 'id' | 'tipo'>) => {
      if (item.tipo === 'arquivo') {
        await chamarFuncao({ acao: 'remover', conhecimento_id: item.id }, 'Não foi possível remover o arquivo. Tente de novo.');
        return;
      }
      const { error } = await supabase.from('agentes_ia_conhecimento').delete().eq('id', item.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Removido.');
      atualizar();
    },
    onError: avisarErro('Não foi possível remover'),
  });

  const enviarArquivo = useMutation({
    mutationFn: async (arquivo: File) => {
      const corpo = new FormData();
      corpo.append('acao', 'enviar');
      corpo.append('agente_id', agenteId);
      corpo.append('arquivo', arquivo, arquivo.name);
      return chamarFuncao<{ ok: true; item: ConhecimentoIa }>(corpo, 'Não foi possível ler o arquivo. Tente de novo.');
    },
    onSuccess: (r) => {
      toast.success(`Arquivo lido: ${r.item.arquivo_nome ?? 'arquivo'}.`);
      atualizar();
    },
    onError: avisarErro('O arquivo não entrou'),
  });

  return { adicionar, editar, remover, enviarArquivo };
}
