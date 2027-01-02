/**
 * Configurações › Assinatura de uma Conta de cliente de Revenda (F6).
 *
 * A Conta criada por uma Revenda não tem assinatura, teste grátis nem nota
 * fiscal no sistema: ela funciona enquanto a Revenda paga (o servidor também
 * recusa o checkout, create-checkout-session). Aqui só se diz com quem falar,
 * com o nome e o suporte da Revenda (marca_da_minha_revenda), sem preço.
 */
import { Building2, Mail, MessageCircle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useMarcaDaMinhaRevenda } from '@/lib/revenda/marcaDaMinhaRevenda';

export function AssinaturaDaRevenda({ lojasIncluidas }: { lojasIncluidas: number }) {
  const marca = useMarcaDaMinhaRevenda(true);
  const nome = marca.data?.nome ?? null;
  const comQuem = nome ? `o suporte de ${nome}` : 'a empresa que contratou o sistema para você';

  return (
    <Card data-testid="assinatura-da-revenda">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Building2 className="h-4 w-4" />
          Plano da sua Conta
        </CardTitle>
        <CardDescription>
          {nome ? (
            <>Sua Conta é atendida por <strong>{nome}</strong>.</>
          ) : (
            <>Sua Conta é atendida pela empresa que contratou o sistema para você.</>
          )}{' '}
          Não há assinatura nem pagamento para fazer aqui.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          O plano inclui {lojasIncluidas} Lojas. Para mudar o plano, contratar mais Lojas ou tirar dúvidas de cobrança,
          fale com {comQuem}.
        </p>
        {marca.isLoading ? (
          <Skeleton className="h-10 w-full" />
        ) : marca.data?.email || marca.data?.whatsapp ? (
          <div className="space-y-2 rounded-md border bg-muted/40 p-3">
            {marca.data?.email ? (
              <a href={`mailto:${marca.data.email}`} className="inline-flex items-center gap-2 text-xs text-brand-primary hover:underline">
                <Mail className="h-3.5 w-3.5" />
                {marca.data.email}
              </a>
            ) : null}
            {marca.data?.whatsapp ? (
              <a
                href={marca.data.whatsapp}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-xs text-brand-primary hover:underline"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                Falar pelo WhatsApp
              </a>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
