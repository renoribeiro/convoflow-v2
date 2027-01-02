/**
 * Administração › Marcas › cartão da Revenda › Cobrança (Revenda, fase F4).
 *
 * A Revenda segue o preço padrão por Conta (Administração › Marcas, quadro
 * "Preço padrão por Conta") ou tem um preço só dela, que o Superadmin define
 * aqui (e pode voltar ao padrão). Aqui ele também preenche os dados da nota,
 * cria a assinatura no Stripe (marca + "Conta de cliente" x Contas ativas,
 * com o preço da marca lido do Stripe) e acompanha a próxima fatura, as
 * faturas e o histórico do preço. Tudo pela função revenda-cobranca; a quantidade segue
 * sozinha as Contas ativas (gatilho no banco), sem proporcional.
 *
 * "Marcar como paga" e "Marcar em atraso" continuam no quadro Pagamento (F5),
 * para corrigir à mão; o Stripe usa a mesma porta.
 */
import { useState } from 'react';
import { toast } from 'sonner';
import { CreditCard, FileText, Loader2, RefreshCw, Save, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { DicaDoCampo } from '@/components/shared/DicaDoCampo';
import { FaturasDaRevenda } from '@/components/revenda/FaturasDaRevenda';
import { DadosFiscaisDaRevenda } from '@/components/revenda/DadosFiscaisDaRevenda';
import { logger } from '@/lib/logger';
import {
  SITUACAO_DA_ASSINATURA,
  centavosDigitados,
  dia,
  etapaDaCobranca,
  faturasEsperandoDados,
  fraseDaMarca,
  fraseDoPlano,
  reais,
  useCriarAssinatura,
  useDefinirAtacado,
  useResumoDaCobranca,
  useSincronizarCobranca,
  useUsarAtacadoPadrao,
  type ResumoDaCobranca,
} from '@/lib/revenda/cobranca';

const FALTA: Record<string, string> = {
  nao_configurado: 'A cobrança das Revendas ainda não está ligada no servidor (faltam o preço da marca e o produto no Stripe).',
  sem_preco: 'Falta o preço por Conta de cliente: defina o preço padrão (quadro "Preço padrão por Conta") ou um preço só desta Revenda.',
  sem_dados: 'Faltam os dados da nota fiscal da Revenda.',
  sem_cartao: 'A Revenda ainda não cadastrou o cartão. Ela cadastra no painel dela, aba Pagamento, em "Cadastrar cartão".',
  pronta_para_criar: 'Tudo pronto. A primeira fatura é cobrada na hora, no cartão da Revenda.',
};

function erroDaAcao(e: unknown): string {
  const msg = (e as Error)?.message ?? '';
  return msg && /^[A-ZÀ-Ú]/.test(msg) && !/fetch|network|edge function|non-2xx/i.test(msg) ? msg : 'Não deu certo agora. Tente de novo em alguns minutos.';
}

function Situacao({ r }: { r: ResumoDaCobranca }) {
  const s = r.assinatura?.situacao ? SITUACAO_DA_ASSINATURA[r.assinatura.situacao] : null;
  return (
    <div className="space-y-2 rounded-md border p-3 text-sm" data-testid="cobranca-situacao">
      <div className="flex flex-wrap items-center gap-2">
        {s ? <StatusBadge status={s.tom}>{s.rotulo}</StatusBadge> : <StatusBadge status="neutral">Sem assinatura</StatusBadge>}
        {r.pendente.sincronizar && <StatusBadge status="warning">Contas mudaram: acertando no Stripe</StatusBadge>}
      </div>
      <p>{fraseDoPlano(r)}</p>
      <ul className="space-y-0.5 text-xs text-muted-foreground">
        <li>
          Contas ativas agora: {r.contasAtivas}
          {r.contasCobradas !== null && r.assinatura ? `. Na assinatura: ${r.contasCobradas}` : ''}
        </li>
        {r.proximaFatura && (
          <li>
            Próxima fatura: {reais(r.proximaFatura.centavos)}
            {r.proximaFatura.em ? ` em ${dia(r.proximaFatura.em)}` : ''}
          </li>
        )}
        <li>Cartão: {r.cartao ? `${r.cartao.marca ?? 'cartão'} final ${r.cartao.final ?? '****'}` : 'nenhum cadastrado'}</li>
        <li>Dados da nota: {r.dadosFiscais ? 'preenchidos' : 'faltam'}</li>
      </ul>
      {faturasEsperandoDados(r.faturas).length > 0 && (
        <p className="text-xs text-warning" data-testid="nota-esperando-dados">
          {faturasEsperandoDados(r.faturas).length === 1 ? 'Uma nota fiscal espera' : `${faturasEsperandoDados(r.faturas).length} notas fiscais esperam`} os
          dados fiscais da Revenda. {faturasEsperandoDados(r.faturas)[0]?.notaFiscal?.motivo ?? ''} Preencha em "Dados da nota fiscal": a nota sai
          sozinha em alguns minutos.
        </p>
      )}
      {r.pendente.erro && <p className="text-xs text-destructive">Última tentativa no Stripe: {r.pendente.erro}</p>}
    </div>
  );
}

function OrigemDoPreco({ r }: { r: ResumoDaCobranca }) {
  if (r.atacadoOrigem === 'proprio') {
    return (
      <p className="text-xs text-muted-foreground" data-testid="origem-do-preco">
        Preço só desta Revenda.{' '}
        {r.padraoCentavos !== null ? `O padrão hoje é ${reais(r.padraoCentavos)}.` : 'Ainda não há preço padrão.'}
      </p>
    );
  }
  if (r.atacadoOrigem === 'padrao') {
    return (
      <p className="text-xs text-muted-foreground" data-testid="origem-do-preco">
        Segue o preço padrão ({reais(r.atacadoCentavos)}). Quando o padrão muda, esta Revenda muda junto, da próxima fatura.
      </p>
    );
  }
  return (
    <p className="text-xs text-muted-foreground" data-testid="origem-do-preco">
      Ainda não há preço padrão nem preço só desta Revenda.
    </p>
  );
}

function PrecoPorConta({ revendaId, r }: { revendaId: string; r: ResumoDaCobranca }) {
  const proprio = r.atacadoOrigem === 'proprio' ? r.atacadoCentavos : null;
  const [valor, setValor] = useState(proprio ? (proprio / 100).toFixed(2).replace('.', ',') : '');
  const definir = useDefinirAtacado(revendaId);
  const voltar = useUsarAtacadoPadrao(revendaId);
  const centavos = centavosDigitados(valor);
  const valido = centavos !== null && centavos >= 100 && centavos <= 100_000;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <Label htmlFor={`atacado-${revendaId}`}>Preço só desta Revenda, por Conta de cliente, por mês</Label>
        <DicaDoCampo
          rotulo="Preço só desta Revenda"
          texto="Deixe vazio para seguir o preço padrão. Um preço aqui vale só para esta Revenda, de R$ 1,00 a R$ 1.000,00, a partir da próxima fatura, sem cobrança proporcional."
        />
      </div>
      <OrigemDoPreco r={r} />
      <div className="flex flex-wrap gap-2">
        <Input
          id={`atacado-${revendaId}`}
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
          disabled={!valido || definir.isPending || centavos === proprio || !r.configurado}
          onClick={() =>
            definir.mutate(
              { centavos: centavos as number },
              {
                onSuccess: () => toast.success('Preço por Conta salvo', { description: 'Vale da próxima fatura.' }),
                onError: (e) => {
                  logger.error('Definir preço de atacado falhou', { erro: String((e as Error)?.message ?? '') });
                  toast.error(erroDaAcao(e));
                },
              },
            )
          }
        >
          {definir.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Salvar preço
        </Button>
        {r.atacadoOrigem === 'proprio' && r.padraoCentavos !== null && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={voltar.isPending || !r.configurado}
            onClick={() =>
              voltar.mutate(
                {},
                {
                  onSuccess: () => toast.success('A Revenda voltou ao preço padrão', { description: 'Vale da próxima fatura.' }),
                  onError: (e) => {
                    logger.error('Voltar ao preço padrão falhou', { erro: String((e as Error)?.message ?? '') });
                    toast.error(erroDaAcao(e));
                  },
                },
              )
            }
          >
            {voltar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />}
            Voltar ao preço padrão
          </Button>
        )}
      </div>
      {!valido && valor.trim() !== '' && <p className="text-xs text-destructive">De R$ 1,00 a R$ 1.000,00.</p>}
      {r.historicoDoPreco.length > 0 && (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Histórico do preço ({r.historicoDoPreco.length})</summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {r.historicoDoPreco.map((h) => (
              <li key={`${h.em}-${h.depois ?? 'padrao'}`}>
                {dia(h.em)}:{' '}
                {h.depois === null
                  ? `voltou ao preço padrão${h.antes !== null ? ` (era ${reais(h.antes)})` : ''}`
                  : `${h.antes === null ? 'definido' : `de ${reais(h.antes)} para`} ${reais(h.depois)}`}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

export function CobrancaDaRevenda(props: { revendaId: string; nome: string; aberta: boolean; aoFechar: () => void }) {
  const { revendaId, nome, aberta, aoFechar } = props;
  const resumo = useResumoDaCobranca(revendaId, aberta);
  const criar = useCriarAssinatura(revendaId);
  const sincronizar = useSincronizarCobranca(revendaId);
  const [fiscais, setFiscais] = useState(false);
  const r = resumo.data ?? null;
  const etapa = r ? etapaDaCobranca(r) : null;
  const semAssinaturaViva = !!etapa && !['ativa', 'em_atraso'].includes(etapa);

  return (
    <Dialog open={aberta} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Cobrança de {nome}</DialogTitle>
          <DialogDescription>
            {fraseDaMarca(r?.marcaCentavos ?? null)}, mais o preço por Conta de cliente ativa. Conta criada, suspensa ou
            reativada muda a quantidade sozinha e vale da próxima fatura, sem cobrança proporcional.
          </DialogDescription>
        </DialogHeader>
        {resumo.isLoading && <Skeleton className="h-48 w-full" />}
        {resumo.isError && <p className="text-sm text-destructive">{erroDaAcao(resumo.error)}</p>}
        {r && (
          <div className="space-y-4">
            <Situacao r={r} />
            <PrecoPorConta key={`${r.atacadoOrigem ?? 'sem'}-${r.atacadoCentavos ?? 'sem'}`} revendaId={revendaId} r={r} />
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" onClick={() => setFiscais(true)}>
                <FileText className="h-4 w-4" />
                {r.dadosFiscais ? 'Dados da nota fiscal' : 'Preencher dados da nota fiscal'}
              </Button>
              {r.assinatura && !semAssinaturaViva && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={sincronizar.isPending}
                  onClick={() =>
                    sincronizar.mutate(undefined, {
                      onSuccess: () => toast.success('Quantidade conferida no Stripe'),
                      onError: (e) => toast.error(erroDaAcao(e)),
                    })
                  }
                >
                  {sincronizar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  Conferir quantidade agora
                </Button>
              )}
            </div>
            {semAssinaturaViva && etapa && (
              <div className="space-y-2 rounded-md border border-dashed p-3">
                <p className="text-sm font-medium">Assinatura</p>
                <p className="text-xs text-muted-foreground">{FALTA[etapa] ?? ''}</p>
                <Button
                  type="button"
                  size="sm"
                  disabled={etapa !== 'pronta_para_criar' || criar.isPending}
                  onClick={() =>
                    criar.mutate(undefined, {
                      onSuccess: () => toast.success('Assinatura criada', { description: 'A primeira fatura foi cobrada no cartão da Revenda.' }),
                      onError: (e) => {
                        logger.error('Criar assinatura da Revenda falhou', { erro: String((e as Error)?.message ?? '') });
                        toast.error(erroDaAcao(e));
                      },
                    })
                  }
                >
                  {criar.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
                  Criar assinatura
                </Button>
              </div>
            )}
            <div className="space-y-2">
              <p className="text-sm font-medium">Faturas</p>
              <FaturasDaRevenda faturas={r.faturas} revendaId={revendaId} />
            </div>
          </div>
        )}
        {fiscais && <DadosFiscaisDaRevenda revendaId={revendaId} nome={nome} aberta aoFechar={() => setFiscais(false)} />}
      </DialogContent>
    </Dialog>
  );
}
