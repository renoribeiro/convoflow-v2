/**
 * As faturas da Revenda (F4): data, valor, Contas cobradas, situação, o link
 * da fatura no Stripe e a nota fiscal de cada fatura paga (esperando dados,
 * aguardando emissão, emitida com o PDF, erro com o motivo). Mesma lista para
 * o Superadmin (Administração › Marcas › Cobrança, passa `revendaId`) e para a
 * Revenda (painel, aba Pagamento).
 */
import { toast } from 'sonner';
import { ExternalLink, FileText, Loader2, Receipt } from 'lucide-react';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { logger } from '@/lib/logger';
import { SITUACAO_DA_FATURA, SITUACAO_DA_NOTA, dia, reais, useAbrirNota, type FaturaDaRevenda } from '@/lib/revenda/cobranca';

function NotaDaFatura({ f, revendaId }: { f: FaturaDaRevenda; revendaId?: string | null }) {
  const abrir = useAbrirNota(revendaId);
  const n = f.notaFiscal;
  if (!n) return null;
  const s = SITUACAO_DA_NOTA[n.situacao];
  const rotulo = n.situacao === 'emitida' && n.numero ? `Nota emitida nº ${n.numero}` : s.rotulo;
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs" data-testid="nota-da-fatura" data-situacao={n.situacao}>
      <StatusBadge status={s.tom}>{rotulo}</StatusBadge>
      {n.teste && n.situacao === 'emitida' && <span className="text-muted-foreground">(homologação, sem valor fiscal)</span>}
      {n.temPdf && (
        <button
          type="button"
          className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline disabled:opacity-60"
          disabled={abrir.isPending}
          onClick={() =>
            abrir.mutate(f.id, {
              onSuccess: (url) => window.open(url, '_blank', 'noopener'),
              onError: (e) => {
                logger.error('Abrir o PDF da nota falhou', { erro: String((e as Error)?.message ?? '') });
                toast.error('Não foi possível abrir o PDF da nota agora. Tente de novo.');
              },
            })
          }
        >
          {abrir.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Receipt className="h-3.5 w-3.5" />}
          PDF da nota
        </button>
      )}
      {n.motivo && (n.situacao === 'erro' || n.situacao === 'aguardando_dados') && (
        <p className={n.situacao === 'erro' ? 'w-full text-destructive' : 'w-full text-muted-foreground'} data-testid="motivo-da-nota">
          {n.motivo}
        </p>
      )}
    </div>
  );
}

export function FaturasDaRevenda({ faturas, revendaId }: { faturas: FaturaDaRevenda[]; revendaId?: string | null }) {
  if (faturas.length === 0) {
    return <p className="text-sm text-muted-foreground">Nenhuma fatura ainda.</p>;
  }
  return (
    <ul className="divide-y rounded-md border" aria-label="Faturas da Revenda" data-testid="faturas-da-revenda">
      {faturas.map((f) => {
        const s = SITUACAO_DA_FATURA[f.situacao];
        const periodo = f.periodoInicio && f.periodoFim ? `${dia(f.periodoInicio)} a ${dia(f.periodoFim)}` : null;
        return (
          <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{reais(f.valorCentavos)}</span>
                <StatusBadge status={s.tom}>{s.rotulo}</StatusBadge>
              </div>
              <p className="text-xs text-muted-foreground">
                {f.situacao === 'paid' && f.pagaEm ? `Paga em ${dia(f.pagaEm)}` : `Emitida em ${dia(f.criadaEm)}`}
                {periodo ? `. Período ${periodo}` : ''}
                {f.contas !== null ? `. ${f.contas === 1 ? '1 Conta de cliente' : `${f.contas} Contas de cliente`}` : ''}
              </p>
              <NotaDaFatura f={f} revendaId={revendaId} />
            </div>
            <div className="flex flex-wrap gap-3 text-xs">
              {f.link && (
                <a className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline" href={f.link} target="_blank" rel="noreferrer">
                  <ExternalLink className="h-3.5 w-3.5" />
                  {f.situacao === 'open' ? 'Abrir e pagar' : 'Ver fatura'}
                </a>
              )}
              {f.pdf && (
                <a className="inline-flex items-center gap-1 text-primary underline-offset-4 hover:underline" href={f.pdf} target="_blank" rel="noreferrer">
                  <FileText className="h-3.5 w-3.5" />
                  PDF da fatura
                </a>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
