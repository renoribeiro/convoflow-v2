/**
 * Painel da Revenda › aba Pagamento (F4). O que a Revenda vê da própria
 * cobrança: o plano (preço da marca + Contas ativas x preço por Conta), as
 * Contas que entram na cobrança, a próxima fatura, as faturas, o cartão
 * (cadastrar ou trocar pelo portal do Stripe) e pagar uma fatura em aberto.
 * A situação do pagamento (tolerância de 7 dias) continua da F5.
 *
 * Tudo pela função revenda-cobranca, que só devolve a Revenda do login.
 */
import { useState } from 'react';
import { toast } from 'sonner';
import { CreditCard, FileText, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { FaturasDaRevenda } from '@/components/revenda/FaturasDaRevenda';
import { DadosFiscaisDaRevenda } from '@/components/revenda/DadosFiscaisDaRevenda';
import { logger } from '@/lib/logger';
import { avisoDaCidade, fraseDoCnpjEmOutraCidade, textoDaNotaParada } from '@/lib/billing/dadosFiscais';
import { dataCurta, fraseDoPagamento, type PainelDaRevenda } from '@/lib/revenda/painel';
import {
  SITUACAO_DA_ASSINATURA,
  dia,
  faturasEsperandoDados,
  fraseDaMarca,
  fraseDoPlano,
  reais,
  useAbrirPortal,
  useDadosFiscaisDaRevenda,
  usePagarPendente,
  useResumoDaCobranca,
} from '@/lib/revenda/cobranca';

function erroDaAcao(e: unknown): string {
  const msg = (e as Error)?.message ?? '';
  return msg && /^[A-ZÀ-Ú]/.test(msg) && !/fetch|network|edge function|non-2xx/i.test(msg) ? msg : 'Não deu certo agora. Tente de novo em alguns minutos.';
}

export function PagamentoDoPainel({ painel }: { painel: PainelDaRevenda }) {
  const resumo = useResumoDaCobranca();
  const portal = useAbrirPortal();
  const pagar = usePagarPendente();
  const [fiscais, setFiscais] = useState(false);
  // A cidade da Receita (E0244 e E0245): a nota parada e o CNPJ em outra cidade.
  const dadosFiscais = useDadosFiscaisDaRevenda(undefined, true);
  const parada = textoDaNotaParada(dadosFiscais.data?.linha);
  const outraCidade = avisoDaCidade(dadosFiscais.data?.linha);
  const r = resumo.data ?? null;
  const aberta = r?.faturas.find((f) => f.situacao === 'open') ?? null;
  const esperandoDados = r ? faturasEsperandoDados(r.faturas) : [];
  const s = r?.assinatura?.situacao ? SITUACAO_DA_ASSINATURA[r.assinatura.situacao] : null;

  const abrirPortal = () =>
    portal.mutate(undefined, {
      onSuccess: (url) => window.location.assign(url),
      onError: (e) => {
        logger.error('Abrir o portal do cartão falhou', { erro: String((e as Error)?.message ?? '') });
        toast.error(erroDaAcao(e));
      },
    });

  return (
    <div className="space-y-4">
      {(parada || outraCidade?.tipo === 'cnpj_em_outra_cidade') && (
        <div className="space-y-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm" role="status" data-testid="nota-parada-pela-cidade">
          <p className="text-destructive">
            {parada ?? (outraCidade?.tipo === 'cnpj_em_outra_cidade' ? fraseDoCnpjEmOutraCidade(outraCidade.cidade, outraCidade.uf) : '')}
          </p>
          <Button type="button" size="sm" variant="outline" onClick={() => setFiscais(true)}>
            <FileText className="h-4 w-4" />
            Dados da nota fiscal
          </Button>
        </div>
      )}
      {esperandoDados.length > 0 && (
        <div className="space-y-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-sm" role="status" data-testid="nota-esperando-dados">
          <p className="font-medium">
            {esperandoDados.length === 1
              ? 'A nota fiscal de uma fatura paga está esperando os dados fiscais da sua Revenda.'
              : `As notas fiscais de ${esperandoDados.length} faturas pagas estão esperando os dados fiscais da sua Revenda.`}
          </p>
          {esperandoDados[0]?.notaFiscal?.motivo && <p>{esperandoDados[0].notaFiscal.motivo}</p>}
          <p className="text-muted-foreground">Preencha em "Dados da nota fiscal". A nota sai sozinha em alguns minutos, sem pagar de novo.</p>
          <Button type="button" size="sm" onClick={() => setFiscais(true)}>
            <FileText className="h-4 w-4" />
            Preencher dados da nota fiscal
          </Button>
        </div>
      )}
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2 text-base">
            Plano da sua Revenda
            {s && <StatusBadge status={s.tom}>{s.rotulo}</StatusBadge>}
          </CardTitle>
          <CardDescription>{fraseDaMarca(r?.marcaCentavos ?? null)}, mais o preço combinado por Conta de cliente ativa.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          {resumo.isLoading && <Skeleton className="h-20 w-full" />}
          {resumo.isError && <p className="text-destructive">{erroDaAcao(resumo.error)}</p>}
          {r && (
            <>
              <p data-testid="plano-da-revenda">{fraseDoPlano(r)}</p>
              <ul className="space-y-1 text-muted-foreground">
                <li data-testid="contas-na-cobranca">Contas ativas que entram na cobrança: {r.contasAtivas}</li>
                {r.proximaFatura ? (
                  <li data-testid="proxima-fatura">
                    Próxima fatura: {reais(r.proximaFatura.centavos)}
                    {r.proximaFatura.em ? ` em ${dia(r.proximaFatura.em)}` : ''}
                  </li>
                ) : (
                  <li>A assinatura ainda não foi criada pela equipe do sistema.</li>
                )}
              </ul>
              <p className="text-xs text-muted-foreground">
                Conta criada no meio do mês entra na fatura seguinte. Conta suspensa sai da fatura seguinte. Nada é cobrado
                proporcional.
              </p>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Situação do pagamento</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p data-testid="frase-do-pagamento">{fraseDoPagamento(painel)}</p>
          {painel.emAtraso && !painel.bloqueando && (
            <p className="text-muted-foreground">Bloqueio dos clientes em: {dataCurta(painel.bloqueiaEm)}</p>
          )}
          {aberta && (
            <div className="space-y-2 rounded-md border border-warning/30 bg-warning/10 p-3" data-testid="fatura-em-aberto">
              <p>
                Fatura em aberto: {reais(aberta.valorCentavos)}. Troque o cartão, se for o caso, e pague agora. Quando o
                pagamento entra, as suas Contas voltam na hora.
              </p>
              <Button
                type="button"
                size="sm"
                disabled={pagar.isPending}
                onClick={() =>
                  pagar.mutate(undefined, {
                    onSuccess: (p) =>
                      p.pagas > 0
                        ? toast.success('Pagamento aprovado', { description: 'Em instantes a situação fica em dia.' })
                        : toast.error('O cartão recusou o pagamento. Troque o cartão e tente de novo.'),
                    onError: (e) => toast.error(erroDaAcao(e)),
                  })
                }
              >
                {pagar.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Pagar agora
              </Button>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            A tolerância é de 7 dias. No dia 8 de atraso, as Contas dos seus clientes param; quando o pagamento entra, todas
            voltam na hora.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cartão e nota fiscal</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p data-testid="cartao-da-revenda">
            {r?.cartao ? `Cartão cadastrado: ${r.cartao.marca ?? 'cartão'} final ${r.cartao.final ?? '****'}` : 'Nenhum cartão cadastrado.'}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant={r?.cartao ? 'outline' : 'default'} disabled={portal.isPending || !r} onClick={abrirPortal}>
              {portal.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
              {r?.cartao ? 'Trocar cartão' : 'Cadastrar cartão'}
            </Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setFiscais(true)}>
              <FileText className="h-4 w-4" />
              Dados da nota fiscal
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            O cartão é cadastrado na página segura do Stripe. A nota fiscal sai em nome da sua Revenda, uma por fatura paga, com
            a taxa da marca e as Contas de cliente cobradas. Sem os dados fiscais, a nota espera até você preencher.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Faturas</CardTitle>
        </CardHeader>
        <CardContent>{r ? <FaturasDaRevenda faturas={r.faturas} /> : <Skeleton className="h-16 w-full" />}</CardContent>
      </Card>

      {fiscais && <DadosFiscaisDaRevenda nome={painel.nome} aberta aoFechar={() => setFiscais(false)} />}
    </div>
  );
}
