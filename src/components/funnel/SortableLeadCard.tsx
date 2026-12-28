
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { MoreHorizontal, Edit, MessageCircle, Calendar } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ContactModal } from '@/components/contacts/ContactModal';
import { FollowupModal } from '@/components/followups/FollowupModal';
import { toast } from 'sonner';

interface Lead {
  id: string;
  name: string;
  email: string;
  phone: string;
  source: string;
  lastContact: string;
}

interface SortableLeadCardProps {
  lead: Lead;
  /** Etapa em que o cartão está (marcada no "Mover para etapa"). */
  etapaAtualId?: string;
  /** Etapas na ordem do funil. Sem elas (ou sem onMover), o item não aparece. */
  etapas?: ReadonlyArray<{ id: string; name: string }>;
  /** O mesmo caminho do arrastar: FunnelBoard.moverLead. */
  onMover?: (leadId: string, etapaId: string) => void;
}

export const SortableLeadCard = ({ lead, etapaAtualId, etapas, onMover }: SortableLeadCardProps) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
    isOver,
  } = useSortable({ id: lead.id, attributes: { roleDescription: 'cartão do funil' } });

  const navigate = useNavigate();
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isFollowupModalOpen, setIsFollowupModalOpen] = useState(false);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition: transition || 'transform 200ms cubic-bezier(0.25, 0.46, 0.45, 0.94)',
  };

  const handleEdit = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsEditModalOpen(true);
  };

  const handleChat = (e: React.MouseEvent) => {
    e.stopPropagation();
    // Navegar para a página de conversas com o contato específico
    navigate(`/dashboard/conversations?contact=${lead.id}`);
    toast.success(`Abrindo conversa com ${lead.name}`);
  };

  const handleScheduleFollowup = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsFollowupModalOpen(true);
  };

  const podeMover = !!onMover && !!etapas && etapas.length > 1;
  const nomeDaEtapaAtual = etapas?.find((e) => e.id === etapaAtualId)?.name;

  // O menu e as janelas são portais, mas no React continuam DENTRO do cartão:
  // sem isto, segurar o dedo num item do menu (ou rolar uma janela aberta)
  // começaria a arrastar o cartão que está atrás.
  const naoArrasta = {
    onMouseDown: (e: React.SyntheticEvent) => e.stopPropagation(),
    onTouchStart: (e: React.SyntheticEvent) => e.stopPropagation(),
    onKeyDown: (e: React.SyntheticEvent) => e.stopPropagation(),
  };

  return (
    <>
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      aria-label={nomeDaEtapaAtual ? `${lead.name}, na etapa ${nomeDaEtapaAtual}` : lead.name}
      className={cn(
        // Segurar o dedo no cartão começa o arraste: sem o menu "copiar" do
        // celular e sem selecionar o texto no lugar.
        "group transition-all duration-200 ease-out select-none [-webkit-touch-callout:none]",
        "rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        isDragging && "z-50"
      )}
    >
      <Card className={cn(
        "mb-3 cursor-grab active:cursor-grabbing transition-all duration-200 ease-out",
        "hover:shadow-lg hover:scale-[1.02] hover:-translate-y-1",
        "group-hover:ring-2 group-hover:ring-primary/20",
        isDragging && "opacity-40 scale-95 rotate-2 shadow-2xl ring-4 ring-primary/30",
        isOver && "ring-2 ring-primary/40 shadow-lg scale-[1.01]",
        !isDragging && "hover:bg-card/80"
      )}>
        <CardContent className="p-4">
          <div className="flex items-start justify-between mb-3">
            <div className="flex items-center gap-2">
              <Avatar className={cn(
                "w-8 h-8 transition-all duration-200",
                isDragging && "ring-2 ring-primary/50"
              )}>
                <AvatarFallback className="text-xs">
                  {lead.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                </AvatarFallback>
              </Avatar>
              <div>
                <h4 className="font-medium text-sm">{lead.name}</h4>
                <p className="text-xs text-muted-foreground">{lead.lastContact}</p>
              </div>
            </div>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="sm"
                  // No celular não existe "passar o mouse": o botão fica sempre à
                  // vista ali (achado 60). No computador aparece ao passar o mouse
                  // ou com o foco do teclado.
                  className="h-8 w-8 p-0 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 transition-opacity"
                  aria-label={`Ações de ${lead.name}`}
                  onClick={(e) => e.stopPropagation()}
                  // O teclado do menu não pode pegar o cartão (espaço/Enter).
                  onKeyDown={(e) => e.stopPropagation()}
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" {...naoArrasta}>
                <DropdownMenuItem onClick={handleEdit}>
                  <Edit className="mr-2 h-4 w-4" />
                  Editar
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleChat}>
                  <MessageCircle className="mr-2 h-4 w-4" />
                  Conversar
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleScheduleFollowup}>
                  <Calendar className="mr-2 h-4 w-4" />
                  Agendar Follow up
                </DropdownMenuItem>
                {podeMover && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                      Mover para etapa
                    </DropdownMenuLabel>
                    <DropdownMenuRadioGroup
                      value={etapaAtualId}
                      onValueChange={(etapaId) => {
                        if (etapaId !== etapaAtualId) onMover?.(lead.id, etapaId);
                      }}
                      aria-label="Mover para etapa"
                    >
                      {etapas?.map((etapa) => (
                        <DropdownMenuRadioItem
                          key={etapa.id}
                          value={etapa.id}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {etapa.name}
                          {etapa.id === etapaAtualId && (
                            <span className="ml-1 text-xs text-muted-foreground">(etapa atual)</span>
                          )}
                        </DropdownMenuRadioItem>
                      ))}
                    </DropdownMenuRadioGroup>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="text-xs">
                {lead.source}
              </Badge>
            </div>

            <div className="text-xs text-muted-foreground">
              {lead.phone}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>

      {/* Modal de Edição */}
      <ContactModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        contactId={lead.id}
      />

      {/* Modal de Follow-up */}
      <FollowupModal
        isOpen={isFollowupModalOpen}
        onClose={() => setIsFollowupModalOpen(false)}
        contactId={lead.id}
        contactName={lead.name}
      />
    </>
  );
};
