import { useState, type ReactNode } from 'react';
import { AlertTriangle, Barcode, CalendarClock, Eye, EyeOff, Loader2, RefreshCw } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { FeatureHelp } from '@/components/shared/FeatureHelp';
import { BoletoDetalhes } from '@/components/billing/BoletoDetalhes';
import { useToast } from '@/hooks/use-toast';
import {
  BOLETO_NA_AJUDA,
  gerarNovoBoleto,
  situacaoDoBoleto,
  TEXTO_ADICIONAIS_TRAVADOS,
  type BoletoNaTela,
  type EstadoDoBoleto,
} from '@/lib/billing/boletoNaTela';

interface Props {
  estado: EstadoDoBoleto;
  /** A Conta tem assinatura que libera (cartão ou boleto). */
  temAssinatura: boolean;
  /** Dentro de um cartão próprio (aba Assinatura) ou solto (tela de bloqueio). */
  comCartao?: boolean;
  /** Abre o boleto já mostrando o código (logo depois de gerar). */
  detalhesAbertos?: boolean;
  /** Depois de "Gerar novo boleto": a tela relê o estado. */
  onMudou?: (boleto: BoletoNaTela) => void | Promise<unknown>;
}

/**
 * A situação do boleto da Conta em palavras simples ("Boleto aguardando
 * pagamento", "Boleto vencido, gere um novo", "Acesso bloqueado por falta de
 * pagamento", "Pago"), os dias até o bloqueio, por que os adicionais estão
 * travados e os botões "Ver boleto" e "Gerar novo boleto" quando cabem. A
 * mesma peça na aba Assinatura e na tela de bloqueio: o Gerente paga e volta
 * a usar sem falar com ninguém.
 */
export function BoletoDaConta({ estado, temAssinatura, comCartao = true, detalhesAbertos = false, onMudou }: Props) {
  const { toast } = useToast();
  const [ver, setVer] = useState(detalhesAbertos);
  const [gerando, setGerando] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);

  const situacao = situacaoDoBoleto(estado, { temAssinatura });
  if (!situacao) return null;
  const b = estado.boleto;

  const gerar = async () => {
    setFalha(null);
    setGerando(true);
    try {
      const r = await gerarNovoBoleto();
      setVer(true);
      toast(
        r.situacao === 'pago'
          ? { title: 'Este boleto já foi pago', description: 'O pagamento foi confirmado. Não é preciso gerar outro.' }
          : r.situacao === 'novo'
            ? { title: 'Boleto novo gerado', description: 'Pague o boleto novo. O vencido não vale mais.' }
            : { title: 'O boleto ainda vale', description: 'Use o mesmo boleto: ele ainda não venceu.' },
      );
      await onMudou?.(r.boleto);
    } catch (e) {
      setFalha(e instanceof Error ? e.message : 'Não foi possível gerar um novo boleto. Tente de novo em alguns minutos.');
    } finally {
      setGerando(false);
    }
  };

  const conteudo: ReactNode = (
    <div className="space-y-4" data-testid="boleto-da-conta" data-situacao={situacao.chave}>
      <div className="flex items-center gap-2">
        <StatusBadge status={situacao.tom}>{situacao.titulo}</StatusBadge>
        {!comCartao ? <FeatureHelp helpKey="page:boleto" docsLink={BOLETO_NA_AJUDA} /> : null}
      </div>
      <p className="text-sm text-muted-foreground">{situacao.descricao}</p>

      {situacao.bloqueio ? (
        <Alert data-testid="boleto-dias-para-bloqueio">
          <CalendarClock className="h-4 w-4" />
          <AlertDescription>{situacao.bloqueio.frase}</AlertDescription>
        </Alert>
      ) : null}

      {situacao.adicionaisTravados ? (
        <Alert data-testid="adicionais-travados">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Adicionais travados</AlertTitle>
          <AlertDescription>{TEXTO_ADICIONAIS_TRAVADOS}</AlertDescription>
        </Alert>
      ) : null}

      {b && (b.boleto_valendo || b.pode_gerar_novo) ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          {b.boleto_valendo ? (
            <Button variant="outline" className="gap-2" aria-expanded={ver} onClick={() => setVer((v) => !v)}>
              {ver ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
              {ver ? 'Esconder boleto' : 'Ver boleto'}
            </Button>
          ) : null}
          {b.pode_gerar_novo ? (
            <Button onClick={gerar} disabled={gerando} className="gap-2">
              {gerando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <RefreshCw className="h-4 w-4" aria-hidden="true" />}
              Gerar novo boleto
            </Button>
          ) : null}
        </div>
      ) : null}

      {b && b.boleto_valendo && ver ? <BoletoDetalhes boleto={b} /> : null}

      {falha ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Boleto não gerado</AlertTitle>
          <AlertDescription>{falha}</AlertDescription>
        </Alert>
      ) : null}
    </div>
  );

  if (!comCartao) return conteudo;
  return (
    <Card data-testid="cartao-boleto">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Barcode className="h-5 w-5" aria-hidden="true" />
          Pagamento por boleto
          <FeatureHelp helpKey="page:boleto" docsLink={BOLETO_NA_AJUDA} />
        </CardTitle>
        <CardDescription>A situação do boleto da Conta e o que fazer agora</CardDescription>
      </CardHeader>
      <CardContent>{conteudo}</CardContent>
    </Card>
  );
}
