import { useState } from 'react';
import { AlertTriangle, Barcode, CreditCard, Loader2 } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import {
  assinarPorBoleto,
  TEXTO_SEM_TESTE,
  type ResultadoDaAssinaturaPorBoleto,
} from '@/lib/billing/boletoNaTela';

export type FormaDePagamento = 'cartao' | 'boleto';

interface EscolhaProps {
  forma: FormaDePagamento;
  onChange: (forma: FormaDePagamento) => void;
  /** Linha de apoio do cartão (ex.: "Teste grátis de 7 dias"). */
  notaCartao: string;
  /** Prefixo dos ids, para duas escolhas na mesma página não colidirem. */
  id?: string;
}

/**
 * "Cartão" ou "Boleto". Aparece só quando o servidor diz que a Conta pode
 * pagar por boleto (cobranca-boleto › estado, liberado). Com Boleto, a linha
 * de que não há teste grátis e de quando o acesso libera.
 */
export function EscolhaDaForma({ forma, onChange, notaCartao, id = 'forma' }: EscolhaProps) {
  const opcoes = [
    { valor: 'cartao' as const, rotulo: 'Cartão', nota: notaCartao, Icone: CreditCard },
    { valor: 'boleto' as const, rotulo: 'Boleto', nota: 'Pague no app do banco. O boleto vale 5 dias.', Icone: Barcode },
  ];
  return (
    <fieldset className="space-y-2" data-testid="forma-de-pagamento">
      <legend className="mb-2 text-sm font-medium">Como você quer pagar?</legend>
      <RadioGroup
        value={forma}
        onValueChange={(v) => onChange(v === 'boleto' ? 'boleto' : 'cartao')}
        className="grid gap-2 sm:grid-cols-2"
      >
        {opcoes.map(({ valor, rotulo, nota, Icone }) => (
          <Label
            key={valor}
            htmlFor={`${id}-${valor}`}
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-md border p-3 font-normal',
              forma === valor ? 'border-primary bg-primary/5' : 'border-border',
            )}
          >
            <RadioGroupItem id={`${id}-${valor}`} value={valor} className="mt-0.5" />
            <span className="space-y-0.5">
              <span className="flex items-center gap-1.5 font-medium">
                <Icone className="h-4 w-4" aria-hidden="true" />
                {rotulo}
              </span>
              <span className="block text-xs text-muted-foreground">{nota}</span>
            </span>
          </Label>
        ))}
      </RadioGroup>
      {forma === 'boleto' ? (
        <p className="rounded-md border bg-muted/40 p-3 text-sm" data-testid="boleto-sem-teste">
          {TEXTO_SEM_TESTE}
        </p>
      ) : null}
    </fieldset>
  );
}

interface GerarProps {
  /** Lojas extras que vão junto na assinatura (aba Assinatura). */
  extraSlots?: number;
  /** Travado por fora (dados da nota faltando). */
  desabilitado?: boolean;
  onPronto: (r: ResultadoDaAssinaturaPorBoleto) => void | Promise<unknown>;
  rotulo?: string;
  id?: string;
}

/**
 * O cupom (opcional) e "Gerar boleto". O servidor confere o cupom no Stripe,
 * cria a assinatura sem teste grátis e devolve o boleto; com cupom de 100%,
 * a assinatura já nasce paga e não há boleto.
 */
export function GerarBoletoDaAssinatura({ extraSlots, desabilitado, onPronto, rotulo = 'Gerar boleto', id = 'boleto' }: GerarProps) {
  const [cupom, setCupom] = useState('');
  const [gerando, setGerando] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);

  const gerar = async () => {
    setFalha(null);
    setGerando(true);
    try {
      const r = await assinarPorBoleto({ extraSlots, cupom });
      await onPronto(r);
    } catch (e) {
      setFalha(e instanceof Error && e.message ? e.message : 'Não foi possível gerar o boleto. Tente de novo em alguns minutos.');
    } finally {
      setGerando(false);
    }
  };

  return (
    <div className="space-y-3" data-testid="gerar-boleto">
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-cupom`}>Cupom de desconto (opcional)</Label>
        <Input
          id={`${id}-cupom`}
          value={cupom}
          onChange={(e) => setCupom(e.target.value)}
          maxLength={64}
          autoComplete="off"
          autoCapitalize="characters"
        />
      </div>
      {falha ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Boleto não gerado</AlertTitle>
          <AlertDescription>{falha}</AlertDescription>
        </Alert>
      ) : null}
      <Button
        onClick={gerar}
        disabled={gerando || desabilitado}
        className="w-full gap-2 bg-success text-success-foreground hover:bg-success/90"
      >
        {gerando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Barcode className="h-4 w-4" aria-hidden="true" />}
        {rotulo}
      </Button>
    </div>
  );
}
