import { Copy, Download, ExternalLink, Mail } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/hooks/use-toast';
import { emReais } from '@/lib/billing/checkout';
import { dataDoBoleto, TEXTO_ENVIADO_POR_EMAIL, type BoletoNaTela } from '@/lib/billing/boletoNaTela';

/**
 * Um boleto para pagar: valor, vencimento, o código com "Copiar", "Abrir
 * boleto" e "Baixar PDF". Os dois links são do Stripe (página do boleto e o
 * PDF) e abrem em outra aba. Mostrado só com o boleto valendo: vencido, quem
 * desenha esta peça oferece "Gerar novo boleto" no lugar.
 */
export function BoletoDetalhes({ boleto }: { boleto: BoletoNaTela }) {
  const { toast } = useToast();
  const vence = dataDoBoleto(boleto.boleto_vence_em ?? boleto.vence_em);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(boleto.boleto_numero ?? '');
      toast({ title: 'Código copiado', description: 'Cole no app do seu banco, na opção de pagar boleto.' });
    } catch {
      toast({
        title: 'Não foi possível copiar',
        description: 'Toque no código, selecione tudo e copie à mão.',
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="space-y-4" data-testid="boleto-detalhes">
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div className="rounded-md border p-3">
          <dt className="text-muted-foreground">Valor</dt>
          <dd className="text-lg font-semibold" data-testid="boleto-valor">
            {emReais(boleto.valor_centavos)}
          </dd>
        </div>
        <div className="rounded-md border p-3">
          <dt className="text-muted-foreground">Vencimento</dt>
          <dd className="text-lg font-semibold" data-testid="boleto-vencimento">
            {vence ?? '—'}
          </dd>
        </div>
      </dl>

      {boleto.boleto_numero ? (
        <div className="space-y-1.5">
          <Label htmlFor="codigo-do-boleto">Código do boleto</Label>
          <div className="flex gap-2">
            <Input
              id="codigo-do-boleto"
              readOnly
              value={boleto.boleto_numero}
              className="min-w-0 flex-1 font-mono text-xs"
              onFocus={(e) => e.currentTarget.select()}
            />
            <Button type="button" variant="outline" onClick={copiar} className="shrink-0 gap-2">
              <Copy className="h-4 w-4" aria-hidden="true" />
              Copiar
            </Button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        {boleto.boleto_url ? (
          <Button asChild className="gap-2">
            <a href={boleto.boleto_url} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Abrir boleto
            </a>
          </Button>
        ) : null}
        {boleto.boleto_pdf ? (
          <Button asChild variant="outline" className="gap-2">
            <a href={boleto.boleto_pdf} target="_blank" rel="noopener noreferrer">
              <Download className="h-4 w-4" aria-hidden="true" />
              Baixar PDF
            </a>
          </Button>
        ) : null}
      </div>

      <p className="flex items-start gap-2 text-xs text-muted-foreground" data-testid="boleto-por-email">
        <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {TEXTO_ENVIADO_POR_EMAIL}
      </p>
    </div>
  );
}
