/**
 * Prévia da marca nos dois temas: as variáveis de cor calculadas
 * (src/lib/marca/cores.ts) aplicadas só dentro de cada quadro, com os
 * componentes de verdade (botão, item do menu, selo, link).
 */
import type { CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { BASE_DA_PREVIA, type CoresDaMarca } from '@/lib/marca/cores';

interface Props {
  nome: string;
  cores: CoresDaMarca;
  logoClaro: string | null;
  logoEscuro: string | null;
  icone: string | null;
}

function Quadro({ tema, nome, cores, logo, icone }: { tema: 'claro' | 'escuro'; nome: string; cores: CoresDaMarca; logo: string | null; icone: string | null }) {
  const estilo = { ...BASE_DA_PREVIA[tema], ...(tema === 'claro' ? cores.claro : cores.escuro) } as CSSProperties;
  return (
    <div
      className={cn('rounded-md border border-border bg-background text-foreground overflow-hidden', tema === 'escuro' && 'dark')}
      style={estilo}
      data-testid={`previa-${tema}`}
    >
      <div className="flex items-center gap-2 border-b border-border bg-sidebar px-3 py-2">
        {icone && <img src={icone} alt="" className="h-6 w-6 rounded object-contain" />}
        {logo ? (
          <img src={logo} alt={nome} className="h-6 max-w-[10rem] object-contain" />
        ) : (
          <span className="font-display text-sm font-extrabold">{nome}</span>
        )}
        <span className="ml-auto text-xs text-muted-foreground">{tema === 'claro' ? 'Tema claro' : 'Tema escuro'}</span>
      </div>
      <div className="grid grid-cols-[7rem_1fr] gap-3 p-3 text-sm">
        <div className="space-y-1">
          <div className="rounded-md bg-primary px-2 py-1 text-primary-foreground">Conversas</div>
          <div className="rounded-md px-2 py-1 text-muted-foreground">Contatos</div>
          <div className="rounded-md px-2 py-1 text-muted-foreground">Funil</div>
        </div>
        <div className="space-y-2 rounded-md bg-card p-2">
          <p className="font-medium">
            Bem vindo ao <span className="text-primary">{nome}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            Link secundário: <span className="text-accent underline">ver detalhes</span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" type="button" tabIndex={-1}>Salvar</Button>
            <Badge className="bg-accent text-accent-foreground">Novo</Badge>
            <span className="superficie-lima rounded-md px-2 py-1 text-xs" style={cores.superficie as CSSProperties}>Mensagem enviada</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PreviaDaMarca({ nome, cores, logoClaro, logoEscuro, icone }: Props) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Quadro tema="claro" nome={nome} cores={cores} logo={logoClaro} icone={icone} />
      <Quadro tema="escuro" nome={nome} cores={cores} logo={logoEscuro ?? logoClaro} icone={icone} />
    </div>
  );
}
