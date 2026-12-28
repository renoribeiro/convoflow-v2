
import { falhouSemDado } from '@/lib/query/estadoDaLista';
import { useState, useRef, useMemo } from 'react';
import { DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors, DragEndEvent, DragStartEvent, DragOverEvent } from '@dnd-kit/core';
import { decidirMovimento, etapaDoAlvo, nomeDaEtapa } from '@/lib/funnel/mover';
import { anunciosDoFunil, coordenadasDoFunil, INSTRUCOES_DO_FUNIL } from '@/lib/funnel/acessibilidade';
import { colisaoDoFunil } from '@/lib/funnel/colisao';
import { DroppableStage } from './DroppableStage';
import { DragOverlay } from './DragOverlay';
import { StageConfigModal } from './StageConfigModal';
import { EditStageModal } from './EditStageModal';
import { NewLeadModal } from './NewLeadModal';
import { useRole, useTenant } from '@/contexts/TenantContext';
import { podeConfigurarEtapas } from '@/lib/funnel/permissoes';
import { situacaoDoFunil } from '@/lib/funnel/estadoVazio';
import { EstadoVazioFunil } from './EstadoVazioFunil';
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { estadoDaLista } from '@/lib/query/estadoDaLista';
import { useToast } from '@/hooks/use-toast';
import { useSupabaseQuery } from '@/hooks/useSupabaseQuery';
import type { UseQueryResult } from '@tanstack/react-query';
import type { Tables } from '@/integrations/supabase/types';
import { useSupabaseMutation } from '@/hooks/useSupabaseMutation';
import { useLojaContactLastMessage } from '@/hooks/useLojaStats';
import { useContactLinkIndex } from '@/hooks/useContactLinks';
import { Skeleton } from '@/components/ui/skeleton';
import { contactChannel, contactIdentifier, type ContactIdentity } from '@/lib/contacts/identity';
import { contactDisplayName } from '@/lib/instagram/contactProfile';
import { motivoDoErro } from '@/lib/errors/mensagemDoErro';

// As linhas dos selects abaixo, conferidas coluna por coluna com o banco de
// produção. O select é texto livre, então o tipo vem daqui.
type EtapaDoFunil = Pick<Tables<'funnel_stages'>, 'id' | 'name' | 'color' | 'order'>;
type ContatoDoFunil = Pick<
  Tables<'contacts'>,
  'id' | 'name' | 'email' | 'phone' | 'channel' | 'username' | 'lead_source_id' | 'current_stage_id' | 'created_at'
>;
type OrigemDoFunil = Pick<Tables<'lead_sources'>, 'id' | 'name'>;

interface Lead {
  id: string;
  name: string;
  email: string;
  /** Linha de identificação do card: telefone (WhatsApp) ou @ (Instagram). */
  phone: string;
  source: string;
  lastContact: string;
}

interface FunnelStage {
  id: string;
  name: string;
  color: string;
  leads: Lead[];
}



export const FunnelBoard = () => {
  const [draggedLead, setDraggedLead] = useState<Lead | null>(null);
  const [isDragActive, setIsDragActive] = useState(false);
  const [overStageId, setOverStageId] = useState<string | null>(null);
  const [optimisticUpdates, setOptimisticUpdates] = useState<Record<string, string>>({});
  const [showStageConfig, setShowStageConfig] = useState(false);
  const [editingStage, setEditingStage] = useState<{ id: string; name: string; color: string; order: number } | null>(null);
  const { toast } = useToast();
  // Atendente: o menu da coluna fica só com "Adicionar Lead" (20261021000003).
  const role = useRole();
  const { tenant } = useTenant();
  const podeConfigurar = podeConfigurarEtapas(role);
  // Etapa da coluna em que "Adicionar Lead" foi clicado (abre o Novo Lead).
  const [novoLeadEtapa, setNovoLeadEtapa] = useState<string | null>(null);

  // Buscar estágios do funil
  const etapasQ = useSupabaseQuery({
    table: 'funnel_stages',
    select: 'id, name, color, order',
    orderBy: [{ column: 'order', ascending: true }],
    staleTime: 5 * 60 * 1000
  }) as unknown as UseQueryResult<EtapaDoFunil[]>;
  const stagesData = etapasQ.data ?? [];
  const stagesLoading = etapasQ.isLoading;

  // Buscar contatos simples primeiro
  const contatosQ = useSupabaseQuery({
    table: 'contacts',
    select: 'id, name, email, phone, channel, username, lead_source_id, current_stage_id, created_at'
  }) as unknown as UseQueryResult<ContatoDoFunil[]>;
  const contactsData = contatosQ.data ?? [];
  const contactsLoading = contatosQ.isLoading;

  // Buscar lead_sources separadamente
  const origensQ = useSupabaseQuery({
    table: 'lead_sources',
    select: 'id, name'
  }) as unknown as UseQueryResult<OrigemDoFunil[]>;
  const leadSourcesData = origensQ.data ?? [];
  // Leitura de apoio que falhou: o cartão diz "—" (não sei), nunca
  // "Desconhecido" nem "Nunca", que afirmam algo (lote E do checkup 2026-12).
  const origensFalharam = falhouSemDado(origensQ);

  // Último contato por lead: só o INSTANTE da última mensagem, por contato, da
  // Loja inteira (loja_contact_last_message, migração 20260914000001). Antes
  // vinha das 100 mensagens mais recentes de `messages`, o que (a) deixava
  // "Nunca" em quem estava fora dessa janela e (b) passaria a esconder o
  // último contato de conversas que um atendente restrito não vê.
  const ultimasQ = useLojaContactLastMessage();
  const lastMessages = ultimasQ.data ?? [];
  const ultimasFalharam = falhouSemDado(ultimasQ);
  const linkIndex = useContactLinkIndex();
  const lastMessageByContact = new Map(lastMessages.map((r) => [r.contact_id, r.last_at]));

  // Processar dados para criar estrutura do funil
  const stages: FunnelStage[] = stagesData.map(stage => ({
    id: stage.id,
    name: stage.name,
    color: stage.color || 'bg-muted text-foreground',
    leads: contactsData?.filter(contact => {
      // Mesma pessoa vinculada nos dois canais: um cartão só, o do WhatsApp
      // (é nele que a etapa e as automações valem).
      if (linkIndex.hiddenInstagramIds.has(contact.id)) return false;
      // Aplicar atualizações otimistas
      const currentStageId = optimisticUpdates[contact.id] || contact.current_stage_id;
      return currentStageId === stage.id;
    }).map(contact => {
      // Encontrar lead source
      const leadSource = leadSourcesData.find(ls => ls.id === contact.lead_source_id);
      
      // Canal/@ do contato (o tipo genérico da consulta não conhece as colunas)
      const identity = contact as unknown as ContactIdentity;

      // Encontrar última mensagem
      const lastMessageAt = lastMessageByContact.get(contact.id);
      
      return {
        id: contact.id,
        // WhatsApp como sempre; Instagram sem nome mostra o @, e o @ fica no
        // lugar do telefone (que ele não tem).
        name: contactChannel(identity) === 'instagram'
          ? contactDisplayName(identity, 'instagram')
          : contact.name || 'Contato sem nome',
        email: contact.email || '',
        phone: contactIdentifier(identity),
        source: leadSource?.name || (origensFalharam ? '—' : 'Desconhecido'),
        // Sem valor em R$ nem responsável: os dois eram fixos ("R$ 0" e "Não
        // atribuído") em todo cartão (achado 57 do checkup). O contato não tem
        // campo de valor, e o responsável mora na conversa, não no contato.
        lastContact: lastMessageAt
          ? new Date(lastMessageAt).toLocaleDateString('pt-BR')
          : ultimasFalharam
            ? '—'
            : 'Nunca',
      };
    }) || []
  }));

  const isLoading = stagesLoading || contactsLoading;

  // O teclado e os anúncios leem o quadro de AGORA (ele muda no meio do
  // arraste, com a atualização otimista).
  const etapasRef = useRef(stages);
  etapasRef.current = stages;
  // "Mover para etapa" lista as etapas na ordem do funil (a ordem das colunas).
  const etapasDoMenu = stages.map((s) => ({ id: s.id, name: s.name }));

  // Mutation para atualizar estágio do contato
  const updateStageMutation = useSupabaseMutation({
    table: 'contacts',
    operation: 'update',
    onSuccess: (data, variables) => {
      // Limpar atualização otimista após sucesso
      const contactId = variables.options?.filter?.value;
      if (contactId) {
        setOptimisticUpdates(prev => {
          const newUpdates = { ...prev };
          delete newUpdates[contactId];
          return newUpdates;
        });
      }
      
      const destino = nomeDaEtapa(etapasRef.current, (variables.data as { current_stage_id?: string } | undefined)?.current_stage_id ?? null);
      toast({
        title: 'Sucesso',
        description: destino ? `Contato movido para ${destino}.` : 'Contato movido para outra etapa.'
      });
    },
    onError: (error: Error, variables) => {
      // Reverter atualização otimista em caso de erro
      const contactId = variables.options?.filter?.value;
      if (contactId) {
        setOptimisticUpdates(prev => {
          const newUpdates = { ...prev };
          delete newUpdates[contactId];
          return newUpdates;
        });
      }
      
      toast({
        title: 'Não deu certo',
        description: motivoDoErro(error),
        variant: 'destructive'
      });
    },
    invalidateQueries: [
      ['contacts'],
      ['funnel_stages'],
      ['lead_sources'],
      ['conversations']
    ]
  });

  // Funções de callback para ações dos estágios
  const handleConfigureStage = (stageId: string) => {
    setShowStageConfig(true);
  };

  const handleAddLead = (stageId: string) => {
    setNovoLeadEtapa(stageId);
  };

  const handleEditStage = (stageId: string) => {
    const stage = stagesData.find(s => s.id === stageId);
    if (stage) {
      setEditingStage({
        id: stage.id,
        name: stage.name,
        color: stage.color || 'blue',
        order: stage.order
      });
    }
  };

  // Excluir mora em "Configurar Estágios" (lixeira de cada etapa, que já
  // recusa etapa com lead dentro). O item do menu abre essa janela em vez de
  // um aviso de "em desenvolvimento".
  const handleDeleteStage = (_stageId: string) => {
    setShowStageConfig(true);
  };

  // Mouse: arrasta depois de andar 8 px (um clique continua sendo clique).
  // Dedo: arrasta só com toque LONGO (250 ms parado). Antes disso, deslizar o
  // dedo rola a tela, para os lados e para baixo, como em qualquer página.
  // Teclado: espaço pega, setas trocam de coluna, espaço solta.
  const coordenadas = useMemo(() => coordenadasDoFunil(() => etapasRef.current.map((e) => e.id)), []);
  const anuncios = useMemo(() => anunciosDoFunil(() => etapasRef.current), []);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: coordenadas })
  );

  /**
   * O ÚNICO caminho que grava a etapa de um cartão: arrastar (mouse, dedo ou
   * teclado) e "Mover para etapa" do menu chegam aqui. A regra é a de
   * `decidirMovimento`; quem permite ou recusa é o banco.
   */
  const moverLead = (leadId: string, destinoId: string | null) => {
    const movimento = decidirMovimento(etapasRef.current, leadId, destinoId);
    if (!movimento) return;
    setOptimisticUpdates(prev => ({ ...prev, [movimento.leadId]: movimento.para }));
    updateStageMutation.mutate({
      data: { current_stage_id: movimento.para },
      options: {
        filter: { column: 'id', operator: 'eq', value: movimento.leadId }
      }
    });
  };

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    setIsDragActive(true);
    
    // Find the dragged lead
    for (const stage of stages) {
      const foundLead = stage.leads.find(lead => lead.id === active.id);
      if (foundLead) {
        setDraggedLead(foundLead);
        break;
      }
    }
  };

  const handleDragOver = (event: DragOverEvent) => {
    const { over } = event;
    
    if (over) {
      // Check if over a stage
      const targetStage = stages.find(stage => stage.id === over.id);
      if (targetStage) {
        setOverStageId(over.id as string);
      } else {
        // Check if over a lead (to determine which stage)
        for (const stage of stages) {
          if (stage.leads.some(lead => lead.id === over.id)) {
            setOverStageId(stage.id);
            break;
          }
        }
      }
    } else {
      setOverStageId(null);
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    
    setIsDragActive(false);
    setDraggedLead(null);
    setOverStageId(null);

    if (!over || !draggedLead) return;

    const activeId = active.id as string;
    const overId = over.id as string;

    // Solto na coluna, ou em cima de outro cartão (vale a etapa dele).
    let targetStageId: string | null = etapaDoAlvo(stages, overId);

    // If still no target found, try to find the closest stage based on mouse position
    if (!targetStageId && over.rect) {
      const overRect = over.rect;
      for (const stage of stages) {
        const stageElement = document.querySelector(`[data-stage-id="${stage.id}"]`);
        if (stageElement) {
          const stageRect = stageElement.getBoundingClientRect();
          if (
            overRect.left >= stageRect.left &&
            overRect.left <= stageRect.right &&
            overRect.top >= stageRect.top &&
            overRect.top <= stageRect.bottom
          ) {
            targetStageId = stage.id;
            break;
          }
        }
      }
    }

    moverLead(activeId, targetStageId);
  };

  const handleDragCancel = () => {
    setIsDragActive(false);
    setDraggedLead(null);
    setOverStageId(null);
  };

  // Estado de carregamento
  if (isLoading) {
    return (
      <div className="flex gap-6 overflow-x-auto pb-4 px-2">
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="min-w-[300px] bg-muted rounded-lg p-4">
            <Skeleton className="h-6 w-32 mb-4" />
            <div className="space-y-3">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  // Leitura das etapas ou dos contatos falhou (checkup 2026-12, lote B): antes
  // aparecia "funil vazio" com o botão de criar etapas, ou colunas sem nenhum
  // lead. Dado que já estava na tela fica (estadoDaLista).
  const falhouEtapas = estadoDaLista(etapasQ) === 'erro';
  const falhouContatos = estadoDaLista(contatosQ) === 'erro';
  if (falhouEtapas || falhouContatos) {
    return (
      <div className="rounded-lg border border-dashed border-border bg-card p-6">
        <ErroAoCarregar
          oQue="o funil"
          erro={falhouEtapas ? etapasQ.error : contatosQ.error}
          tentando={etapasQ.isFetching || contatosQ.isFetching}
          onTentarDeNovo={() => {
            if (falhouEtapas) void etapasQ.refetch();
            if (falhouContatos) void contatosQ.refetch();
          }}
        />
      </div>
    );
  }

  // Funil vazio, ou o Gerente com a Conta em foco: o funil é de cada Loja.
  const situacao = situacaoDoFunil({
    role,
    emConta: (tenant as { kind?: string | null } | null)?.kind === 'account',
    temEtapas: stagesData.length > 0,
  });
  if (situacao !== 'pronto') {
    return (
      <>
        <div className="rounded-lg border border-dashed border-border bg-card p-6" data-testid="funil-vazio">
          <EstadoVazioFunil
            situacao={situacao}
            onConfigurarEtapas={podeConfigurar ? () => setShowStageConfig(true) : undefined}
          />
        </div>
        {podeConfigurar && (
          <StageConfigModal isOpen={showStageConfig} onClose={() => setShowStageConfig(false)} />
        )}
      </>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={colisaoDoFunil}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
      accessibility={{ announcements: anuncios, screenReaderInstructions: INSTRUCOES_DO_FUNIL }}
    >
      <div className="flex gap-6 overflow-x-auto pb-4 px-2">
        {stages.map((stage) => (
          <DroppableStage
            key={stage.id}
            stage={stage}
            etapas={etapasDoMenu}
            onMoverLead={moverLead}
            isDragActive={isDragActive}
            isOver={overStageId === stage.id}
            onAddLead={handleAddLead}
            onConfigureStage={podeConfigurar ? handleConfigureStage : undefined}
            onEditStage={podeConfigurar ? handleEditStage : undefined}
            onDeleteStage={podeConfigurar ? handleDeleteStage : undefined}
          />
        ))}
      </div>
      
      <DragOverlay draggedLead={draggedLead} />
      
      {podeConfigurar && (
        <StageConfigModal
          isOpen={showStageConfig}
          onClose={() => setShowStageConfig(false)}
        />
      )}

      <NewLeadModal
        isOpen={!!novoLeadEtapa}
        etapaInicialId={novoLeadEtapa}
        onClose={() => setNovoLeadEtapa(null)}
      />
      
      <EditStageModal
        isOpen={!!editingStage}
        onClose={() => setEditingStage(null)}
        stage={editingStage}
        onStageUpdated={() => {
          // Força uma nova busca dos dados após atualização
          window.location.reload();
        }}
      />
    </DndContext>
  );
};
