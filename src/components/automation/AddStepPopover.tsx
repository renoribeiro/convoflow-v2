/**
 * Popover categorizado com busca para inserir uma etapa. Grupos AÇÕES /
 * CONDIÇÕES / ESPERA. Itens sem suporte no motor não aparecem, salvo o
 * Aguardar, que aparece desligado com o selo "Em breve" (passosOferecidos).
 * Ao escolher, devolve o subtipo (ex.: 'send_message').
 */
import React, { useState } from 'react';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { CATEGORY_STYLES, passosOferecidos } from './automationCatalog';

interface AddStepPopoverProps {
  onSelect: (subtypeKey: string) => void;
  children: React.ReactNode;
  align?: 'center' | 'start' | 'end';
  /** Gatilho da automação: condição que só vale com outro gatilho não aparece. */
  gatilho?: string | null;
}

const ORDEM_DOS_GRUPOS = ['Ações', 'Condições', 'Espera'] as const;

export const AddStepPopover: React.FC<AddStepPopoverProps> = ({ onSelect, children, align = 'center', gatilho }) => {
  const [open, setOpen] = useState(false);
  const oferecidos = passosOferecidos(gatilho);
  const grupos = ORDEM_DOS_GRUPOS.map((heading) => ({ heading, items: oferecidos.filter((i) => i.grupo === heading) }));

  const handlePick = (key: string) => {
    onSelect(key);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align={align} className="w-80 p-0" sideOffset={8}>
        <Command>
          <CommandInput placeholder="Buscar passo..." />
          <CommandList className="max-h-80">
            <CommandEmpty>Nenhum passo encontrado.</CommandEmpty>
            {grupos.filter((g) => g.items.length > 0).map((group) => (
              <CommandGroup key={group.heading} heading={group.heading}>
                {group.items.map((item) => {
                  const s = CATEGORY_STYLES[item.category];
                  return (
                    <CommandItem
                      key={item.key}
                      value={`${item.label} ${item.description}`}
                      disabled={!item.selecionavel}
                      onSelect={() => item.selecionavel && handlePick(item.key)}
                      className="flex items-start gap-2.5 py-2"
                    >
                      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md" style={s.pintura.cheio}>
                        <item.Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-sm font-medium">{item.label}</span>
                          {!item.selecionavel && <Badge variant="secondary" className="text-[10px]">Em breve</Badge>}
                        </div>
                        <p className="truncate text-xs text-muted-foreground">{item.description}</p>
                      </div>
                    </CommandItem>
                  );
                })}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
};

export default AddStepPopover;
