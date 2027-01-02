/**
 * Administração › Marcas › cartão da Revenda › Pagamento (Revenda, fase F5).
 *
 * Mostra a situação do pagamento da Revenda, os dias de atraso, o dia em que
 * os clientes travam e quantas Contas de cliente travam (ou travariam: as que
 * hoje têm acesso próprio). "Marcar como paga" e "Marcar em atraso" passam pela
 * porta única public.revenda_definir_pagamento (migração 20261127000004), a
 * mesma que o Stripe vai usar na F4; cada mudança fica no registro.
 *
 * Os números vêm do banco (public.revendas_pagamento); a regra dos dias mora
 * em src/lib/revenda/tolerancia.ts só para o texto (data do bloqueio).
 */
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, CheckCircle2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { DicaDoCampo } from '@/components/shared/DicaDoCampo';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { hojeEmFortaleza, TOLERANCIA_DIAS } from '@/lib/revenda/tolerancia';

export interface PagamentoDaRevendaLinha {
  revenda_id: string;
  situacao: 'em_dia' | 'em_atraso';
  em_atraso_desde: string | null;
  dias_de_atraso: number | null;
  bloqueia_em: string | null;
  bloqueando: boolean;
  contas_clientes: number;
  contas_afetadas: number;
  historico: Array<{
    situacao_antes: string;
    situacao_depois: string;
    desde_antes: string | null;
    desde_depois: string | null;
    origem: string;
    feito_em: string;
  }>;
  avisos: Array<{ dia: number; resultado: string; registrado_em: string }>;
}

/** O pagamento de cada Revenda, por id (só o Superadmin; o banco confere). */
export function useRevendasPagamento(ativo = true) {
  return useQuery({
    queryKey: ['revendas', 'pagamento'],
    enabled: ativo,
    queryFn: async (): Promise<Record<string, PagamentoDaRevendaLinha>> => {
      const { data, error } = await supabase.rpc('revendas_pagamento' as never);
      if (error) throw error;
      const mapa: Record<string, PagamentoDaRevendaLinha> = {};
      for (const l of (data ?? []) as unknown as PagamentoDaRevendaLinha[]) mapa[l.revenda_id] = l;
      return mapa;
    },
  });
}

/** "2026-11-27" -> "27/11/2026". */
export function dataBr(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso ?? ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/** O dia anterior, "AAAA-MM-DD". */
function diaAnterior(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - 1)).toISOString().slice(0, 10);
}

const contas = (n: number) => (n === 1 ? '1 Conta de cliente' : `${n} Contas de cliente`);

const ORIGEM: Record<string, string> = { superadmin: 'Superadmin', teste: 'script de teste', stripe: 'Stripe' };
const RESULTADO: Record<string, string> = {
  enviado: 'enviado',
  ensaio: 'guardado no ensaio',
  enviando: 'enviando',
  sem_destino: 'sem email de suporte',
};

/** A frase da situação, para o cartão. */
export function resumoDoPagamento(p: PagamentoDaRevendaLinha): { selo: string; tom: 'success' | 'warning' | 'danger'; frase: string } {
  const n = p.contas_afetadas;
  if (p.situacao !== 'em_atraso' || !p.em_atraso_desde) {
    return {
      selo: 'pagamento em dia',
      tom: 'success',
      frase: `Em dia. Se atrasar, ${contas(n)} ${n === 1 ? 'trava' : 'travam'} no dia ${TOLERANCIA_DIAS + 1} do atraso.`,
    };
  }
  const desde = dataBr(p.em_atraso_desde);
  const dia = p.dias_de_atraso ?? 0;
  if (p.bloqueando) {
    return {
      selo: 'clientes bloqueados',
      tom: 'danger',
      frase: `Em atraso desde ${desde} (dia ${dia}). ${contas(n)} ${n === 1 ? 'travada' : 'travadas'} desde ${dataBr(p.bloqueia_em)}.`,
    };
  }
  const ultimo = p.bloqueia_em ? dataBr(diaAnterior(p.bloqueia_em)) : '';
  return {
    selo: `em atraso: dia ${dia} de ${TOLERANCIA_DIAS}`,
    tom: 'warning',
    frase: `Em atraso desde ${desde} (dia ${dia}). Os clientes funcionam até ${ultimo}; em ${dataBr(p.bloqueia_em)}, ${contas(n)} ${n === 1 ? 'trava' : 'travam'}.`,
  };
}

function descricaoDoRegistro(h: PagamentoDaRevendaLinha['historico'][number]): string {
  const quando = new Date(h.feito_em).toLocaleString('pt-BR', { timeZone: 'America/Fortaleza', dateStyle: 'short', timeStyle: 'short' });
  const quem = ORIGEM[h.origem] ?? h.origem;
  if (h.situacao_depois === 'em_dia') return `${quando}: marcada como paga (${quem})`;
  if (h.situacao_antes === 'em_atraso') return `${quando}: data do atraso trocada para ${dataBr(h.desde_depois)} (${quem})`;
  return `${quando}: marcada em atraso desde ${dataBr(h.desde_depois)} (${quem})`;
}

function MarcarEmAtraso(props: { revendaId: string; nome: string; aberta: boolean; aoFechar: () => void }) {
  const { revendaId, nome, aberta, aoFechar } = props;
  const qc = useQueryClient();
  const hoje = hojeEmFortaleza();
  const [data, setData] = useState(hoje);
  const valida = /^\d{4}-\d{2}-\d{2}$/.test(data) && data <= hoje;
  const marcar = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('revenda_definir_pagamento' as never, {
        p_revenda_id: revendaId,
        p_situacao: 'em_atraso',
        p_em_atraso_desde: data,
      } as never);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Revenda marcada em atraso', { description: `Desde ${dataBr(data)}.` });
      qc.invalidateQueries({ queryKey: ['revendas'] });
      aoFechar();
    },
    onError: (erro: { code?: string; message?: string }) => {
      logger.error('Marcar Revenda em atraso falhou', { code: erro?.code });
      toast.error(erro?.code === '22023' && erro.message ? erro.message : 'Não foi possível marcar em atraso. Tente de novo.');
    },
  });
  return (
    <Dialog open={aberta} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Marcar {nome} em atraso</DialogTitle>
          <DialogDescription>
            Os clientes da Revenda funcionam por {TOLERANCIA_DIAS} dias e travam no dia {TOLERANCIA_DIAS + 1}, contados no
            horário de Fortaleza. Durante a tolerância a Revenda recebe o aviso por email nos dias 1, 5 e 7.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Label htmlFor={`atraso-desde-${revendaId}`}>Atraso desde</Label>
            <DicaDoCampo
              rotulo="Atraso desde"
              texto="O dia em que o atraso começou é o dia 0. Uma data antiga serve para testar: com 8 dias ou mais, os clientes travam na hora."
            />
          </div>
          <Input
            id={`atraso-desde-${revendaId}`}
            type="date"
            value={data}
            max={hoje}
            onChange={(e) => setData(e.target.value)}
          />
          {!valida && <p className="text-xs text-destructive">Escolha hoje ou um dia antes de hoje.</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" type="button" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="button" disabled={!valida || marcar.isPending} onClick={() => marcar.mutate()}>
            {marcar.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Marcar em atraso
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PagamentoDaRevenda(props: { revendaId: string; nome: string; pagamento: PagamentoDaRevendaLinha | null; erro: boolean }) {
  const { revendaId, nome, pagamento, erro } = props;
  const qc = useQueryClient();
  const [marcando, setMarcando] = useState(false);
  const pagar = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('revenda_definir_pagamento' as never, {
        p_revenda_id: revendaId,
        p_situacao: 'em_dia',
      } as never);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Revenda marcada como paga', { description: 'Os clientes dela voltam na hora.' });
      qc.invalidateQueries({ queryKey: ['revendas'] });
    },
    onError: (e: { code?: string }) => {
      logger.error('Marcar Revenda como paga falhou', { code: e?.code });
      toast.error('Não foi possível marcar como paga. Tente de novo.');
    },
  });

  if (erro) {
    return <p className="text-xs text-destructive">Não foi possível carregar o pagamento desta Revenda.</p>;
  }
  if (!pagamento) return null;
  const r = resumoDoPagamento(pagamento);

  return (
    <div className="space-y-2 rounded-md border p-3" data-testid={`pagamento-${revendaId}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">Pagamento</span>
        <StatusBadge status={r.tom}>{r.selo}</StatusBadge>
      </div>
      <p className="text-xs text-muted-foreground">{r.frase}</p>
      {pagamento.situacao === 'em_atraso' && pagamento.avisos.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Avisos deste atraso:{' '}
          {pagamento.avisos.map((a) => `dia ${a.dia} (${RESULTADO[a.resultado] ?? a.resultado})`).join(', ')}.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button
          variant="outline"
          size="sm"
          type="button"
          disabled={pagamento.situacao !== 'em_atraso' || pagar.isPending}
          onClick={() => pagar.mutate()}
        >
          {pagar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
          Marcar como paga
        </Button>
        <Button variant="outline" size="sm" type="button" onClick={() => setMarcando(true)}>
          <CalendarClock className="h-4 w-4" />
          Marcar em atraso
        </Button>
      </div>
      {pagamento.historico.length > 0 && (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Histórico ({pagamento.historico.length})</summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {pagamento.historico.map((h) => (
              <li key={`${h.feito_em}-${h.situacao_depois}-${h.desde_depois ?? ''}`}>{descricaoDoRegistro(h)}</li>
            ))}
          </ul>
        </details>
      )}
      {marcando && <MarcarEmAtraso revendaId={revendaId} nome={nome} aberta aoFechar={() => setMarcando(false)} />}
    </div>
  );
}
