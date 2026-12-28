// =============================================================================
// Tela de bloqueio do Gerente quando NÃO é para assinar de novo
// =============================================================================
// AssinaturaAindaAberta: a assinatura antiga ainda vive no Stripe (mensalidade
// em aberto, primeiro pagamento sem terminar). O servidor recusa uma segunda
// (_shared/assinatura-viva.ts); a saída é pagar o que está em aberto, pela
// página do Stripe (manage-subscription › open_invoice), ou trocar o cartão.
//
// ErroAoLerOBoleto: a leitura do boleto falhou. Sem ela não dá para saber se a
// Conta já tem um boleto em aberto, então a tela não oferece "Assinar agora".
// =============================================================================

import { useState } from 'react';
import { AlertTriangle, CreditCard, ExternalLink, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { gerenciarAssinatura } from '@/lib/billing/manageSubscription';
import { SUPORTE_EMAIL } from '@/lib/billing/checkout';

export const TEXTO_ASSINATURA_EM_ABERTO =
  'Não é preciso assinar de novo, e uma assinatura nova não é aceita enquanto esta existir. Pague a mensalidade em aberto, com o cartão que quiser: o acesso volta assim que o pagamento for confirmado.';
export const TEXTO_PRIMEIRO_PAGAMENTO =
  'O primeiro pagamento da assinatura ainda não terminou. Conclua o pagamento em aberto. Se ele não for concluído, é desfeito sozinho em até 1 dia, e aí dá para assinar de novo.';
export const TEXTO_ASSINATURA_CANCELADA =
  `A assinatura antiga foi cancelada e não volta: a nova é separada. Se a antiga deixou uma mensalidade em aberto, ela continua devida, mas não é cobrada sozinha no cartão novo. Para acertar a antiga, escreva para ${SUPORTE_EMAIL}.`;
export const TEXTO_ERRO_DO_BOLETO =
  'Tente de novo em alguns minutos. Enquanto isso, não assine de novo: se a Conta já tem um boleto, uma segunda assinatura cobraria duas vezes.';

export function AssinaturaAindaAberta({ status }: { status: string | null | undefined }) {
  const [ocupado, setOcupado] = useState<'pagar' | 'cartao' | null>(null);
  const [falha, setFalha] = useState<string | null>(null);

  const abrir = async (acao: 'open_invoice' | 'card_portal') => {
    setOcupado(acao === 'open_invoice' ? 'pagar' : 'cartao');
    setFalha(null);
    try {
      const r = await gerenciarAssinatura(acao);
      if (!r.url) throw new Error('O Stripe não devolveu a página. Tente de novo em alguns minutos.');
      window.location.href = r.url;
    } catch (e) {
      setFalha(e instanceof Error ? e.message : 'Não foi possível abrir agora. Tente de novo em alguns minutos.');
      setOcupado(null);
    }
  };

  return (
    <div className="space-y-3" data-testid="assinatura-em-aberto">
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>{status === 'incomplete' ? 'O primeiro pagamento não terminou' : 'A sua assinatura continua de pé'}</AlertTitle>
        <AlertDescription>{status === 'incomplete' ? TEXTO_PRIMEIRO_PAGAMENTO : TEXTO_ASSINATURA_EM_ABERTO}</AlertDescription>
      </Alert>
      {falha ? (
        <Alert variant="destructive">
          <AlertTitle>Não abriu</AlertTitle>
          <AlertDescription>{falha}</AlertDescription>
        </Alert>
      ) : null}
      <Button
        onClick={() => abrir('open_invoice')}
        disabled={ocupado !== null}
        className="w-full gap-2 bg-success hover:bg-success/90 text-success-foreground"
      >
        {ocupado === 'pagar' ? <Loader2 className="w-4 h-4 animate-spin" /> : <ExternalLink className="w-4 h-4" />}
        Pagar o que está em aberto
      </Button>
      {status !== 'incomplete' ? (
        <Button variant="outline" onClick={() => abrir('card_portal')} disabled={ocupado !== null} className="w-full gap-2">
          {ocupado === 'cartao' ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
          Atualizar cartão
        </Button>
      ) : null}
    </div>
  );
}

export function ErroAoLerOBoleto({ onTentar }: { onTentar: () => unknown }) {
  const [tentando, setTentando] = useState(false);
  return (
    <div className="space-y-3" data-testid="erro-ao-ler-boleto">
      <Alert variant="destructive">
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>Não conseguimos ler a cobrança da sua Conta</AlertTitle>
        <AlertDescription>{TEXTO_ERRO_DO_BOLETO}</AlertDescription>
      </Alert>
      <Button
        variant="outline"
        className="w-full gap-2"
        disabled={tentando}
        onClick={async () => {
          setTentando(true);
          try {
            await onTentar();
          } finally {
            setTentando(false);
          }
        }}
      >
        {tentando ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
        Tentar de novo
      </Button>
    </div>
  );
}
