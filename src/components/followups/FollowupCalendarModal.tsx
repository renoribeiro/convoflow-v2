
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { useState, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Clock, User, Loader2 } from 'lucide-react';
import { useFollowups } from '@/hooks/useFollowups';
import type { IndividualFollowup } from '@/lib/followups/types';
import {
  dataParaCalendario,
  diaDeIso,
  diaDoCalendario,
  diaEmBrasilia,
  diaIso,
  horaEmBrasilia,
} from '@/lib/datas/brasilia';

/**
 * O instante do follow up: o envio agendado usa scheduled_at; o manual (tarefa)
 * só tem due_date. A mesma regra de FollowupScheduler (checkup 2026-12, A4).
 */
function instanteDoFollowup(f: IndividualFollowup): string | null {
  return (f.mode === 'scheduled' ? f.scheduled_at : null) ?? f.due_date ?? null;
}

/** O dia de Brasília do follow up, "AAAA-MM-DD". */
function diaDoFollowup(f: IndividualFollowup): string | null {
  const iso = instanteDoFollowup(f);
  return iso ? diaIso(diaEmBrasilia(new Date(iso))) : null;
}

/** "Hoje" de Brasília, "AAAA-MM-DD", em qualquer fuso do computador. */
const hojeEmBrasilia = () => diaIso(diaEmBrasilia());

/** "29 de dezembro" de um "AAAA-MM-DD", sem passar por UTC. */
const nomeDoDia = (dia: string) =>
  dataParaCalendario(diaDeIso(dia)).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });

const PRIORIDADE: Record<string, string> = { high: 'Alta', medium: 'Média', low: 'Baixa' };

interface FollowupCalendarModalProps {
  isOpen: boolean;
  onClose: () => void;
}



export const FollowupCalendarModal = ({ isOpen, onClose }: FollowupCalendarModalProps) => {
  const { followups, loading, falhou, tentarDeNovo, tentando } = useFollowups();
  const [currentDate, setCurrentDate] = useState(() => dataParaCalendario(diaEmBrasilia()));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [viewType, setViewType] = useState<'month' | 'week'>('month');

  // Group followups by date
  const followupsByDate = useMemo(() => {
    const grouped: Record<string, IndividualFollowup[]> = {};
    
    followups.forEach(followup => {
      const dateKey = diaDoFollowup(followup);
      if (dateKey) {
        if (!grouped[dateKey]) {
          grouped[dateKey] = [];
        }
        grouped[dateKey].push(followup);
      }
    });
    
    return grouped;
  }, [followups]);

  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();

    const days = [];
    
    // Dias do mês anterior para completar a primeira semana
    for (let i = startingDayOfWeek - 1; i >= 0; i--) {
      const prevDate = new Date(year, month, -i);
      days.push({
        date: prevDate,
        isCurrentMonth: false,
        dateString: diaIso(diaDoCalendario(prevDate))
      });
    }
    
    // Dias do mês atual
    for (let day = 1; day <= daysInMonth; day++) {
      const currentDateObj = new Date(year, month, day);
      days.push({
        date: currentDateObj,
        isCurrentMonth: true,
        dateString: diaIso(diaDoCalendario(currentDateObj))
      });
    }
    
    return days;
  };

  const formatMonth = (date: Date) => {
    // "dezembro de 2026" vira "Dezembro de 2026". A classe capitalize do CSS
    // punha maiúscula em toda palavra ("Dezembro De 2026", T35).
    const texto = date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  };

  const goToPreviousMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() - 1, 1));
  };

  const goToNextMonth = () => {
    setCurrentDate(new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 1));
  };

  const goToToday = () => {
    setCurrentDate(dataParaCalendario(diaEmBrasilia()));
    setSelectedDate(hojeEmBrasilia());
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high': return 'bg-destructive/10 text-destructive';
      case 'medium': return 'bg-warning/10 text-warning';
      case 'low': return 'bg-success/10 text-success';
      default: return 'bg-muted text-foreground';
    }
  };

  const getTypeIcon = (type: string) => {
    switch (type) {
      case 'call': return '📞';
      case 'email': return '📧';
      case 'whatsapp': return '💬';
      default: return '📅';
    }
  };

  const days = getDaysInMonth(currentDate);
  const selectedEvents = selectedDate ? followupsByDate[selectedDate] || [] : [];

  const formatFollowupTime = (followup: IndividualFollowup) => {
    const iso = instanteDoFollowup(followup);
    return iso ? horaEmBrasilia(new Date(iso)) : '';
  };

  const getFollowupTitle = (followup: IndividualFollowup) => {
    return followup.task || `Follow up ${followup.type}`;
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      {/* No celular ocupa a tela inteira, largura e altura (dvh: a barra do
          navegador entra na conta), com margem interna menor: assim cada dia
          do calendário tem 44 px de toque a 375 px. A partir de sm volta a ser
          o diálogo largo de sempre. */}
      <DialogContent className="max-w-6xl w-full sm:w-[calc(100%-1.5rem)] p-3 sm:p-6 h-[100dvh] max-h-none rounded-none sm:h-auto sm:max-h-[80vh] sm:rounded-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Calendário de Follow ups</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {/* Controles do calendário */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 sm:gap-4">
              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={goToPreviousMonth} aria-label="Mês anterior">
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <h3 className="text-lg font-semibold">
                  {formatMonth(currentDate)}
                </h3>
                <Button variant="outline" size="sm" onClick={goToNextMonth} aria-label="Próximo mês">
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
              
              <Select value={viewType} onValueChange={(value: 'month' | 'week') => setViewType(value)}>
                <SelectTrigger className="w-32" aria-label="Ver o calendário por">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="month">Mês</SelectItem>
                  <SelectItem value="week">Semana</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button variant="outline" size="sm" onClick={goToToday}>
              <CalendarIcon className="w-4 h-4 mr-2" />
              Hoje
            </Button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Calendário */}
            <div className="lg:col-span-2">
              <Card>
                <CardContent className="p-2 sm:p-4">
                  {loading ? (
                    <div className="flex items-center justify-center py-12">
                      <Loader2 className="w-8 h-8 animate-spin" />
                      <span className="ml-2">Carregando follow ups...</span>
                    </div>
                  ) : (
                    // Sete colunas cabem a 320 px (T33): no celular a casa do dia
                    // fica mais baixa e mostra só quantos follow ups tem; a
                    // lista do dia aparece ao lado (embaixo, no celular).
                    <div data-grade-do-calendario>
                      <div className="grid grid-cols-7 gap-0.5 sm:gap-1 mb-2 sm:mb-4">
                        {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((day) => (
                          <div key={day} className="p-1 sm:p-2 text-center text-xs sm:text-sm font-medium text-muted-foreground">
                            {day}
                          </div>
                        ))}
                      </div>
                      
                      <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
                        {days.map((day, index) => {
                          const events = followupsByDate[day.dateString] || [];
                          const isSelected = selectedDate === day.dateString;
                          const isToday = day.dateString === hojeEmBrasilia();
                          
                          return (
                            <div
                              key={index}
                              role="button"
                              tabIndex={0}
                              aria-pressed={isSelected}
                              aria-current={isToday ? 'date' : undefined}
                              aria-label={`${day.date.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })}, ${events.length === 0 ? 'nenhum follow up' : events.length === 1 ? '1 follow up' : `${events.length} follow ups`}`}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setSelectedDate(day.dateString);
                                }
                              }}
                              className={`
                                min-w-0 min-h-[52px] sm:min-h-[80px] p-0.5 sm:p-1 border rounded cursor-pointer hover:bg-muted/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring
                                ${!day.isCurrentMonth ? 'bg-muted/40 text-muted-foreground' : ''}
                                ${isSelected ? 'bg-primary/10 border-primary' : 'border-border'}
                                ${isToday ? 'bg-info/10 border-info/30' : ''}
                              `}
                              onClick={() => setSelectedDate(day.dateString)}
                            >
                              <div className={`text-sm font-medium mb-1 ${isToday ? 'text-info' : ''}`}>
                                {day.date.getDate()}
                              </div>
                              {events.length > 0 && (
                                <div aria-hidden="true" className="sm:hidden rounded bg-primary/20 text-center text-xs font-medium">
                                  {events.length}
                                </div>
                              )}
                              <div className="hidden sm:block space-y-1">
                                {events.slice(0, 2).map((event) => (
                                  <div
                                    key={event.id}
                                    className="text-xs p-1 rounded bg-primary/20 truncate"
                                    title={getFollowupTitle(event)}
                                  >
                                    {getTypeIcon(event.type)} {formatFollowupTime(event)}
                                  </div>
                                ))}
                                {events.length > 2 && (
                                  <div className="text-xs text-muted-foreground">
                                    +{events.length - 2} mais
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Detalhes do dia selecionado */}
            <div>
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">
                    {selectedDate ? nomeDoDia(selectedDate) : 'Selecione um dia'}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {loading ? (
                    <div className="space-y-3">
                      <Skeleton className="h-16 w-full rounded-lg" />
                      <Skeleton className="h-16 w-full rounded-lg" />
                    </div>
                  ) : selectedEvents.length > 0 ? (
                    <div className="space-y-3">
                      {selectedEvents.map((followup) => (
                        <div key={followup.id} className="p-3 border rounded-lg">
                          <div className="flex items-start justify-between mb-2">
                            <div className="flex items-center gap-2">
                              <span className="text-lg">{getTypeIcon(followup.type)}</span>
                              <div>
                                <p className="font-medium text-sm">{getFollowupTitle(followup)}</p>
                                <p className="text-xs text-muted-foreground flex items-center gap-1">
                                  <User className="w-3 h-3" />
                                  {followup.contacts?.name || 'Contato não encontrado'}
                                </p>
                              </div>
                            </div>
                            <Badge className={getPriorityColor(followup.priority)}>
                              {PRIORIDADE[followup.priority] ?? followup.priority}
                            </Badge>
                          </div>
                          <div className="flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock className="w-3 h-3" />
                            {formatFollowupTime(followup)}
                          </div>
                          {followup.task && (
                            <div className="mt-2 text-xs text-muted-foreground">
                              {followup.task}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : falhou ? (
                    <ErroAoCarregar compacto oQue="os follow ups" tentando={tentando} onTentarDeNovo={tentarDeNovo} />
                  ) : (
                    <div className="text-center py-8 text-muted-foreground">
                      <CalendarIcon className="w-12 h-12 mx-auto mb-2 opacity-50" />
                      <p>Nenhum follow up agendado</p>
                      {selectedDate && (
                        <p className="text-xs mt-1">
                          para {dataParaCalendario(diaDeIso(selectedDate)).toLocaleDateString('pt-BR')}
                        </p>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>

          <div className="flex justify-end">
            <Button onClick={onClose}>Fechar</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
