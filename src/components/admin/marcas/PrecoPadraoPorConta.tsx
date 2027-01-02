/**
 * Administração › Marcas › quadro "Preço padrão por Conta" (decisão dos donos
 * de 16/12/2026). Um preço de atacado por Conta de cliente vale para toda
 * Revenda que não tem preço próprio. Trocar aqui troca a cobrança de todas
 * elas a partir da próxima fatura, sem proporcional. Sem padrão, a assinatura
 * de quem segue o padrão não é criada (a função revenda-cobranca recusa).
 *
 * O preço próprio de uma Revenda fica na janela Cobrança dela.
 */
import { useState } from 'react';
import { toast } from 'sonner';
import { Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { DicaDoCampo } from '@/components/shared/DicaDoCampo';
import { logger } from '@/lib/logger';
import { centavosDigitados, dia, reais, useDefinirAtacadoPadrao, usePrecoPadrao, type PrecoPadrao } from '@/lib/revenda/cobranca';

function erroDaAcao(e: unknown): string {
  const msg = (e as Error)?.message ?? '';
  return msg && /^[A-ZÀ-Ú]/.test(msg) && !/fetch|network|edge function|non-2xx/i.test(msg) ? msg : 'Não deu certo agora. Tente de novo em alguns minutos.';
}

const revendas = (n: number) => (n === 1 ? '1 Revenda' : `${n} Revendas`);

function Formulario({ p }: { p: PrecoPadrao }) {
  const [valor, setValor] = useState(p.centavos ? (p.centavos / 100).toFixed(2).replace('.', ',') : '');
  const definir = useDefinirAtacadoPadrao();
  const centavos = centavosDigitados(valor);
  const valido = centavos !== null && centavos >= 100 && centavos <= 100_000;
  return (
    <div className="space-y-3 text-sm">
      <p data-testid="preco-padrao-atual">
        {p.centavos === null
          ? 'Ainda não há preço padrão. Sem ele, só a Revenda com preço próprio pode ter a assinatura criada.'
          : `Hoje: ${reais(p.centavos)} por Conta de cliente, por mês${p.mudadoEm ? `, desde ${dia(p.mudadoEm)}` : ''}.`}
      </p>
      <p className="text-xs text-muted-foreground">
        Seguem o padrão: {revendas(p.seguem)}. Com preço próprio: {revendas(p.comPrecoProprio)}.
      </p>
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5">
          <Label htmlFor="atacado-padrao">Preço padrão por Conta de cliente, por mês</Label>
          <DicaDoCampo
            rotulo="Preço padrão por Conta"
            texto="Vale para toda Revenda sem preço próprio, de R$ 1,00 a R$ 1.000,00. Trocar muda a cobrança de todas elas a partir da próxima fatura, sem cobrança proporcional."
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Input
            id="atacado-padrao"
            inputMode="decimal"
            className="w-36"
            placeholder="49,90"
            value={valor}
            onChange={(e) => setValor(e.target.value)}
          />
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!valido || definir.isPending || centavos === p.centavos || !p.configurado}
            onClick={() =>
              definir.mutate(
                { centavos: centavos as number },
                {
                  onSuccess: (r) =>
                    toast.success('Preço padrão salvo', {
                      description:
                        r.pendentes > 0
                          ? `Vale da próxima fatura. ${revendas(r.pendentes)} ainda vai trocar no Stripe em alguns minutos.`
                          : 'Vale da próxima fatura para toda Revenda que segue o padrão.',
                    }),
                  onError: (e) => {
                    logger.error('Definir preço padrão falhou', { erro: String((e as Error)?.message ?? '') });
                    toast.error(erroDaAcao(e));
                  },
                },
              )
            }
          >
            {definir.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Salvar preço padrão
          </Button>
        </div>
        {!valido && valor.trim() !== '' && <p className="text-xs text-destructive">De R$ 1,00 a R$ 1.000,00.</p>}
        {!p.configurado && (
          <p className="text-xs text-muted-foreground">A cobrança das Revendas ainda não está ligada no servidor.</p>
        )}
      </div>
      {p.historico.length > 0 && (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Histórico do preço padrão ({p.historico.length})</summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {p.historico.map((h) => (
              <li key={`${h.em}-${h.depois ?? ''}`}>
                {dia(h.em)}: {h.antes === null ? 'definido' : `de ${reais(h.antes)} para`} {reais(h.depois)}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export function PrecoPadraoPorConta() {
  const padrao = usePrecoPadrao();
  const p = padrao.data ?? null;
  return (
    <Card data-testid="preco-padrao-por-conta">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Preço padrão por Conta</CardTitle>
        <CardDescription>
          O preço de atacado por Conta de cliente ativa de toda Revenda que não tem preço próprio. O preço próprio de uma
          Revenda fica na janela Cobrança dela.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {padrao.isLoading && <Skeleton className="h-24 w-full" />}
        {padrao.isError && <p className="text-sm text-destructive">{erroDaAcao(padrao.error)}</p>}
        {p && <Formulario key={p.centavos ?? 'sem'} p={p} />}
      </CardContent>
    </Card>
  );
}
