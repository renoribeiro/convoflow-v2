/**
 * A tela de bloqueio de uma Conta de cliente de Revenda (F5).
 *
 * Aparece no lugar da PaywallScreen comum para TODO cargo quando a Conta é de
 * uma Revenda, seja qual for o motivo do bloqueio. Regra dos donos: o cliente
 * da Revenda nunca vê cobrança nem preço do ConvoFlow, e o suporte é o da
 * Revenda. Por isso aqui não há plano, preço, Stripe, dados da nota fiscal nem
 * o nome do ConvoFlow. A tela também não diz que a Revenda está em atraso: o
 * cliente só fica sabendo que o acesso está suspenso e com quem falar.
 *
 * A marca vem da Conta (marca_da_minha_revenda), não do endereço aberto.
 *
 * F6: quando foi a própria Revenda que suspendeu a Conta (cliente que não
 * pagou a Revenda, por exemplo), a tela diz isso com o nome dela. Quando é o
 * atraso da Revenda com o sistema, continua só "Acesso suspenso".
 */
import { Loader2, Lock, Mail, MessageCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { FeatureHelp } from '@/components/shared/FeatureHelp';
import { urlDoArquivoDaMarca, type MarcaDaMinhaRevenda } from '@/lib/revenda/marcaDaMinhaRevenda';

interface Props {
  marca: MarcaDaMinhaRevenda;
  cargo: string | null;
  /** Nome da Conta (Gerente) ou da Loja (Gestor e Atendente), se houver. */
  nome: string | null;
  ehConta: boolean;
  reconferindo: boolean;
  aoReconferir: () => void;
}

export function BloqueioDaRevenda({ marca, cargo, nome, ehConta, reconferindo, aoReconferir }: Props) {
  const logo = urlDoArquivoDaMarca(marca.logoPath);
  const logoEscuro = urlDoArquivoDaMarca(marca.logoEscuroPath) ?? logo;
  const comQuem = marca.nome ? `o suporte de ${marca.nome}` : 'a empresa que contratou o sistema para você';
  const ehGerente = cargo === 'gerente';

  return (
    <>
      <CardHeader className="text-center" data-testid="bloqueio-da-revenda">
        {logo ? (
          <div className="mx-auto mb-3 flex h-12 items-center justify-center">
            <img src={logo} alt={marca.nome ?? ''} className="h-12 max-w-[14rem] object-contain dark:hidden" />
            <img src={logoEscuro ?? logo} alt={marca.nome ?? ''} className="hidden h-12 max-w-[14rem] object-contain dark:block" />
          </div>
        ) : marca.nome ? (
          <p className="mb-3 font-display text-xl font-extrabold">{marca.nome}</p>
        ) : null}
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
          <Lock className="h-7 w-7 text-muted-foreground" />
        </div>
        <div className="flex items-center justify-center gap-1.5">
          <CardTitle className="text-2xl">{marca.contaSuspensa ? 'Conta suspensa' : 'Acesso suspenso'}</CardTitle>
          <FeatureHelp helpKey="page:paywall-revenda" docsLink={false} />
        </div>
        <CardDescription>
          {marca.contaSuspensa ? (
            <span data-testid="suspensa-pela-revenda">
              {nome ? (
                <>
                  {marca.nome ? <strong>{marca.nome}</strong> : 'A empresa que contratou o sistema para você'} suspendeu
                  o acesso da {ehConta ? 'Conta' : 'Conta responsável pela Loja'} <strong>{nome}</strong>.{' '}
                </>
              ) : (
                <>{marca.nome ? <strong>{marca.nome}</strong> : 'A empresa que contratou o sistema para você'} suspendeu o acesso da sua Conta. </>
              )}
              {ehGerente ? `Para liberar, fale com ${comQuem}.` : `Fale com o Gerente da Conta ou com ${comQuem}.`}
            </span>
          ) : ehGerente ? (
            <>
              {nome && ehConta ? (
                <>
                  O acesso da Conta <strong>{nome}</strong> está suspenso no momento.{' '}
                </>
              ) : (
                <>O acesso da sua Conta está suspenso no momento. </>
              )}
              Para liberar, fale com {comQuem}.
            </>
          ) : (
            <>
              {nome ? (
                <>
                  O acesso da Conta responsável {ehConta ? 'por' : 'pela Loja'} <strong>{nome}</strong> está suspenso
                  no momento.{' '}
                </>
              ) : (
                <>O acesso da Conta a que você pertence está suspenso no momento. </>
              )}
              Fale com o Gerente da Conta ou com {comQuem}.
            </>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Nada foi apagado. As mensagens dos seus clientes continuam chegando e ficam guardadas. Assim que o acesso
          voltar, todas as Lojas da Conta abrem juntas.
        </p>

        {marca.email || marca.whatsapp ? (
          <div className="space-y-2 rounded-md border bg-muted/40 p-3" data-testid="suporte-da-revenda">
            <p className="text-xs font-medium">{marca.nome ? `Suporte de ${marca.nome}` : 'Suporte'}</p>
            {marca.email ? (
              <a
                href={`mailto:${marca.email}`}
                className="inline-flex items-center gap-2 text-xs text-brand-primary hover:underline"
              >
                <Mail className="h-3.5 w-3.5" />
                {marca.email}
              </a>
            ) : null}
            {marca.whatsapp ? (
              <a
                href={marca.whatsapp}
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

        <Button variant="outline" onClick={aoReconferir} disabled={reconferindo} className="w-full gap-2">
          {reconferindo ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          Reconferir acesso
        </Button>
      </CardContent>
    </>
  );
}
