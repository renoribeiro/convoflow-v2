import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { falhouSemDado } from '@/lib/query/estadoDaLista';
import { useEffect, useRef, useState } from 'react';
import { useMarca } from '@/lib/marca/atual';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Check, AlertTriangle, CreditCard, Loader2, Store, RotateCcw, XCircle } from 'lucide-react';
import { useTenant, useIsGerente, useIsSuperAdmin } from '@/contexts/TenantContext';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { mensagemDaEdgeFunction } from '@/lib/edgeFunctionError';
import { logger } from '@/lib/logger';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/lib/queryClient';
import { useTenant as useTenantCtx } from '@/contexts/TenantContext';
import { AssinaturaDaRevenda } from './AssinaturaDaRevenda';

// =============================================================================
// PLANO GERENTE — R$ 499,90/mês (inclui 5 lojas) + lojas extras R$ 99,90/mês
// -----------------------------------------------------------------------------
// Os rótulos do plano, a chave `CHECKOUT_ENABLED` e a chamada ao Stripe moram
// em `@/lib/billing/checkout`, não aqui. Antes esta tela e a PaywallScreen
// tinham cada uma a SUA constante `CHECKOUT_ENABLED`, com valores opostos — a
// tela que bloqueia não cobrava e a tela que cobra ficava atrás do bloqueio.
// Uma decisão, um arquivo.
// =============================================================================
import {
  criarSessaoDeCheckout,
  INCLUDED_SLOTS,
  PLAN_FEATURES,
  PLAN_NAME,
  PLAN_PRICE_LABEL,
  SLOT_PRICE_LABEL,
  SLOT_PRICE_CENTAVOS,
  emReais,
} from '@/lib/billing/checkout';
import { describeSubscription, type BadgeTone } from '@/lib/billing/subscriptionView';
import {
  linhasDaConfirmacao,
  rotuloDeAssinarComLojas,
  textoDaPrimeiraCobranca,
} from '@/lib/billing/primeiraCobranca';
import { TRIAL_OFFER_ENABLED } from '@/lib/billing/trialOffer';
import { subscriptionUnlocks } from '@/lib/access/tenantAccess';
import { ErroAoLerOBoleto } from '@/components/billing/PagarEmAberto';
import {
  cancelConfirmation,
  dataCurta,
  subscriptionActions,
} from '@/lib/billing/subscriptionActions';
import { gerenciarAssinatura, type ManageResponse } from '@/lib/billing/manageSubscription';
import { useDadosFiscais } from '@/hooks/useDadosFiscais';
import { useEstadoDoBoleto } from '@/hooks/useEstadoDoBoleto';
import { BoletoDaConta } from '@/components/billing/BoletoDaConta';
import { EscolhaDaForma, GerarBoletoDaAssinatura, type FormaDePagamento } from '@/components/billing/FormaDePagamento';
import {
  assinarPorBoleto,
  ESTADO_SEM_BOLETO,
  situacaoDoBoleto,
  type BoletoNaTela,
  type EstadoDoBoleto,
  type ResultadoDaAssinaturaPorBoleto,
} from '@/lib/billing/boletoNaTela';
import { DadosFiscaisCard } from '@/components/billing/DadosFiscaisCard';
import { CobrancasDaConta } from '@/components/billing/CobrancasDaConta';
import { useAuth } from '@/contexts/AuthContext';
import { AgentesIaAddonCard } from '@/components/settings/AgentesIaAddonCard';
import { ApiAddonCard } from '@/components/settings/ApiAddonCard';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { API_ADDON_PRICE_LABEL, API_ADDON_RELEASED } from '@/lib/api/release';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

/** Quanto esperar o stripe-webhook confirmar a mudança (a tela pergunta de 2 em 2 s). */
const ESPERA_WEBHOOK_MS = 30_000;
const INTERVALO_WEBHOOK_MS = 2_000;

/** Cor do selo por situação da assinatura. */
const BADGE_CLASS: Record<BadgeTone, string> = {
  ativo: 'bg-success hover:bg-success/90 text-success-foreground',
  teste: 'bg-info hover:bg-info/90 text-info-foreground',
  pendente: 'bg-warning hover:bg-warning/90 text-warning-foreground',
  nenhum: '',
};

export const SubscriptionSettings = () => {
  const emailSuporte = useMarca().suporte.email;
  const { tenant, profile } = useTenant();
  const { refreshTenant } = useTenantCtx();
  const queryClient = useQueryClient();
  const isGerente = useIsGerente();
  const isSuperAdmin = useIsSuperAdmin();
  const { user } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [buyingSlots, setBuyingSlots] = useState(false);
  // null = a pessoa ainda não escolheu: vale o padrão calculado mais abaixo.
  const [extraSlotsEscolhido, setExtraSlots] = useState<number | null>(null);

  // Cancelar / desfazer / cartão (entrega 3)
  const [dialogoAberto, setDialogoAberto] = useState(false);
  const [previa, setPrevia] = useState<ManageResponse | null>(null);
  const [erroPrevia, setErroPrevia] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<null | 'cancelar' | 'desfazer' | 'cartao'>(null);
  // Contratar lojas com assinatura ativa cobra na hora, e desfazer o
  // cancelamento volta a cobrar: os dois pedem confirmação (achado 115).
  const [confirmarLojas, setConfirmarLojas] = useState(false);
  const [confirmarAssinarComLojas, setConfirmarAssinarComLojas] = useState(false);
  const [confirmarRetomada, setConfirmarRetomada] = useState(false);
  const [aguardandoStripe, setAguardandoStripe] = useState(false);
  // Boleto (sessão 3): a forma escolhida e o boleto que acabou de ser gerado.
  const [forma, setForma] = useState<FormaDePagamento>('cartao');
  const [boletoGerado, setBoletoGerado] = useState<BoletoNaTela | null>(null);

  // A Conta de cobrança. Para o Gerente é SEMPRE a própria Conta
  // (profile.tenant_id), mesmo com uma Loja em foco pelo seletor: a Loja não
  // tem assinatura, e ler a linha dela mostrava "Sem assinatura" a quem paga.
  const contaId = isGerente ? ((profile?.tenant_id as string | null | undefined) ?? null) : null;
  const buscarConta = !!tenant && !!contaId && contaId !== tenant.id;
  const consultaConta = useQuery({
    queryKey: [QUERY_KEYS.TENANT, 'billing-row', contaId],
    enabled: buscarConta,
    queryFn: async () => {
      const { data, error } = await supabase.from('tenants').select('*').eq('id', contaId as string).maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const conta = buscarConta ? consultaConta.data ?? null : tenant;
  const contaAlvoId = conta?.id ?? null;

  // A Conta dos "Dados para a nota fiscal" e das cobranças: para o Gerente, a
  // própria Conta; para o superadmin, a Conta em foco (ou a Conta-mãe da Loja
  // em foco). Gestor e Atendente não chegam a esta aba.
  const contaFiscalId = isGerente
    ? contaId ?? contaAlvoId
    : isSuperAdmin && conta
      ? (conta.kind === 'account' ? conta.id : ((conta.parent_tenant_id as string | null) ?? null))
      : null;
  const dadosFiscais = useDadosFiscais(contaFiscalId);
  // O boleto da Conta, como o servidor diz. Só o Gerente pergunta (é dele a
  // cobrança); sem resposta, a aba segue só com cartão.
  const boleto = useEstadoDoBoleto(contaId, isGerente);
  // Assinar exige os dados (o create-checkout-session recusa sem eles).
  const podeIrAoCheckout = dadosFiscais.completos;

  // Teste grátis: quem decide é o servidor; a tela pergunta o mesmo (C24).
  // Antes dos returns (regra dos hooks): a assinatura vem da linha da Conta.
  const perguntarTeste = isGerente && !!contaId && TRIAL_OFFER_ENABLED && !subscriptionUnlocks(conta?.subscription_status ?? null);
  const consultaTeste = useQuery({
    queryKey: [QUERY_KEYS.TENANT, 'paywall-teste', contaId, dadosFiscais.dados?.tax_id ?? null],
    enabled: perguntarTeste,
    retry: false,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase.rpc('teste_gratis_disponivel', { p_tenant_id: contaId as string });
      if (error) throw error;
      return typeof data === 'string' ? data : null;
    },
  });

  /**
   * O estado da Conta volta pelo stripe-webhook, não pela edge function. Depois
   * de agendar ou desfazer, pergunta à linha da Conta até o webhook gravar (ou
   * desistir em 30 s — a tela continua certa quando ele chegar).
   */
  const esperarWebhook = async (esperaCancelamento: boolean) => {
    if (!contaAlvoId) return;
    setAguardandoStripe(true);
    const fim = Date.now() + ESPERA_WEBHOOK_MS;
    try {
      while (Date.now() < fim) {
        const { data } = await supabase
          .from('tenants')
          .select('subscription_will_cancel')
          .eq('id', contaAlvoId)
          .maybeSingle();
        if (data && (data.subscription_will_cancel === true) === esperaCancelamento) break;
        await new Promise((r) => setTimeout(r, INTERVALO_WEBHOOK_MS));
      }
    } finally {
      await refreshTenant();
      await queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.TENANT] });
      setAguardandoStripe(false);
    }
  };

  // Volta do portal do Stripe (?cartao=atualizado): alinha a assinatura ao
  // cartão novo e limpa o parâmetro, uma vez só.
  const cartaoConferido = useRef(false);
  useEffect(() => {
    if (!isGerente || cartaoConferido.current) return;
    const params = new URLSearchParams(window.location?.search ?? '');
    if (params.get('cartao') !== 'atualizado') return;
    cartaoConferido.current = true;
    params.delete('cartao');
    const busca = params.toString();
    window.history?.replaceState?.(null, '', `${window.location.pathname}${busca ? `?${busca}` : ''}`);
    gerenciarAssinatura('card_sync')
      .then(() => toast({ title: 'Cartão atualizado', description: 'As próximas cobranças usam o cartão novo.' }))
      .catch((e: Error) =>
        toast({ title: 'Não foi possível conferir o cartão', description: e.message, variant: 'destructive' }),
      );
  }, [isGerente, toast]);

  if (!tenant) return null;
  if (buscarConta && consultaConta.isLoading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  // A Conta de cobrança não carregou: a aba diz isso em vez de ficar em branco
  // (lote E do checkup 2026-12).
  if (buscarConta && falhouSemDado(consultaConta)) {
    return (
      <ErroAoCarregar
        oQue="a assinatura da sua Conta"
        erro={consultaConta.error}
        tentando={consultaConta.isFetching}
        onTentarDeNovo={() => void consultaConta.refetch()}
      />
    );
  }
  if (!conta) return null;

  // Conta de cliente de Revenda (F6): sem assinatura própria. O Superadmin
  // continua vendo a tela de sempre (ele opera a plataforma).
  if ((conta as { revenda_id?: string | null }).revenda_id && !isSuperAdmin) {
    return (
      <AssinaturaDaRevenda
        lojasIncluidas={(conta as { store_slots_included?: number }).store_slots_included ?? INCLUDED_SLOTS}
      />
    );
  }

  // Situação da assinatura, lida da linha da Conta que o stripe-webhook mantém
  // igual ao Stripe. "Tem assinatura" = ativa, em teste grátis ou com
  // pagamento pendente (carência) — os mesmos status que liberam o sistema.
  // Antes só 'active' contava, e quem estava no teste via "Sem assinatura" com
  // um botão de assinar de novo.
  const situacaoCartao = describeSubscription(conta);
  const temAssinatura = situacaoCartao.hasSubscription;

  // ---- Boleto ----
  const estadoDoBoleto: EstadoDoBoleto | null = boletoGerado
    ? { ...(boleto.estado ?? ESTADO_SEM_BOLETO), forma: 'boleto', boleto: boletoGerado }
    : boleto.estado;
  const situacaoBoleto = situacaoDoBoleto(estadoDoBoleto, { temAssinatura });
  const pagaPorBoleto = estadoDoBoleto?.forma === 'boleto';
  // O primeiro boleto em aberto: a assinatura existe, esperando o pagamento.
  // Assinar de novo criaria outra (o servidor recusa o cartão com 409).
  const primeiroBoletoEmAberto = !!estadoDoBoleto?.boleto?.primeira;
  const escolherForma = isGerente && !temAssinatura && !!estadoDoBoleto?.liberado && !estadoDoBoleto.boleto;
  const porBoleto = escolherForma && forma === 'boleto';
  const adicionaisTravados = !!estadoDoBoleto?.em_atraso;
  // Cartão recusado (pagamento pendente fora do boleto): o servidor recusa
  // mudar Lojas extras com 409 (store-slots); o botão diz por quê.
  const cartaoRecusado = temAssinatura && !pagaPorBoleto && conta?.subscription_status === 'past_due';

  const primeiraCobranca = (formaDaCobranca: 'cartao' | 'boleto', lojasExtras = 0) =>
    textoDaPrimeiraCobranca({
      forma: formaDaCobranca,
      ofertaLigada: TRIAL_OFFER_ENABLED,
      resposta: consultaTeste.data,
      lojasExtras,
    });
  // No boleto, "pagamento pendente" não é cartão recusado: quem explica é o quadro do boleto.
  const situacao =
    pagaPorBoleto && temAssinatura
      ? {
        ...situacaoCartao,
        description:
          conta.subscription_status === 'past_due'
            ? 'O boleto da mensalidade venceu sem pagamento. Para cancelar a assinatura, pague o boleto (o botão "Cancelar assinatura" volta quando o pagamento for confirmado) ou peça o cancelamento pelo email contato@convoflow.com.br: a partir do pedido, nenhuma mensalidade nova é cobrada, e a que venceu continua devida.'
            : 'Sua assinatura está ativa, paga por boleto.',
        alert: conta.subscription_status === 'past_due' ? null : situacaoCartao.alert,
      }
      : situacaoCartao;

  // Colunas de slots são adicionadas pela migração V2 — leitura defensiva.
  const includedSlots = (conta as { store_slots_included?: number }).store_slots_included ?? INCLUDED_SLOTS;
  const purchasedExtra = (conta as { store_slots_extra?: number }).store_slots_extra ?? 0;
  const totalSlots = includedSlots + purchasedExtra;
  // Conta sem assinatura com Lojas extras dadas à mão: ao assinar, o webhook
  // grava as extras que entram na assinatura (slotQuantityFromSubscription) no
  // lugar das de hoje. Por isso assinar já vem com elas, e não com o plano só.
  const extrasDadasAMao = temAssinatura ? 0 : purchasedExtra;
  const extraSlots = extraSlotsEscolhido ?? Math.max(1, extrasDadasAMao);

  const quandoGerouOBoleto = async (r: ResultadoDaAssinaturaPorBoleto) => {
    if (r.situacao === 'boleto') {
      setBoletoGerado(r.boleto);
      void boleto.recarregar();
      return;
    }
    toast({ title: 'Assinatura ativa', description: 'O cupom cobriu o valor inteiro: não há boleto para pagar.' });
    await refreshTenant();
    await queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.TENANT] });
  };

  const startCheckout = async (body: { extraSlots?: number }, setBusy: (v: boolean) => void) => {
    if (!podeIrAoCheckout) {
      toast({
        title: 'Faltam os dados para a nota fiscal',
        description: 'Preencha CPF ou CNPJ, nome e endereço no quadro "Dados para a nota fiscal" e salve. Depois é só assinar.',
        variant: 'destructive',
      });
      return;
    }
    try {
      setBusy(true);
      // `criarSessaoDeCheckout` já anexa o referral do Rewardful, já checa a
      // chave CHECKOUT_ENABLED compartilhada e já lança com a frase em pt-BR
      // que o SERVIDOR escreveu (409 de assinatura ativa, cobrança não
      // configurada, capacidade negada) em vez da genérica "non-2xx".
      window.location.href = await criarSessaoDeCheckout(body);
    } catch (error: any) {
      logger.error('Checkout error', { error: error?.message });
      toast({
        title: 'Não foi possível abrir o pagamento',
        description: error.message || 'Tente de novo em alguns minutos.',
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSubscribe = () => startCheckout({}, setLoading);

  /**
   * Contratar Loja adicional segue por DOIS caminhos, e escolher errado era o
   * defeito:
   *
   *   sem assinatura  -> checkout, levando as vagas junto no carrinho
   *   com assinatura  -> muda a QUANTIDADE do item na assinatura existente
   *                      (update-store-slots). Um segundo checkout era recusado
   *                      com 409 pelo create-checkout-session, entao quem ja
   *                      assinava nunca conseguia contratar mais nenhuma Loja.
   *
   * A funcao recebe o TOTAL desejado, nao o incremento: repetir o pedido nao
   * acumula. Por isso somamos aqui, uma vez, ao que ja existe.
   */
  const handleBuySlots = async () => {
    const pedido = Math.max(1, Math.min(100, extraSlots));

    if (!temAssinatura && porBoleto) {
      // Assinar por boleto já com as Lojas extras: um boleto só, com tudo.
      if (!podeIrAoCheckout) {
        toast({
          title: 'Faltam os dados para a nota fiscal',
          description: 'Preencha CPF ou CNPJ, nome e endereço no quadro "Dados para a nota fiscal" e salve.',
          variant: 'destructive',
        });
        return;
      }
      setBuyingSlots(true);
      try {
        await quandoGerouOBoleto(await assinarPorBoleto({ extraSlots: pedido }));
      } catch (e) {
        toast({
          title: 'Boleto não gerado',
          description: e instanceof Error ? e.message : 'Tente de novo em alguns minutos.',
          variant: 'destructive',
        });
      } finally {
        setBuyingSlots(false);
      }
      return;
    }
    if (!temAssinatura) {
      await startCheckout({ extraSlots: pedido }, setBuyingSlots);
      return;
    }

    try {
      setBuyingSlots(true);
      const { data, error } = await supabase.functions.invoke('update-store-slots', {
        body: { totalExtraSlots: purchasedExtra + pedido },
      });
      if (error) {
        throw new Error(
          await mensagemDaEdgeFunction(error, 'Não foi possível contratar as Lojas adicionais.'),
        );
      }
      if (data?.error) throw new Error(data.error);

      const capacidade = data?.slots?.capacity;
      toast({
        title: 'Lojas adicionais contratadas',
        description: capacidade
          ? `Sua Conta passa a ter ${capacidade} Lojas. A diferença entra na próxima fatura.`
          : 'A diferença entra na próxima fatura.',
      });

      // A linha da Conta mudou: refaz o tenant e o contador de vagas, senão a
      // tela segue mostrando o número antigo por 30 minutos (faixa estática).
      await refreshTenant();
      queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.TENANT] });
    } catch (err: any) {
      toast({
        title: 'Não foi possível contratar as Lojas',
        description: err.message || 'Tente de novo em alguns minutos.',
        variant: 'destructive',
      });
    } finally {
      setBuyingSlots(false);
    }
  };

  const acoes = subscriptionActions({
    isGerente,
    status: conta.subscription_status,
    willCancel: conta.subscription_will_cancel,
  });

  const abrirCancelamento = async () => {
    setPrevia(null);
    setErroPrevia(null);
    setDialogoAberto(true);
    try {
      setPrevia(await gerenciarAssinatura('preview'));
    } catch (e) {
      setErroPrevia(e instanceof Error ? e.message : 'Não foi possível consultar a assinatura agora.');
    }
  };

  const confirmarCancelamento = async () => {
    setOcupado('cancelar');
    try {
      const r = await gerenciarAssinatura('schedule_cancel');
      setDialogoAberto(false);
      const quando = dataCurta(r.endsAt);
      toast({
        title: 'Cancelamento agendado',
        description:
          r.phase === 'trial'
            ? `Nada será cobrado. O sistema continua liberado até ${quando ?? 'o fim do teste'}.`
            : `Sem nova cobrança. O sistema continua liberado até ${quando ?? 'o fim do período já pago'}.`,
      });
      await esperarWebhook(true);
    } catch (e) {
      toast({
        title: 'Não foi possível cancelar',
        description: e instanceof Error ? e.message : 'Tente de novo em alguns minutos.',
        variant: 'destructive',
      });
    } finally {
      setOcupado(null);
    }
  };

  const desfazerCancelamento = async () => {
    setOcupado('desfazer');
    try {
      const r = await gerenciarAssinatura('undo_cancel');
      toast(
        r.needsCard
          ? {
            title: 'Cancelamento desfeito, mas falta o cartão',
            description:
              'O cartão que estava salvo não está mais disponível. Clique em "Atualizar cartão" antes do fim do teste, senão a assinatura é encerrada.',
            variant: 'destructive',
          }
          : { title: 'Cancelamento desfeito', description: 'A assinatura continua normalmente.' },
      );
      await esperarWebhook(false);
    } catch (e) {
      toast({
        title: 'Não foi possível desfazer',
        description: e instanceof Error ? e.message : 'Tente de novo em alguns minutos.',
        variant: 'destructive',
      });
    } finally {
      setOcupado(null);
    }
  };

  const atualizarCartao = async () => {
    setOcupado('cartao');
    try {
      const r = await gerenciarAssinatura('card_portal');
      if (!r.url) throw new Error('O Stripe não devolveu o endereço da troca de cartão.');
      window.location.href = r.url;
      // Sem setOcupado(null): a página está saindo para o Stripe.
    } catch (e) {
      toast({
        title: 'Não foi possível abrir a troca de cartão',
        description: e instanceof Error ? e.message : 'Tente de novo em alguns minutos.',
        variant: 'destructive',
      });
      setOcupado(null);
    }
  };

  // Boleto da mensalidade em aberto: a janela diz que ele continua devido e a data do bloqueio.
  const boletoDoMes = estadoDoBoleto?.boleto && !estadoDoBoleto.boleto.primeira && estadoDoBoleto.boleto.situacao === 'aberto'
    ? {
      valorCentavos: estadoDoBoleto.boleto.valor_centavos,
      venceEm: estadoDoBoleto.boleto.vence_em,
      bloqueiaEm: estadoDoBoleto.boleto.bloqueia_em,
    }
    : null;
  const confirmacao = previa?.phase ? cancelConfirmation(previa.phase, previa.endsAt, previa.phase === 'paid' ? boletoDoMes : null) : null;

  const quadroDadosFiscais =
    contaFiscalId && (isGerente || isSuperAdmin) ? (
      // Embrulho só para o tour "dados-fiscais" dos Primeiros passos achar o quadro.
      <div data-tour="dados-fiscais">
        <DadosFiscaisCard
          contaId={contaFiscalId}
          podeEditar={isGerente}
          // Conta com acesso manual não paga: os dados não são cobrados dela
          // (o selo some). Se ela decidir assinar, o checkout exige do mesmo jeito.
          obrigatorio={!temAssinatura && !(conta as { manual_access_granted?: boolean | null }).manual_access_granted}
          emailPadrao={user?.email ?? ''}
        />
      </div>
    ) : null;

  return (
    <div className="space-y-6">
      {estadoDoBoleto && situacaoBoleto ? (
        <BoletoDaConta
          estado={estadoDoBoleto}
          temAssinatura={temAssinatura}
          detalhesAbertos={!!boletoGerado}
          onMudou={async () => {
            setBoletoGerado(null);
            await boleto.recarregar();
          }}
        />
      ) : null}
      {/* Sem assinatura, os dados vêm ANTES do plano: é a ordem de quem vai assinar. */}
      {!temAssinatura ? quadroDadosFiscais : null}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>Seu plano</span>
            {situacao.badge ? (
              <Badge className={BADGE_CLASS[situacao.badge.tone]}>{situacao.badge.label}</Badge>
            ) : null}
          </CardTitle>
          <CardDescription>A situação do pagamento da Conta e o que o plano inclui</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            <div className={`p-3 rounded-full ${temAssinatura ? 'bg-success/10' : 'bg-muted'}`}>
              <CreditCard className={`w-6 h-6 ${temAssinatura ? 'text-success' : 'text-muted-foreground'}`} />
            </div>
            <div>
              <h3 className="font-semibold text-lg">{situacao.title}</h3>
              <p className="text-sm text-muted-foreground">{situacao.description}</p>
            </div>
          </div>

          {situacao.alert && (
            <Alert variant={situacao.alert.tone}>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>{situacao.alert.title}</AlertTitle>
              <AlertDescription>{situacao.alert.description}</AlertDescription>
            </Alert>
          )}

          {/* Plano Gerente */}
          <div className="border rounded-lg p-5 space-y-4">
            <div className="flex items-baseline justify-between">
              <h4 className="font-semibold text-lg">{PLAN_NAME}</h4>
              <div className="text-right">
                <span className="text-2xl font-bold">{PLAN_PRICE_LABEL}</span>
                <span className="text-sm text-muted-foreground">/mês</span>
              </div>
            </div>
            <ul className="space-y-2 text-sm">
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-success" /> {INCLUDED_SLOTS} Lojas incluídas
              </li>
              {PLAN_FEATURES.map((f) => (
                <li key={f} className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-success" /> {f}
                </li>
              ))}
              <li className="flex items-center gap-2">
                <Check className="w-4 h-4 text-success" /> Loja adicional por {SLOT_PRICE_LABEL}/mês
              </li>
              {API_ADDON_RELEASED ? (
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-success" /> API e integrações por {API_ADDON_PRICE_LABEL}/mês
                </li>
              ) : null}
            </ul>
          </div>
          {escolherForma ? (
            <EscolhaDaForma forma={forma} onChange={setForma} notaCartao={primeiraCobranca('cartao')} id="forma-aba" />
          ) : null}
        </CardContent>
        <CardFooter className="flex flex-col items-stretch gap-2 md:flex-row md:justify-end md:items-center">
          {aguardandoStripe ? (
            <span className="flex items-center gap-2 text-xs text-muted-foreground md:mr-auto">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Confirmando com o Stripe…
            </span>
          ) : null}
          {temAssinatura ? (
            <>
              {acoes.undo ? (
                <Button onClick={() => setConfirmarRetomada(true)} disabled={ocupado !== null} className="gap-2">
                  {ocupado === 'desfazer' ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
                  Desfazer cancelamento
                </Button>
              ) : null}
              {acoes.updateCard && !pagaPorBoleto ? (
                <Button variant="outline" onClick={atualizarCartao} disabled={ocupado !== null} className="gap-2">
                  {ocupado === 'cartao' ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
                  Atualizar cartão
                </Button>
              ) : null}
              {acoes.cancel ? (
                <Button
                  variant="ghost"
                  onClick={abrirCancelamento}
                  disabled={ocupado !== null}
                  className="gap-2 text-destructive hover:text-destructive"
                >
                  <XCircle className="w-4 h-4" />
                  Cancelar assinatura
                </Button>
              ) : null}
              {!isGerente ? (
                <span className="text-xs text-muted-foreground">
                  Só o Gerente da Conta cancela ou troca o cartão.
                </span>
              ) : null}
            </>
          ) : isSuperAdmin && !isGerente ? (
            // O checkout é da Conta e quem paga é o Gerente dela: o do superadmin
            // falharia no servidor (achado 116).
            <span className="text-xs text-muted-foreground" data-testid="assinar-so-gerente">
              Só o Gerente da Conta assina, entrando com o login dele.
            </span>
          ) : primeiroBoletoEmAberto ? (
            <span className="text-xs text-muted-foreground" data-testid="assinatura-espera-boleto">
              A assinatura espera o pagamento do boleto, no quadro "Pagamento por boleto" acima.
            </span>
          ) : (
            <>
              {!podeIrAoCheckout && !dadosFiscais.carregando ? (
                <span className="text-xs text-muted-foreground md:mr-auto" data-testid="assinar-precisa-dados">
                  Preencha e salve os dados para a nota fiscal acima para assinar.
                </span>
              ) : null}
              {isGerente && boleto.erro ? (
                <div className="w-full md:max-w-sm">
                  <ErroAoLerOBoleto onTentar={() => boleto.recarregar()} />
                </div>
              ) : extrasDadasAMao > 0 ? (
                <Button
                  onClick={() => {
                    setExtraSlots(extrasDadasAMao);
                    setConfirmarAssinarComLojas(true);
                  }}
                  disabled={loading || buyingSlots || !podeIrAoCheckout}
                  className="bg-success hover:bg-success/90 w-full md:w-auto text-success-foreground"
                  data-testid="assinar-com-extras-dadas"
                >
                  {rotuloDeAssinarComLojas(extrasDadasAMao)}
                </Button>
              ) : porBoleto ? (
                <div className="w-full md:max-w-sm">
                  <GerarBoletoDaAssinatura desabilitado={!podeIrAoCheckout} onPronto={quandoGerouOBoleto} id="boleto-aba" />
                </div>
              ) : (
                <Button
                  onClick={handleSubscribe}
                  disabled={loading || !podeIrAoCheckout}
                  className="bg-success hover:bg-success/90 w-full md:w-auto text-success-foreground"
                >
                  {loading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                  Assinar por {PLAN_PRICE_LABEL}/mês
                </Button>
              )}
            </>
          )}
        </CardFooter>
      </Card>

      <AlertDialog open={dialogoAberto} onOpenChange={(aberto) => (ocupado ? null : setDialogoAberto(aberto))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirmacao?.title ?? 'Cancelar a assinatura?'}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground" data-testid="confirmacao-cancelamento">
                {erroPrevia ? (
                  <p className="text-destructive">{erroPrevia}</p>
                ) : confirmacao ? (
                  confirmacao.paragraphs.map((p) => <p key={p}>{p}</p>)
                ) : (
                  <p className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" /> Consultando a data no Stripe…
                  </p>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={ocupado !== null}>{confirmacao?.keepLabel ?? 'Voltar'}</AlertDialogCancel>
            <Button
              variant="destructive"
              onClick={confirmarCancelamento}
              disabled={!confirmacao || previa?.canCancel === false || ocupado !== null}
            >
              {ocupado === 'cancelar' ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              {confirmacao?.confirmLabel ?? 'Cancelar'}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {isGerente && API_ADDON_RELEASED ? (
        <ApiAddonCard
          contaId={conta.id}
          status={conta.subscription_status}
          temAssinatura={temAssinatura}
          acessoManual={!!(conta as { manual_access_granted?: boolean | null }).manual_access_granted}
        />
      ) : null}

      {isGerente && <AgentesIaAddonCard status={temAssinatura ? conta.subscription_status : null} />}

      {/* Lojas / slots — só para o Gerente */}
      {isGerente && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Store className="w-5 h-5" /> Lojas da sua Conta
            </CardTitle>
            <CardDescription>
              Seu plano inclui {includedSlots} Lojas. Contrate Lojas extras por {SLOT_PRICE_LABEL}/mês cada.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-4 text-sm">
              <div className="rounded-md border px-3 py-2">
                <span className="text-muted-foreground">Incluídas:</span>{' '}
                <span className="font-semibold">{includedSlots}</span>
              </div>
              <div className="rounded-md border px-3 py-2">
                <span className="text-muted-foreground">{temAssinatura ? 'Extras contratadas:' : 'Extras liberadas:'}</span>{' '}
                <span className="font-semibold">{purchasedExtra}</span>
              </div>
              <div className="rounded-md border px-3 py-2">
                <span className="text-muted-foreground">Total disponível:</span>{' '}
                <span className="font-semibold">{totalSlots}</span>
              </div>
            </div>
            {extrasDadasAMao > 0 ? (
              <p className="mt-3 text-sm text-muted-foreground" data-testid="extras-dadas-a-mao">
                {extrasDadasAMao === 1 ? 'A Loja extra de hoje foi liberada' : `As ${extrasDadasAMao} Lojas extras de hoje foram liberadas`} pelo ConvoFlow. Ao assinar, a Conta fica com as Lojas extras que entram na assinatura: por isso assinar já vem com {extrasDadasAMao}.
              </p>
            ) : null}
          </CardContent>
          <CardFooter className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-end">
            <div className="flex items-center gap-2">
              <label htmlFor="extra-slots" className="text-sm text-muted-foreground">
                Quantas Lojas extras?
              </label>
              <Input
                id="extra-slots"
                type="number"
                min={1}
                max={100}
                value={extraSlots}
                onChange={(e) => setExtraSlots(Math.max(1, Math.min(100, Number(e.target.value) || 1)))}
                className="w-20"
              />
            </div>
            {adicionaisTravados ? (
              <span className="text-xs text-muted-foreground sm:mr-auto" data-testid="lojas-travadas-boleto">
                Travado até o boleto vencido ser pago.
              </span>
            ) : cartaoRecusado ? (
              <span className="text-xs text-muted-foreground sm:mr-auto" data-testid="lojas-travadas-cartao">
                Travado enquanto o cartão estiver recusado: atualize o cartão no quadro acima e, quando a cobrança passar, dá para contratar.
              </span>
            ) : null}
            {/* Sem assinatura: assinar com as Lojas extras, depois de ver o total. */}
            <Button
              onClick={() => (temAssinatura ? setConfirmarLojas(true) : setConfirmarAssinarComLojas(true))}
              disabled={
                buyingSlots ||
                adicionaisTravados ||
                cartaoRecusado ||
                primeiroBoletoEmAberto ||
                (!temAssinatura && (!podeIrAoCheckout || (isGerente && boleto.erro)))
              }
            >
              {buyingSlots ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              {temAssinatura
                ? `Contratar ${extraSlots} Loja${extraSlots > 1 ? 's' : ''} por ${SLOT_PRICE_LABEL}/mês cada`
                : rotuloDeAssinarComLojas(extraSlots)}
            </Button>
          </CardFooter>
        </Card>
      )}

      {temAssinatura ? quadroDadosFiscais : null}
      {contaFiscalId && (isGerente || isSuperAdmin) ? <CobrancasDaConta contaId={contaFiscalId} /> : null}

      <ConfirmationDialog
        isOpen={confirmarLojas}
        onClose={() => setConfirmarLojas(false)}
        onConfirm={handleBuySlots}
        title={`Contratar ${extraSlots} Loja${extraSlots > 1 ? 's' : ''} extra${extraSlots > 1 ? 's' : ''}?`}
        description={
          <>
            <p>
              Sua Conta passa de {totalSlots} para {totalSlots + extraSlots} Lojas. Cada Loja extra custa {SLOT_PRICE_LABEL} por
              mês: são {emReais(extraSlots * SLOT_PRICE_CENTAVOS)} a mais por mês,{' '}
              {pagaPorBoleto ? 'no boleto da mensalidade.' : 'no mesmo cartão da assinatura.'}
            </p>
            <p>A diferença proporcional deste mês entra na próxima fatura.</p>
            <p>Para reduzir as Lojas extras depois, {emailSuporte ? `escreva para ${emailSuporte}` : 'fale com o suporte'}.</p>
          </>
        }
        confirmText={`Contratar ${extraSlots} Loja${extraSlots > 1 ? 's' : ''} por ${emReais(extraSlots * SLOT_PRICE_CENTAVOS)}/mês`}
        isLoading={buyingSlots}
        icon={<Store className="h-5 w-5" />}
      />

      <ConfirmationDialog
        isOpen={confirmarAssinarComLojas}
        onClose={() => setConfirmarAssinarComLojas(false)}
        onConfirm={async () => {
          setConfirmarAssinarComLojas(false);
          await handleBuySlots();
        }}
        title={`Assinar com ${extraSlots} Loja${extraSlots > 1 ? 's' : ''} extra${extraSlots > 1 ? 's' : ''}?`}
        description={
          <div className="space-y-2" data-testid="confirmacao-assinar-com-lojas">
            {linhasDaConfirmacao(extraSlots).map((l) => (
              <p key={l}>{l}</p>
            ))}
            <p>{primeiraCobranca(porBoleto ? 'boleto' : 'cartao', extraSlots)}</p>
            <p>Para reduzir as Lojas extras depois, escreva para contato@convoflow.com.br.</p>
          </div>
        }
        confirmText={porBoleto ? 'Gerar o boleto' : 'Ir para o pagamento'}
        isLoading={buyingSlots}
        icon={<Store className="h-5 w-5" />}
      />

      <ConfirmationDialog
        isOpen={confirmarRetomada}
        onClose={() => setConfirmarRetomada(false)}
        onConfirm={desfazerCancelamento}
        title="Desfazer o cancelamento?"
        description={
          pagaPorBoleto
            ? 'A assinatura volta a renovar sozinha, e o boleto da próxima mensalidade chega por email na data de renovação.'
            : 'A assinatura volta a renovar sozinha, e a próxima mensalidade é cobrada no cartão salvo, na data de renovação.'
        }
        reversivel
        comoDesfazer='"Cancelar assinatura", nesta mesma tela.'
        confirmText="Desfazer cancelamento"
        isLoading={ocupado === 'desfazer'}
        icon={<RotateCcw className="h-5 w-5" />}
      />
    </div>
  );
};
