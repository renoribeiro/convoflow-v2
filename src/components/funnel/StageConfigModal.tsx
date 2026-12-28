
import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Plus, Edit, Trash2, GripVertical } from 'lucide-react';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useSupabaseQuery } from '@/hooks/useSupabaseQuery';
import { useSupabaseMutation } from '@/hooks/useSupabaseMutation';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { estadoDaLista } from '@/lib/query/estadoDaLista';
import { useTenant } from '@/contexts/TenantContext';
import { supabase } from '@/integrations/supabase/client';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { useQueryClient } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import type { Tables } from '@/integrations/supabase/types';
import { CORES_DE_ETAPA, corDaEtapa } from '@/lib/funnel/corDaEtapa';
import { CODIGO_SEM_LINHA } from '@/lib/errors/mensagemDoErro';

interface Stage {
  id: string;
  name: string;
  color: string;
  order: number;
}

interface StageConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
}

// Uma lista só de cores de etapa (src/lib/funnel/corDaEtapa.ts, achado 54).
const colorOptions = CORES_DE_ETAPA;

const SortableStageItem = ({ stage, onEdit, onDelete }: { stage: Stage; onEdit: (stage: Stage) => void; onDelete: (stage: Stage) => void }) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: stage.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const pintura = corDaEtapa(stage.color);

  return (
    <div ref={setNodeRef} style={style}>
      <Card className="mb-3">
        <CardContent className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                type="button"
                {...attributes}
                {...listeners}
                aria-label={`Mudar a ordem da etapa ${stage.name}`}
                data-alvo-expandido
                className="cursor-grab rounded touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <GripVertical className="w-4 h-4 text-muted-foreground" />
              </button>
              <Badge className={pintura.className} style={pintura.style}>
                {stage.name}
              </Badge>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" onClick={() => onEdit(stage)} aria-label={`Editar a etapa ${stage.name}`}>
                <Edit className="w-4 h-4" />
              </Button>
              <Button variant="ghost" size="sm" onClick={() => onDelete(stage)} aria-label={`Apagar a etapa ${stage.name}`}>
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export const StageConfigModal = ({ isOpen, onClose }: StageConfigModalProps) => {
  const [editingStage, setEditingStage] = useState<Stage | null>(null);
  const [newStageName, setNewStageName] = useState('');
  const [newStageColor, setNewStageColor] = useState('blue');
  const { toast } = useToast();
  const { tenantId } = useTenant();
  const queryClient = useQueryClient();
  // Apagar etapa pede confirmação e diz para onde vão os contatos (achado 58
  // do checkup: a lixeira apagava na hora). contatos=null enquanto conta.
  const [apagarAlvo, setApagarAlvo] = useState<{ stage: Stage; contatos: number | null } | null>(null);

  // Buscar estágios do Supabase
  const etapasQ = useSupabaseQuery({
    table: 'funnel_stages',
    select: 'id, name, color, order',
    orderBy: [{ column: 'order', ascending: true }],
    enabled: isOpen
    // Select de texto livre: a linha vem de Tables<>, conferida com o banco.
  }) as unknown as UseQueryResult<Pick<Tables<'funnel_stages'>, 'id' | 'name' | 'color' | 'order'>[]>;
  const { isLoading, refetch } = etapasQ;
  const stagesData = etapasQ.data ?? [];
  // Leitura falhou (checkup 2026-12, lote B): nem a lista nem o "Adicionar
  // etapa". Sem as etapas lidas, a ordem da etapa nova sairia errada e a
  // pessoa criaria de novo etapas que já existem.
  const leituraFalhou = estadoDaLista(etapasQ) === 'erro';

  // Mutation para criar estágio
  const createStageMutation = useSupabaseMutation({
    table: 'funnel_stages',
    operation: 'insert',
    invalidateQueries: [['funnel_stages']],
    onSuccess: () => {
      toast({ title: 'Etapa criada' });
      setNewStageName('');
      setNewStageColor('blue');
      refetch();
    },
    onError: () => {
      toast({ title: 'Não foi possível criar a etapa', description: 'Confira se já não existe uma etapa com esse nome e tente de novo.', variant: 'destructive' });
    }
  });

  // Mutation para atualizar estágio
  const updateStageMutation = useSupabaseMutation({
    table: 'funnel_stages',
    operation: 'update',
    invalidateQueries: [['funnel_stages']],
    onSuccess: () => {
      toast({ title: 'Etapa salva' });
      setEditingStage(null);
      refetch();
    },
    onError: () => {
      toast({ title: 'Não foi possível salvar a etapa', description: 'Tente de novo em instantes.', variant: 'destructive' });
    }
  });

  // Mutation para deletar estágio
  const deleteStageMutation = useSupabaseMutation({
    table: 'funnel_stages',
    operation: 'delete',
    invalidateQueries: [['funnel_stages']],
    semLinhaMessage: 'Nada foi apagado: esta etapa já não está nesta Loja, ou você não tem permissão para apagá-la. Atualize a página e confira.',
    onSuccess: () => {
      toast({ title: 'Etapa apagada' });
      refetch();
    },
    onError: (error: { code?: string; message?: string } | null) => {
      // 23503: etapa com lead dentro (contacts.current_stage_id) ou usada numa
      // sequência de follow-up. O banco recusa de propósito.
      // SEM_LINHA: o banco não apagou nada (checkup C20); a frase vem pronta.
      const description = error?.code === '23503'
        ? 'Esta etapa tem contatos ou é usada numa sequência de follow up. Mova os cartões para outra etapa antes de apagar.'
        : error?.code === CODIGO_SEM_LINHA && error.message
          ? error.message
          : 'Tente de novo em instantes.';
      toast({ title: 'Não foi possível apagar a etapa', description, variant: 'destructive' });
    }
  });

  const stages = stagesData.map(stage => ({
    id: stage.id,
    name: stage.name,
    color: stage.color || 'blue',
    order: stage.order
  }));

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const handleDragEnd = async (event: any) => {
    const { active, over } = event;

    if (active.id !== over.id) {
      const oldIndex = stages.findIndex((stage) => stage.id === active.id);
      const newIndex = stages.findIndex((stage) => stage.id === over.id);
      
      const reorderedStages = arrayMove(stages, oldIndex, newIndex);
      
      // Atualizar a ordem no banco, UMA etapa por vez, pelo id. Até 2026-10-26
      // esta chamada passava `id` a um hook que o ignorava: o UPDATE saía sem
      // filtro e, com o RLS da Loja, gravava a mesma ordem em todas as etapas,
      // com um aviso de "atualizado" por etapa (achado 59 do checkup).
      try {
        for (let i = 0; i < reorderedStages.length; i++) {
          const { error } = await supabase
            .from('funnel_stages')
            .update({ order: i + 1 })
            .eq('id', reorderedStages[i]!.id);
          if (error) throw error;
        }
        await queryClient.invalidateQueries({ queryKey: ['funnel_stages'] });
        refetch();
        toast({ title: 'Ordem das etapas salva' });
      } catch (error) {
        refetch();
        toast({ title: 'Não foi possível salvar a nova ordem', description: 'Tente arrastar de novo.', variant: 'destructive' });
      }
    }
  };

  const addStage = () => {
    if (newStageName.trim() && tenantId) {
      const maxOrder = Math.max(...stages.map(s => s.order), 0);
      createStageMutation.mutate({
        data: {
          name: newStageName.trim(),
          color: newStageColor,
          order: maxOrder + 1,
          tenant_id: tenantId
        }
      });
    }
  };

  const updateStage = (updatedStage: Stage) => {
    updateStageMutation.mutate({
      data: {
        name: updatedStage.name,
        color: updatedStage.color
      },
      options: {
        filter: {
          column: 'id',
          operator: 'eq',
          value: updatedStage.id
        }
      }
    });
  };

  const pedirParaApagar = async (stage: Stage) => {
    setApagarAlvo({ stage, contatos: null });
    const { count, error } = await supabase
      .from('contacts')
      .select('id', { count: 'exact', head: true })
      .eq('current_stage_id', stage.id);
    // Sem conseguir contar, trata como "tem contatos": melhor não oferecer
    // apagar do que deixar o banco recusar no meio.
    setApagarAlvo({ stage, contatos: error ? -1 : count ?? 0 });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Configurar etapas do funil</DialogTitle>
        </DialogHeader>

        {leituraFalhou ? (
          <div className="space-y-4">
            <ErroAoCarregar
              compacto
              oQue="as etapas do funil"
              erro={etapasQ.error}
              tentando={etapasQ.isFetching}
              onTentarDeNovo={() => void refetch()}
            />
            <div className="flex justify-end">
              <Button variant="outline" onClick={onClose}>
                Fechar
              </Button>
            </div>
          </div>
        ) : (
        <div className="space-y-6">
          {/* Lista de estágios com drag & drop */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Etapas atuais</h3>
            {isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-16 w-full" />
                ))}
              </div>
            ) : (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
              >
                <SortableContext items={stages.map(s => s.id)} strategy={verticalListSortingStrategy}>
                  {stages.map((stage) => (
                    <SortableStageItem
                      key={stage.id}
                      stage={stage}
                      onEdit={setEditingStage}
                      onDelete={pedirParaApagar}
                    />
                  ))}
                </SortableContext>
              </DndContext>
            )}
          </div>

          {/* Adicionar novo estágio */}
          <Card>
            <CardContent className="p-4">
              <h3 className="text-lg font-semibold mb-4">Adicionar etapa</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label htmlFor="stage-name">Nome da etapa</Label>
                  <Input
                    id="stage-name"
                    value={newStageName}
                    onChange={(e) => setNewStageName(e.target.value)}
                    placeholder="Ex: Qualificado"
                  />
                </div>
                <div>
                  <Label htmlFor="stage-color">Cor</Label>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {colorOptions.map((color) => (
                      <Badge
                        key={color.value}
                        className={`cursor-pointer ${corDaEtapa(color.value).className} ${newStageColor === color.value ? 'ring-2 ring-primary' : ''}`}
                        style={corDaEtapa(color.value).style}
                        onClick={() => setNewStageColor(color.value)}
                      >
                        {color.name}
                      </Badge>
                    ))}
                  </div>
                </div>
                <div className="flex items-end">
                  <Button 
                    onClick={addStage} 
                    className="w-full"
                    disabled={createStageMutation.isPending || !newStageName.trim()}
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    {createStageMutation.isPending ? 'Adicionando...' : 'Adicionar etapa'}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Modal de edição */}
          {editingStage && (
            <Card>
              <CardContent className="p-4">
                <h3 className="text-lg font-semibold mb-4">Editar etapa</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <Label htmlFor="edit-stage-name">Nome</Label>
                    <Input
                      id="edit-stage-name"
                      value={editingStage.name}
                      onChange={(e) => setEditingStage({ ...editingStage, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label>Cor</Label>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {colorOptions.map((color) => (
                        <Badge
                          key={color.value}
                          className={`cursor-pointer ${corDaEtapa(color.value).className} ${editingStage.color === color.value ? 'ring-2 ring-primary' : ''}`}
                        style={corDaEtapa(color.value).style}
                          onClick={() => setEditingStage({ ...editingStage, color: color.value })}
                        >
                          {color.name}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-end gap-2">
                    <Button 
                      onClick={() => updateStage(editingStage)} 
                      className="flex-1"
                      disabled={updateStageMutation.isPending}
                    >
                      {updateStageMutation.isPending ? 'Salvando...' : 'Salvar etapa'}
                    </Button>
                    <Button variant="outline" onClick={() => setEditingStage(null)}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="flex justify-end gap-2">
            {/* Cada mudança já é gravada na hora: o botão só fecha. */}
            <Button onClick={onClose}>
              Fechar
            </Button>
          </div>
        </div>
        )}

        <ConfirmationDialog
          isOpen={!!apagarAlvo}
          onClose={() => setApagarAlvo(null)}
          onConfirm={() =>
            new Promise<void>((resolve, reject) => {
              if (!apagarAlvo) return resolve();
              deleteStageMutation.mutate(
                { data: {}, options: { filter: { column: 'id', operator: 'eq', value: apagarAlvo.stage.id } } },
                { onSuccess: () => resolve(), onError: (e) => reject(e) },
              );
            })
          }
          {...(apagarAlvo && apagarAlvo.contatos !== null && apagarAlvo.contatos !== 0
            ? {
                title: apagarAlvo.contatos > 0
                  ? `A etapa "${apagarAlvo.stage.name}" tem ${apagarAlvo.contatos} contato${apagarAlvo.contatos === 1 ? '' : 's'}`
                  : `Não deu para conferir a etapa "${apagarAlvo.stage.name}"`,
                description: apagarAlvo.contatos > 0
                  ? 'Antes de apagar, leve esses contatos para outra etapa: feche esta janela e, no quadro do funil, mova cada cartão para a coluna certa (arrastando, ou pelo menu ⋯ do cartão, em "Mover para etapa"). O sistema não apaga uma etapa com contatos dentro.'
                  : 'Não foi possível contar os contatos desta etapa agora. Feche e tente de novo em instantes.',
                apenasAviso: true,
                cancelText: 'Entendi',
              }
            : {
                title: `Apagar a etapa "${apagarAlvo?.stage.name ?? ''}"?`,
                description: apagarAlvo?.contatos === null
                  ? 'Conferindo se há contatos nesta etapa...'
                  : 'A etapa sai do funil. Nenhum contato está nela agora. Se ela for usada numa sequência de follow up, o sistema avisa e não apaga.',
                reversivel: false,
                comoDesfazer: undefined,
                confirmText: 'Apagar etapa',
                variant: 'destructive' as const,
                isLoading: apagarAlvo?.contatos === null || deleteStageMutation.isPending,
              })}
        />
      </DialogContent>
    </Dialog>
  );
};
