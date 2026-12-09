/**
 * Dados da página Agentes de IA: os agentes da Loja, o que cada um sabe, os
 * números e as sequências de follow up da Loja, e as gravações.
 *
 * Quem decide o que cada um pode é o banco (agentes_ia_alcance nas políticas,
 * gatilhos ab_agentes_ia_*): Gerente e Gestor gravam, Atendente só lê. Arquivo
 * entra e sai só pela função agentes-ia-arquivos, que lê o texto no servidor e
 * guarda o original no depósito privado da Loja; apagar o agente também passa
 * por ela, para os arquivos irem junto. O site da Loja é lido no servidor
 * (agentes-ia-site), só quando a pessoa clica.
 *
 * Ligar e desligar passam por agente_ia_ligar, que confere tudo no banco: a
 * coluna `ligado` não é gravável pelo navegador.
 */
import { useEffect, useRef } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Json, Tables } from '@/integrations/supabase/types';
import { mensagemDaEdgeFunction } from '@/lib/edgeFunctionError';
import { motivoDoErro } from '@/lib/errors/mensagemDoErro';
import { lerSituacao, type SituacaoDoAgente } from '@/lib/agentesIa/situacao';
import { estaLendo } from '@/lib/agentesIa/siteDaLoja';
import type { DadosFollowup, DadosOnde, DadosQuem } from '@/lib/agentesIa/passos';
import { lerAprendizado, type Aprendizado, type Periodo, type PessoaDaEquipe } from '@/lib/agentesIa/aprender';

export type AgenteIa = Tables<'agentes_ia'>;
export type SiteDaLoja = Tables<'agentes_ia_sites'>;

/** Sem o texto inteiro: um agente pode saber 200 páginas, e a lista só mostra o começo. */
const COLUNAS_DO_CONHECIMENTO =
  'id, agente_id, tenant_id, tipo, titulo, inicio, caracteres, arquivo_nome, arquivo_tipo, pagina_url, created_at' as const;
export type ConhecimentoIa = Pick<
  Tables<'agentes_ia_conhecimento'>,
  'id' | 'agente_id' | 'tenant_id' | 'tipo' | 'titulo' | 'inicio' | 'caracteres' | 'arquivo_nome' | 'arquivo_tipo' | 'pagina_url' | 'created_at'
>;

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
  aprendizado: (agenteId: string) => ['agentes-ia-aprendizado', agenteId] as const,
  equipe: (agenteId: string, meses: Periodo) => ['agentes-ia-equipe', agenteId, meses] as const,
  conhecimento: (agenteId: string | null | undefined) => ['agentes-ia-conhecimento', agenteId] as const,
  site: (agenteId: string) => ['agentes-ia-site', agenteId] as const,
  numeros: (tenantId: string | null | undefined) => ['agentes-ia-numeros', tenantId] as const,
  situacao: (agenteId: string | null | undefined) => ['agentes-ia-situacao', agenteId] as const,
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
        .select(COLUNAS_DO_CONHECIMENTO)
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
        // O Agente de IA não responde no Instagram.
        .or('provider.is.null,provider.neq.instagram')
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
async function chamarFuncao<T>(corpo: FormData | Record<string, unknown>, fallback: string, funcao = FUNCAO): Promise<T> {
  const { data, error } = await supabase.functions.invoke(funcao, { body: corpo });
  if (error) throw new Error(await mensagemDaEdgeFunction(error, fallback, { soDoServidor: true }));
  const r = data as { ok?: boolean; error?: string } | null;
  if (!r?.ok) throw new Error(r?.error || fallback);
  return data as T;
}

/** O que falta para o agente ligar. Lida de novo a cada abertura do passo. */
export function useSituacaoDoAgente(agenteId: string) {
  return useQuery({
    queryKey: CHAVES.situacao(agenteId),
    staleTime: 0,
    queryFn: async (): Promise<SituacaoDoAgente | null> => {
      const { data, error } = await supabase.rpc('agente_ia_situacao', { p_agente: agenteId });
      if (error) throw error;
      return lerSituacao(data);
    },
  });
}

export interface FalaDoTeste {
  de: 'cliente' | 'agente';
  texto: string;
}
export type RespostaDoTeste =
  | { ok: true; acao: 'responder'; texto: string }
  | { ok: true; acao: 'passar'; motivo: string; frase: string; texto: string; detalhe?: string };

/** A conversa de teste: o mesmo motor da conversa de verdade, sem cliente nenhum. */
export function useTestarAgente(agenteId: string) {
  return useMutation({
    mutationFn: (conversa: FalaDoTeste[]) =>
      chamarFuncao<RespostaDoTeste>({ agente_id: agenteId, conversa }, 'Não foi possível testar agora. Tente de novo em instantes.', 'agente-ia-teste'),
    onError: avisarErro('O teste não funcionou'),
  });
}

// ------------------------------------------------------- o site da Loja

/** A leitura do site. Enquanto lê, pergunta de novo a cada 3 segundos; quando termina, atualiza o que o agente sabe. */
export function useSiteDoAgente(agenteId: string) {
  const qc = useQueryClient();
  const consulta = useQuery({
    queryKey: CHAVES.site(agenteId),
    staleTime: 0,
    queryFn: async (): Promise<SiteDaLoja | null> => {
      const { data, error } = await supabase.from('agentes_ia_sites').select('*').eq('agente_id', agenteId).maybeSingle();
      if (error) throw error;
      return data;
    },
    refetchInterval: (q) => (estaLendo(q.state.data, Date.now()) ? 3000 : false),
  });
  const estado = consulta.data?.estado;
  const antes = useRef(estado);
  useEffect(() => {
    if (antes.current === 'lendo' && estado && estado !== 'lendo') qc.invalidateQueries({ queryKey: CHAVES.conhecimento(agenteId) });
    antes.current = estado;
  }, [estado, agenteId, qc]);
  return consulta;
}

export function useGravarSite(agenteId: string) {
  const qc = useQueryClient();
  const atualizar = () =>
    Promise.all([qc.invalidateQueries({ queryKey: CHAVES.site(agenteId) }), qc.invalidateQueries({ queryKey: CHAVES.conhecimento(agenteId) })]);

  const ler = useMutation({
    mutationFn: (endereco: string) =>
      chamarFuncao<{ ok: true }>({ acao: 'ler', agente_id: agenteId, endereco }, 'Não foi possível ler o site agora. Tente de novo em instantes.', 'agentes-ia-site'),
    onSuccess: atualizar,
    onError: avisarErro('O site não foi lido'),
  });

  const apagar = useMutation({
    mutationFn: () =>
      chamarFuncao<{ ok: true }>({ acao: 'apagar', agente_id: agenteId }, 'Não foi possível apagar agora. Tente de novo em instantes.', 'agentes-ia-site'),
    onSuccess: () => {
      toast.success('Removido. O agente esqueceu o que leu no site.');
      return atualizar();
    },
    onError: avisarErro('Não foi possível remover'),
  });

  return { ler, apagar };
}

// -------------------------------------------------- aprender com a equipe

/** Quem atende na Loja, e quanta conversa cada um tem no período. Só Gerente e Gestor. */
export function useEquipeDoAgente(agenteId: string, meses: Periodo) {
  return useQuery({
    queryKey: CHAVES.equipe(agenteId, meses),
    // Trocar o período não pisca a tela: a lista de antes fica até a nova chegar.
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<PessoaDaEquipe[]> => {
      const { data, error } = await supabase.rpc('agente_ia_equipe', { p_agente: agenteId, p_meses: meses });
      if (error) throw error;
      return data ?? [];
    },
  });
}

/** O que a Loja já aprovou para este agente. null = ainda não aprendeu nada. */
export function useAprendizado(agenteId: string, ativo = true) {
  return useQuery({
    queryKey: CHAVES.aprendizado(agenteId),
    enabled: ativo,
    queryFn: async (): Promise<{ estudoId: string; aprendizado: Aprendizado } | null> => {
      const { data, error } = await supabase
        .from('agentes_ia_estudos')
        .select('id, resultado')
        .eq('agente_id', agenteId)
        .eq('estado', 'aprovado')
        .maybeSingle();
      if (error) throw error;
      const aprendizado = lerAprendizado(data?.resultado);
      return data && aprendizado ? { estudoId: data.id, aprendizado } : null;
    },
  });
}

export interface EstudoPronto {
  estudo_id: string;
  resultado: Aprendizado;
  de_fora: number;
}

/**
 * O estudo das conversas no servidor. Devolve o rascunho: nada fica gravado até
 * aprovar. `aoTerminar` mora aqui, e não no mutate, para valer mesmo que a
 * pessoa troque de passo enquanto espera.
 */
export function useEstudar(agenteId: string, aoTerminar: (r: EstudoPronto) => void) {
  return useMutation({
    mutationFn: async ({ atendenteId, meses }: { atendenteId: string; meses: Periodo }): Promise<EstudoPronto> => {
      const r = await chamarFuncao<{ ok: true; estudo_id: string; resultado: unknown; de_fora: number }>(
        // O botão só abre com a caixa do aviso marcada; o servidor confere de novo.
        { agente_id: agenteId, atendente_id: atendenteId, meses, avisei: true },
        'Não foi possível estudar as conversas agora. Tente de novo em instantes.',
        'agente-ia-estudo',
      );
      const resultado = lerAprendizado(r.resultado);
      if (!resultado) throw new Error('O estudo voltou vazio. Tente de novo em instantes.');
      return { estudo_id: r.estudo_id, resultado, de_fora: r.de_fora ?? 0 };
    },
    onSuccess: aoTerminar,
    onError: avisarErro('O estudo não funcionou'),
  });
}

/** Aprova (ou corrige) o que o agente aprende. `aprendizado: null` apaga. */
export function useAprovarEstudo(agenteId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ estudoId, aprendizado }: { estudoId: string; aprendizado: Aprendizado | null }) => {
      const { error } = await supabase.rpc('agente_ia_aprovar_estudo', {
        p_estudo: estudoId,
        p_resultado: aprendizado as unknown as Json,
      });
      if (error) throw error;
      return aprendizado;
    },
    onSuccess: (aprendizado) => {
      toast.success(aprendizado ? 'Pronto. O agente já fala do jeito da sua equipe.' : 'Apagado. O agente esqueceu o que aprendeu com a equipe.');
      return qc.invalidateQueries({ queryKey: CHAVES.aprendizado(agenteId) });
    },
    onError: avisarErro('Não foi possível salvar'),
  });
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
      toast.success('Agente criado. Ele nasce desligado.');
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
          contatos: dados.contatos,
          site: dados.site,
          modo_sugestao: dados.modoSugestao,
        })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Salvo.');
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
      toast.success('Salvo.');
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

  const ligar = useMutation({
    mutationFn: async ({ id, ligado }: { id: string; ligado: boolean }) => {
      const { error } = await supabase.rpc('agente_ia_ligar', { p_agente: id, p_ligado: ligado });
      if (error) throw error;
      return ligado;
    },
    onSuccess: (ligado) => {
      toast.success(ligado ? 'Agente ligado.' : 'Agente desligado. Ele não responde mais ninguém.');
      atualizarLista();
    },
    onError: avisarErro('Não foi possível mudar'),
    onSettled: (_d, _e, v) => qc.invalidateQueries({ queryKey: CHAVES.situacao(v.id) }),
  });

  return { criar, salvarQuem, salvarOnde, salvarFollowup, apagar, ligar };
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
