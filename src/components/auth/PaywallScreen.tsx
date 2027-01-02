import { nomeDaMarca, useMarca } from '@/lib/marca/atual';
import { useEffect, useRef, useState } from 'react';
import { Lock, Check, LogOut, Loader2, RefreshCw, AlertTriangle, Mail, Gift, Info, Barcode } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useAuth } from '@/contexts/AuthContext';
import { useTenant, useRole } from '@/contexts/TenantContext';
import { useToast } from '@/hooks/use-toast';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { QUERY_KEYS } from '@/lib/queryClient';
import { supabase } from '@/integrations/supabase/client';
import { FeatureHelp } from '@/components/shared/FeatureHelp';
import { DadosFiscaisCard } from '@/components/billing/DadosFiscaisCard';
import { motivoSemAssinatura } from '@/lib/billing/subscriptionView';
import { useDadosFiscais } from '@/hooks/useDadosFiscais';
import { useEstadoDoBoleto } from '@/hooks/useEstadoDoBoleto';
import { BoletoDaConta } from '@/components/billing/BoletoDaConta';
import { AssinaturaAindaAberta, ErroAoLerOBoleto, TEXTO_ASSINATURA_CANCELADA } from '@/components/billing/PagarEmAberto';
import { EscolhaDaForma, GerarBoletoDaAssinatura, type FormaDePagamento } from '@/components/billing/FormaDePagamento';
import {
  ESTADO_SEM_BOLETO,
  situacaoDoBoleto,
  TEXTO_LIBERA,
  type BoletoNaTela,
  type EstadoDoBoleto,
  type ResultadoDaAssinaturaPorBoleto,
} from '@/lib/billing/boletoNaTela';
import {
  COMO_CANCELAR_NO_TESTE,
  TRIAL_DAYS,
  TRIAL_OFFER_ENABLED,
  trialChargeDateLabel,
} from '@/lib/billing/trialOffer';
import {
  caminhoDoBloqueio,
  checkoutReturnFrom,
  CONFIRMACAO_INTERVALO_MS,
  CONFIRMACAO_LIMITE_MS,
  lerDisponibilidadeDoTeste,
  paywallVariant,
} from '@/lib/billing/paywallState';
import { resumoDosLimitesDoTeste, useLimitesDaPlataforma } from '@/lib/billing/limitesDoTeste';
import {
  criarSessaoDeCheckout,
  CHECKOUT_ENABLED,
  INCLUDED_SLOTS,
  PLAN_FEATURES,
  PLAN_NAME,
  PLAN_PRICE_LABEL,
} from '@/lib/billing/checkout';
import { useMarcaDaMinhaRevenda } from '@/lib/revenda/marcaDaMinhaRevenda';
import { BloqueioDaRevenda } from './BloqueioDaRevenda';

/**
 * Tela de bloqueio de uma Conta sem acesso liberado (nem pago, nem manual).
 * Ocupa a tela inteira — sem sidebar, sem menu.
 *
 * DUAS TELAS, PORQUE SÃO DUAS SITUAÇÕES DIFERENTES:
 *
 *   GERENTE    → bloqueio PARCIAL. Ele é a única pessoa que pode resolver: só a
 *                Conta assina, e a Conta é dele. Vê o plano, o preço e um botão
 *                que abre o checkout de verdade.
 *   GESTOR e   → bloqueio TOTAL. Não existe caminho de pagamento para eles: o
 *   ATENDENTE    servidor recusaria (`create-checkout-session` exige
 *                `kind='account'`). Mostrar preço a quem não pode pagar é pior
 *                que não mostrar nada — a pessoa tenta, falha e não entende.
 *   SUPERADMIN   nunca chega aqui: tem bypass em `useTenantAccess`.
 *
 * POR QUE O CAMINHO DE PAGAMENTO MORA AQUI, e não numa lista de rotas liberadas
 * no DashboardLayout: a alternativa seria deixar `/dashboard/settings` passar,
 * e essa tela tem sete abas — WhatsApp, Equipe, Segurança, Integrações. Liberar
 * a rota liberaria tudo isso junto, e obrigaria a uma segunda trava por aba,
 * fora de sincronia com a primeira. Aqui a superfície é um botão.
 * `create-checkout-session` resolve o tenant pelo JWT (`profiles.tenant_id`),
 * nunca pela Loja em foco, então o checkout funciona daqui sem sidebar nenhuma.
 *
 * CONTA NOVA x CONTA QUE VOLTOU A TRAVAR (teste grátis, entrega 2). O gerente
 * de uma Conta que NUNCA assinou vê a oferta do teste grátis ("Começar teste
 * grátis", sem cobrança hoje, data e valor da primeira cobrança, como cancelar);
 * o de uma Conta que já assinou vê "Assinar agora", como sempre. A pergunta é
 * feita à PRÓPRIA Conta do gerente (profile.tenant_id), nunca à Loja em foco:
 * uma Loja nunca tem assinatura e faria a Conta antiga parecer nova. Na dúvida
 * (carregando, erro), não se promete teste. A oferta só aparece com
 * TRIAL_OFFER_ENABLED ligada — ver src/lib/billing/trialOffer.ts.
 *
 * VOLTANDO DO STRIPE (?checkout=success): "Confirmando seu pagamento", e a tela
 * pergunta de novo a cada poucos segundos, passando por cima do cache de 30 min
 * (invalidação explícita). Quando o webhook libera a Conta, o DashboardLayout
 * troca esta tela pelo sistema sozinho. Nesse estado NÃO há botão de pagar:
 * um segundo checkout criaria uma segunda assinatura.
 *
 * DADOS PARA A NOTA FISCAL (nota fiscal, parte 1). O Gerente preenche CPF ou
 * CNPJ, nome e endereço AQUI, antes do botão: quem volta a assinar assina por
 * esta tela, sem chegar à aba Assinatura. Sem eles o botão fica travado (e o
 * create-checkout-session recusaria do mesmo jeito).
 *
 * BOLETO (para todos desde 2026-12-17). O servidor diz se a Conta do
 * Gerente pode pagar por boleto (cobranca-boleto › estado). Liberada, a tela
 * oferece "Cartão" ou "Boleto" antes do botão; com um boleto em aberto (o
 * primeiro, esperando o pagamento, ou a mensalidade que passou do prazo e
 * trancou a Conta), a tela mostra o boleto, "Ver boleto" e "Gerar novo
 * boleto" no lugar de assinar de novo: o Gerente paga e volta sem falar com
 * ninguém. Sem resposta do servidor, a tela é a de sempre, só com cartão.
 *
 * QUEM É O DONO DA CONTA. Seria útil dizer ao gestor "fale com fulano", e
 * deliberadamente não dizemos: o RLS de `tenants` só entrega a linha da própria
 * Loja (`id = get_current_user_tenant_id()`), e o perfil do Gerente vive em
 * outro tenant. Nomeá-lo exigiria uma RPC nova em SECURITY DEFINER expondo
 * nome/e-mail de outra Conta a quem hoje não os alcança. Não vale o furo — a
 * saída é o contato de suporte abaixo.
 *
 * CONTA DE CLIENTE DE REVENDA (F5). Quando a Conta é de uma Revenda, TODO cargo
 * vê o BloqueioDaRevenda: a marca e o suporte da Revenda, sem plano, preço,
 * Stripe nem nota fiscal (o cliente da Revenda não paga o ConvoFlow). A
 * pergunta vai a marca_da_minha_revenda; para o Gerente, a linha da própria
 * Conta (revenda_id) também decide, caso a pergunta falhe. Enquanto as duas
 * respostas não chegam, a tela mostra o carregando: o preço nunca pisca.
 */
export const PaywallScreen = () => {
  const role = useRole();
  const { logout, user } = useAuth();
  const { tenant, refreshTenant, profile } = useTenant();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [enviando, setEnviando] = useState(false);
  const [reconferindo, setReconferindo] = useState(false);
  const [falha, setFalha] = useState<string | null>(null);
  const [demorando, setDemorando] = useState(false);
  // Lido uma vez: é como a pessoa CHEGOU aqui (o Stripe devolve com ?checkout=).
  const [retorno] = useState(() => checkoutReturnFrom(window.location?.search));
  const [forma, setForma] = useState<FormaDePagamento>('cartao');
  const [boletoGerado, setBoletoGerado] = useState<BoletoNaTela | null>(null);

  const ehGerente = role === 'gerente';
  const contaId = ehGerente ? ((profile?.tenant_id as string | null | undefined) ?? null) : null;

  // O motivo do bloqueio, para o Gerente (achado 118): ele lê a linha da
  // própria Conta. Gestor e Atendente não leem a Conta (RLS de tenants) e
  // continuam com a frase geral. A mesma linha diz se a Conta é de Revenda (F5).
  const statusDaConta = useQuery({
    queryKey: [QUERY_KEYS.TENANT, 'paywall-status', contaId],
    enabled: ehGerente && !!contaId,
    retry: false,
    queryFn: async (): Promise<{ status: string | null; revendaId: string | null }> => {
      const { data, error } = await supabase
        .from('tenants')
        .select('subscription_status, revenda_id' as 'subscription_status')
        .eq('id', contaId as string)
        .maybeSingle();
      if (error) throw error;
      const linha = (data ?? null) as { subscription_status?: string | null; revenda_id?: string | null } | null;
      return { status: linha?.subscription_status ?? null, revendaId: linha?.revenda_id ?? null };
    },
  });

  // Conta de cliente de Revenda (F5): a tela é a da Revenda, sem preço.
  const marcaDaRevenda = useMarcaDaMinhaRevenda(true);
  const daRevenda = marcaDaRevenda.data?.daRevenda === true || !!statusDaConta.data?.revendaId;
  const decidindoRevenda = marcaDaRevenda.isLoading || (ehGerente && !!contaId && statusDaConta.isLoading);

  const podeAssinar = ehGerente && CHECKOUT_ENABLED && !daRevenda && !decidindoRevenda;

  // A Conta de cobrança do gerente pode ter o teste grátis? Mesma regra do
  // servidor (trialDaysForCheckout): a Conta nunca assinou E o CNPJ ou CPF dela
  // nunca teve teste em outra Conta (um teste por documento, sessão 2).
  const perguntarConta = TRIAL_OFFER_ENABLED && podeAssinar && !!contaId;

  // Dados para a nota fiscal da Conta do gerente: obrigatórios para assinar.
  const dadosFiscais = useDadosFiscais(podeAssinar ? contaId : null);
  const faltamDadosFiscais = podeAssinar && !dadosFiscais.completos;

  // O documento entra na chave: salvou outro CNPJ, a tela pergunta de novo.
  const consultaConta = useQuery({
    queryKey: [QUERY_KEYS.TENANT, 'paywall-teste', contaId, dadosFiscais.dados?.tax_id ?? null],
    enabled: perguntarConta,
    retry: false,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase.rpc('teste_gratis_disponivel', {
        p_tenant_id: contaId as string,
      });
      if (error) throw error;
      return typeof data === 'string' ? data : null;
    },
  });
  const disponibilidade = lerDisponibilidadeDoTeste(consultaConta.data);
  const limitesDoTeste = useLimitesDaPlataforma(perguntarConta);

  // Boleto: o servidor responde só ao Gerente da própria Conta.
  const boleto = useEstadoDoBoleto(contaId, podeAssinar);
  const estadoDoBoleto: EstadoDoBoleto | null = boletoGerado
    ? { ...(boleto.estado ?? ESTADO_SEM_BOLETO), forma: 'boleto', boleto: boletoGerado }
    : boleto.estado;
  const situacaoBoleto = situacaoDoBoleto(estadoDoBoleto);
  const escolherForma = !!estadoDoBoleto?.liberado && !estadoDoBoleto.boleto;
  const porBoleto = escolherForma && forma === 'boleto';

  const caminho = caminhoDoBloqueio({ status: statusDaConta.data?.status, erroDoBoleto: boleto.erro });

  const variante = paywallVariant({
    role,
    checkoutEnabled: CHECKOUT_ENABLED,
    trialOfferEnabled: TRIAL_OFFER_ENABLED,
    contaNuncaAssinou: disponibilidade.contaNuncaAssinou,
    documentoJaUsou: disponibilidade.documentoJaUsou,
    retorno,
  });

  // Confirmando: pergunta de novo a cada poucos segundos, por cima do cache.
  // `refreshTenant` muda de identidade a cada render do TenantProvider; pelo
  // ref, o intervalo não recomeça (e o limite de tempo continua contando).
  const recarregar = useRef({ refreshTenant, queryClient });
  recarregar.current = { refreshTenant, queryClient };
  useEffect(() => {
    if (variante !== 'confirmando') return;
    const inicio = Date.now();
    const id = window.setInterval(() => {
      if (Date.now() - inicio >= CONFIRMACAO_LIMITE_MS) {
        setDemorando(true);
        window.clearInterval(id);
        return;
      }
      const { refreshTenant: recarregarConta, queryClient: qc } = recarregar.current;
      void Promise.resolve(recarregarConta()).catch(() => undefined);
      void qc.invalidateQueries({ queryKey: [QUERY_KEYS.TENANT, 'access-state'] });
    }, CONFIRMACAO_INTERVALO_MS);
    return () => window.clearInterval(id);
  }, [variante]);

  // O tenant em mãos pode ser a Conta (gerente) ou a Loja (gestor/atendente).
  // Chamar a Loja de "Conta" no texto confunde exatamente quem está tentando
  // entender por que o sistema não abre.
  const nome = tenant?.name?.trim() || null;
  const ehConta = tenant?.kind === 'account';

  const handleAssinar = async () => {
    if (faltamDadosFiscais) {
      setFalha('Preencha e salve os dados para a nota fiscal (CPF ou CNPJ, nome e endereço) antes de continuar.');
      return;
    }
    setFalha(null);
    setEnviando(true);
    try {
      const url = await criarSessaoDeCheckout();
      window.location.href = url;
      // Sem `setEnviando(false)`: a página está saindo para o Stripe.
    } catch (erro) {
      const mensagem =
        erro instanceof Error && erro.message
          ? erro.message
          : 'Não foi possível iniciar o pagamento.';
      // A frase fica NA TELA, não só num toast que some em segundos — é ela que
      // diz se o problema é a cobrança fora do ar, uma assinatura já ativa ou
      // permissão. Sem isso o botão volta a falhar calado, que é o defeito que
      // esta tela existe para consertar.
      setFalha(mensagem);
      toast({
        title: 'Não foi possível abrir o pagamento',
        description: mensagem,
        variant: 'destructive',
      });
      setEnviando(false);
    }
  };

  /**
   * "Já paguei". Cobre o pagamento feito em outra aba, a liberação manual que o
   * superadmin acabou de conceder e o 409 ("esta Conta já possui assinatura
   * ativa") — os três são a mesma coisa: a linha em cache está velha.
   */
  const handleReconferir = async () => {
    setReconferindo(true);
    try {
      await refreshTenant();
      await queryClient.invalidateQueries({ queryKey: [QUERY_KEYS.TENANT] });
      toast({
        title: 'Acesso reconferido',
        description: 'Se o pagamento já foi confirmado, o sistema abre em seguida.',
      });
    } finally {
      setReconferindo(false);
    }
  };

  const quandoGerouOBoleto = async (r: ResultadoDaAssinaturaPorBoleto) => {
    if (r.situacao === 'boleto') {
      setBoletoGerado(r.boleto);
      void boleto.recarregar();
      return;
    }
    toast({
      title: 'Assinatura ativa',
      description: 'O cupom cobriu o valor inteiro: não há boleto para pagar. O sistema abre em seguida.',
    });
    await handleReconferir();
  };

  const dataDaCobranca = trialChargeDateLabel();
  const carregandoConta =
    ((perguntarConta && consultaConta.isLoading) || boleto.carregando) && variante !== 'confirmando';
  const mostrarBoleto = podeAssinar && variante !== 'confirmando' && !!estadoDoBoleto?.boleto;

  return (
    <div className="min-h-screen bg-muted/30 flex items-center justify-center p-4">
      <Card
        className={`w-full border-2 border-brand-primary/20 ${
          faltamDadosFiscais && variante !== 'confirmando' ? 'max-w-xl' : 'max-w-md'
        }`}
      >
        {decidindoRevenda ? (
          // Ainda não se sabe se a Conta é de Revenda: nada de preço na tela.
          <CardContent className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </CardContent>
        ) : daRevenda ? (
          <BloqueioDaRevenda
            marca={marcaDaRevenda.data?.daRevenda ? marcaDaRevenda.data : { daRevenda: true, nome: null, logoPath: null, logoEscuroPath: null, email: null, whatsapp: null, contaSuspensa: false }}
            cargo={role}
            nome={nome}
            ehConta={ehConta}
            reconferindo={reconferindo}
            aoReconferir={handleReconferir}
          />
        ) : carregandoConta ? (
          // Não pisca "Acesso bloqueado" na cara de quem acabou de se cadastrar.
          <CardContent className="flex justify-center py-16">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </CardContent>
        ) : variante === 'confirmando' ? (
          <>
            <CardHeader className="text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
                <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
              </div>
              <div className="flex items-center justify-center gap-1.5">
                <CardTitle className="text-2xl">Confirmando seu pagamento</CardTitle>
                <FeatureHelp helpKey="page:paywall" docsLink={false} />
              </div>
              <CardDescription>
                Você voltou do Stripe. Assim que o pagamento for confirmado, o sistema abre
                sozinho. Costuma levar poucos segundos; não precisa recarregar a página.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {demorando ? (
                <Alert>
                  <Info className="h-4 w-4" />
                  <AlertTitle>Está demorando mais que o normal</AlertTitle>
                  <AlertDescription>
                    Se o cartão foi cadastrado, nada se perdeu. Clique em "Reconferir acesso" daqui a
                    alguns minutos. Não assine de novo: isso criaria uma segunda assinatura.
                  </AlertDescription>
                </Alert>
              ) : null}
              <Button
                variant="outline"
                onClick={handleReconferir}
                disabled={reconferindo}
                className="w-full gap-2"
              >
                {reconferindo ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                Reconferir acesso
              </Button>
              <ContatoDeSuporte titulo="Passou muito tempo e nada?" />
            </CardContent>
          </>
        ) : mostrarBoleto && estadoDoBoleto ? (
          <>
            <CardHeader className="text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
                {situacaoBoleto?.chave === 'bloqueado' ? (
                  <Lock className="h-7 w-7 text-muted-foreground" />
                ) : (
                  <Barcode className="h-7 w-7 text-muted-foreground" />
                )}
              </div>
              <div className="flex items-center justify-center gap-1.5">
                <CardTitle className="text-2xl">
                  {situacaoBoleto?.chave === 'bloqueado'
                    ? 'Acesso bloqueado por falta de pagamento'
                    : situacaoBoleto?.chave === 'primeiro_vencido'
                      ? 'Boleto vencido'
                      : boletoGerado
                        ? 'Boleto gerado'
                        : 'Falta pagar o boleto'}
                </CardTitle>
                <FeatureHelp helpKey="page:paywall" docsLink={false} />
              </div>
              <CardDescription>
                {nome && ehConta ? (
                  <>
                    Conta <strong>{nome}</strong>.{' '}
                  </>
                ) : null}
                {situacaoBoleto?.chave === 'primeiro_vencido'
                  ? 'Nada foi cobrado.'
                  : `Pague o boleto para liberar o sistema para você e suas Lojas. ${TEXTO_LIBERA}`}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <BoletoDaConta
                estado={estadoDoBoleto}
                temAssinatura={false}
                comCartao={false}
                detalhesAbertos={!!boletoGerado || situacaoBoleto?.chave === 'bloqueado'}
                onMudou={async () => {
                  setBoletoGerado(null);
                  await boleto.recarregar();
                }}
              />
              <Button
                variant="outline"
                onClick={handleReconferir}
                disabled={reconferindo}
                className="w-full gap-2"
              >
                {reconferindo ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                Já paguei, reconferir acesso
              </Button>
              <ContatoDeSuporte titulo="Prefere resolver com uma pessoa?" />
            </CardContent>
          </>
        ) : variante === 'teste-gratis' ? (
          <>
            <CardHeader className="text-center">
              <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
                <Gift className="h-7 w-7 text-muted-foreground" />
              </div>
              <div className="flex items-center justify-center gap-1.5">
                <CardTitle className="text-2xl">
                  {porBoleto ? 'Assine o ConvoFlow' : `Comece seu teste grátis de ${TRIAL_DAYS} dias`}
                </CardTitle>
                <FeatureHelp helpKey="page:paywall" docsLink={false} />
              </div>
              <CardDescription>
                {nome && ehConta ? (
                  <>
                    A Conta <strong>{nome}</strong> está pronta.{' '}
                  </>
                ) : (
                  <>Sua Conta está pronta. </>
                )}
                {porBoleto
                  ? 'Falta pagar o primeiro boleto para liberar o sistema para você e suas Lojas.'
                  : 'Falta cadastrar o cartão para liberar o sistema para você e suas Lojas.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {escolherForma ? (
                <EscolhaDaForma
                  forma={forma}
                  onChange={setForma}
                  notaCartao={`Teste grátis de ${TRIAL_DAYS} dias. Hoje você não paga nada.`}
                  id="forma-teste"
                />
              ) : null}
              {porBoleto ? (
                <p className="text-center text-sm text-muted-foreground">
                  {PLAN_PRICE_LABEL} por mês ({PLAN_NAME} com {INCLUDED_SLOTS} Lojas incluídas).
                </p>
              ) : (
              <>
              <ul className="space-y-2 rounded-md border bg-muted/40 p-3 text-sm" data-testid="termos-do-teste">
                <li>
                  <strong>Hoje você não paga nada.</strong>
                </li>
                <li>
                  A primeira cobrança, de {PLAN_PRICE_LABEL}, acontece em{' '}
                  <strong>{dataDaCobranca}</strong>, no fim do teste. Depois, {PLAN_PRICE_LABEL} por mês
                  ({PLAN_NAME} com {INCLUDED_SLOTS} Lojas incluídas).
                </li>
                <li>Para não ser cobrado, {COMO_CANCELAR_NO_TESTE}.</li>
                <li>O teste grátis vale uma vez por CNPJ ou CPF.</li>
              </ul>

              {limitesDoTeste.data ? (
                <div className="space-y-1 text-sm" data-testid="limites-do-teste">
                  <p className="font-medium">Durante o teste, a Conta tem estes limites:</p>
                  <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
                    {resumoDosLimitesDoTeste(limitesDoTeste.data).map((linha) => (
                      <li key={linha}>{linha}</li>
                    ))}
                  </ul>
                  <p className="text-xs text-muted-foreground">
                    Eles existem para evitar abuso e acabam depois do primeiro pagamento.
                  </p>
                </div>
              ) : null}
              </>
              )}

              <ul className="space-y-2 text-sm">
                {PLAN_FEATURES.map((f) => (
                  <li key={f} className="flex items-center gap-2">
                    <Check className="h-4 w-4 text-success flex-shrink-0" /> {f}
                  </li>
                ))}
              </ul>

              {retorno === 'cancel' ? <SaiuDoPagamento /> : null}

              <DadosFiscaisCard contaId={contaId} podeEditar obrigatorio emailPadrao={user?.email ?? ''} semCartao />

              {falha ? (
                <Alert variant="destructive">
                  <AlertTriangle className="h-4 w-4" />
                  <AlertTitle>Pagamento não iniciado</AlertTitle>
                  <AlertDescription className="space-y-2">
                    <p>{falha}</p>
                    <p className="text-xs">Se continuar assim, fale com o suporte pelo contato abaixo.</p>
                  </AlertDescription>
                </Alert>
              ) : null}

              {porBoleto ? (
                <GerarBoletoDaAssinatura desabilitado={faltamDadosFiscais} onPronto={quandoGerouOBoleto} id="boleto-teste" />
              ) : (
                <Button
                  onClick={handleAssinar}
                  disabled={enviando || faltamDadosFiscais}
                  className="w-full bg-success hover:bg-success/90 text-success-foreground"
                >
                  {enviando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                  Começar teste grátis
                </Button>
              )}
              {faltamDadosFiscais ? <AvisoDadosFiscais /> : null}
              {porBoleto ? null : (
                <p className="text-center text-xs text-muted-foreground">
                  O cartão é cadastrado no ambiente seguro do Stripe.
                </p>
              )}

              <Button
                variant="outline"
                onClick={handleReconferir}
                disabled={reconferindo}
                className="w-full gap-2"
              >
                {reconferindo ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                {porBoleto ? 'Já paguei, reconferir acesso' : 'Já cadastrei o cartão, reconferir acesso'}
              </Button>

              <ContatoDeSuporte titulo="Ficou com alguma dúvida?" />
            </CardContent>
          </>
        ) : (
          <>
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-muted">
            <Lock className="h-7 w-7 text-muted-foreground" />
          </div>
          <div className="flex items-center justify-center gap-1.5">
            <CardTitle className="text-2xl">Acesso bloqueado</CardTitle>
            <FeatureHelp helpKey="page:paywall" docsLink={false} />
          </div>
          <CardDescription>
            {podeAssinar ? (
              <>
                {nome && ehConta ? (
                  <>
                    A Conta <strong>{nome}</strong> não está ativa.{' '}
                  </>
                ) : (
                  <>Sua Conta não está ativa. </>
                )}
                {statusDaConta.isSuccess
                  ? `${
                      // Assinatura viva com mensalidade em aberto: "não tem assinatura"
                      // contradizia o aviso logo abaixo ("continua de pé").
                      caminho === 'pagar_em_aberto' && (statusDaConta.data.status === 'past_due' || statusDaConta.data.status === 'active')
                        ? 'A mensalidade da sua assinatura está em aberto.'
                        : motivoSemAssinatura(statusDaConta.data.status)
                    } `
                  : null}
                {caminho === 'pagar_em_aberto'
                  ? 'Pague o que está em aberto para liberar o sistema para todas as suas Lojas.'
                  : 'Assine para liberar o sistema para todas as suas Lojas.'}
              </>
            ) : (
              <>
                {nome ? (
                  <>
                    A Conta responsável {ehConta ? 'por' : 'pela Loja'} <strong>{nome}</strong> não
                    está ativa.{' '}
                  </>
                ) : (
                  <>A Conta a que você pertence não está ativa. </>
                )}
                Por isso o sistema não abre.
              </>
            )}
          </CardDescription>
        </CardHeader>

        {podeAssinar ? (
          // ----------------------------------------------- GERENTE: pode pagar
          <CardContent className="space-y-5">
            <div className="text-center">
              <span className="text-4xl font-bold">{PLAN_PRICE_LABEL}</span>
              <span className="text-muted-foreground">/mês</span>
              <p className="text-sm text-muted-foreground mt-1">
                {PLAN_NAME} com {INCLUDED_SLOTS} Lojas incluídas
              </p>
            </div>

            <ul className="space-y-2 text-sm">
              {PLAN_FEATURES.map((f) => (
                <li key={f} className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-success flex-shrink-0" /> {f}
                </li>
              ))}
            </ul>

            {retorno === 'cancel' ? <SaiuDoPagamento /> : null}

            {situacaoBoleto?.chave === 'primeiro_anulado' ? (
              <Alert data-testid="boleto-anterior-vencido">
                <Info className="h-4 w-4" />
                <AlertTitle>{situacaoBoleto.titulo}</AlertTitle>
                <AlertDescription>{situacaoBoleto.descricao}</AlertDescription>
              </Alert>
            ) : null}

            {caminho === 'pagar_em_aberto' ? <AssinaturaAindaAberta status={statusDaConta.data?.status} /> : null}
            {caminho === 'erro_do_boleto' ? <ErroAoLerOBoleto onTentar={() => boleto.recarregar()} /> : null}

            {caminho === 'assinar' ? (
            <>
            {statusDaConta.data?.status === 'canceled' ? (
              <Alert data-testid="assinatura-antiga-cancelada">
                <Info className="h-4 w-4" />
                <AlertTitle>A assinatura nova é separada da antiga</AlertTitle>
                <AlertDescription>{TEXTO_ASSINATURA_CANCELADA}</AlertDescription>
              </Alert>
            ) : null}

            {escolherForma ? (
              <EscolhaDaForma
                forma={forma}
                onChange={setForma}
                notaCartao="A cobrança começa hoje, no cartão."
                id="forma-assinar"
              />
            ) : null}

            {TRIAL_OFFER_ENABLED && disponibilidade.documentoJaUsou === true && !porBoleto ? (
              <Alert data-testid="documento-ja-teve-teste">
                <AlertTitle>Este CNPJ ou CPF já teve um teste grátis</AlertTitle>
                <AlertDescription>
                  O teste grátis vale uma vez por CNPJ ou CPF, e este documento já teve o dele no {nomeDaMarca()}.
                  A assinatura começa hoje, com a primeira cobrança no dia do pagamento.
                </AlertDescription>
              </Alert>
            ) : null}

            <DadosFiscaisCard contaId={contaId} podeEditar obrigatorio emailPadrao={user?.email ?? ''} semCartao />

            {falha ? (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Pagamento não iniciado</AlertTitle>
                <AlertDescription className="space-y-2">
                  <p>{falha}</p>
                  <p className="text-xs">
                    Se continuar assim, fale com o suporte pelo contato abaixo. Ninguém precisa
                    ficar sem acesso esperando o pagamento.
                  </p>
                </AlertDescription>
              </Alert>
            ) : null}

            {porBoleto ? (
              <GerarBoletoDaAssinatura desabilitado={faltamDadosFiscais} onPronto={quandoGerouOBoleto} id="boleto-assinar" />
            ) : (
              <Button
                onClick={handleAssinar}
                disabled={enviando || faltamDadosFiscais}
                className="w-full bg-success hover:bg-success/90 text-success-foreground"
              >
                {enviando ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                Assinar agora por {PLAN_PRICE_LABEL}/mês
              </Button>
            )}
            {faltamDadosFiscais ? <AvisoDadosFiscais /> : null}
            </>
            ) : null}

            <Button
              variant="outline"
              onClick={handleReconferir}
              disabled={reconferindo}
              className="w-full gap-2"
            >
              {reconferindo ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              Já paguei, reconferir acesso
            </Button>

            <ContatoDeSuporte titulo="Prefere resolver com uma pessoa?" />
          </CardContent>
        ) : (
          // ------------------------------ GESTOR / ATENDENTE: nada a contratar
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Quem contrata o plano é a <strong>Conta</strong>, nunca a Loja. A Loja onde você
              trabalha herda o acesso dela, então não há nada para você assinar ou configurar
              nesta tela.
            </p>
            <p className="text-sm text-muted-foreground">
              Fale com a pessoa responsável pela Conta, o <strong>Gerente</strong>. Assim que o
              acesso for regularizado, todas as Lojas voltam juntas e você entra normalmente. Não
              é preciso liberar uma por uma.
            </p>

            <ContatoDeSuporte titulo="Não sabe quem responde pela Conta?" />
          </CardContent>
        )}

          </>
        )}

        <CardFooter className="justify-center">
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground gap-2"
            onClick={() => logout()}
          >
            <LogOut className="h-4 w-4" />
            Sair
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
};

/** Por que o botão está travado. */
const AvisoDadosFiscais = () => (
  <p className="text-center text-xs text-muted-foreground" data-testid="assinar-precisa-dados">
    Preencha e salve os dados para a nota fiscal acima para continuar.
  </p>
);

/** Aviso de quem voltou do Stripe pelo "voltar", sem concluir. */
const SaiuDoPagamento = () => (
  <Alert>
    <Info className="h-4 w-4" />
    <AlertDescription>Você saiu do pagamento antes de terminar. Nada foi cobrado.</AlertDescription>
  </Alert>
);

/**
 * A saída que nunca falha. Está nas duas variantes de propósito: o checkout
 * pode estar fora do ar e o Gerente pode não estar por perto — em nenhum dos
 * dois casos a tela pode virar um beco sem saída.
 */
const ContatoDeSuporte = ({ titulo }: { titulo: string }) => {
  const email = useMarca().suporte.email;
  if (!email) return null;
  return (
  <div className="rounded-md border bg-muted/40 p-3 space-y-2">
    <p className="text-xs font-medium">{titulo}</p>
    <a
      href={`mailto:${email}`}
      className="inline-flex items-center gap-2 text-xs text-brand-primary hover:underline"
    >
      <Mail className="h-3.5 w-3.5" />
      Falar com o suporte por email
    </a>
    <p className="text-xs text-muted-foreground">{email}</p>
  </div>
  );
};
