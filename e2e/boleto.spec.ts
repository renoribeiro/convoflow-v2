import { test, expect as expectBase, type BrowserContext, type Page } from '@playwright/test';
import { installSupabaseMock, type MockRole } from './support/supabaseMock';
import {
  NUMERO,
  URL_BOLETO,
  URL_PDF,
  contaTrancada,
  dadosDaNotaCompletos,
  estadoDe,
  json,
  linhaDaConta,
  linhaDoBoleto,
  linhaDoPainel,
  servirCobrancaBoleto,
  servirPainelDeBoletos,
  servirRecusas,
  linhaRecusada,
  type Chamada,
} from './support/boletoMock';
import { boletoParaTela } from '../supabase/functions/_shared/boleto';
import { classificarRecusa, respostaDaRecusa } from '../supabase/functions/_shared/boleto-recusa';

/**
 * Boleto, sessão 3 (as telas), no navegador de verdade, com o backend falso.
 *
 * O interruptor fica no servidor (BOLETO_LIGADO / BOLETO_CONTAS_TESTE): a tela
 * mostra o boleto só quando cobranca-boleto responde `liberado: true`. Aqui o
 * "ligado" é o modo de teste (a Conta de teste na lista); o "desligado" é o
 * que todo cliente vê hoje, e o cartão segue igual.
 *
 * COMO RODAR
 *   npx playwright test e2e/boleto.spec.ts
 */

test.use({ serviceWorkers: 'block' });
const expect = expectBase.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 60_000 });

async function abrirComo(context: BrowserContext, role: MockRole): Promise<Page> {
  await installSupabaseMock(context, role);
  return context.newPage();
}

/** O que teste_gratis_disponivel responde (decide a variante da tela de bloqueio). */
async function testeGratis(context: BrowserContext, resposta: 'disponivel' | 'conta_ja_assinou') {
  await context.route(/\/rest\/v1\/rpc\/teste_gratis_disponivel/, (route) =>
    route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204 }) : json(route, resposta),
  );
}

/** O checkout do cartão: devolve um endereço falso do Stripe e guarda o pedido. */
async function checkoutDoCartao(context: BrowserContext): Promise<unknown[]> {
  const pedidos: unknown[] = [];
  await context.route(/\/functions\/v1\/create-checkout-session/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204 });
    pedidos.push(route.request().postDataJSON());
    return json(route, { url: 'https://checkout.stripe.com/c/pay/cs_test_FAKE' });
  });
  await context.route(/checkout\.stripe\.com/, (route) =>
    route.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>Stripe falso</body></html>' }),
  );
  return pedidos;
}

// ------------------------------------------------------------ desligado --

test.describe('interruptor desligado: o cliente não vê boleto', () => {
  test('tela de bloqueio: sem escolha, o cartão segue igual até o Stripe', async ({ context }) => {
    const page = await abrirComo(context, 'gerente');
    await contaTrancada(context);
    await testeGratis(context, 'conta_ja_assinou');
    await dadosDaNotaCompletos(context);
    // Servidor com o interruptor desligado: liberado false, nenhum boleto.
    const chamadas = await servirCobrancaBoleto(context, { estado: () => estadoDe([], { liberado: false, assinatura: null }) });
    const pedidos = await checkoutDoCartao(context);
    await page.goto('/dashboard');

    const assinar = page.getByRole('button', { name: 'Assinar agora' });
    await expect(assinar).toBeEnabled();
    expect(chamadas.map((c) => c.acao)).toContain('estado');
    await expect(page.getByTestId('forma-de-pagamento')).toHaveCount(0);
    await expect(page.getByText('Boleto', { exact: false })).toHaveCount(0);

    await assinar.click();
    await page.waitForURL(/checkout\.stripe\.com/);
    expect(pedidos).toHaveLength(1);
    expect(JSON.stringify(pedidos[0])).not.toMatch(/boleto/i);
    expect(chamadas.filter((c) => c.acao !== 'estado')).toEqual([]);
  });

  test('servidor sem resposta de boleto (como as outras specs): nada muda', async ({ context }) => {
    const page = await abrirComo(context, 'gerente');
    await contaTrancada(context);
    await testeGratis(context, 'conta_ja_assinou');
    await dadosDaNotaCompletos(context);
    await page.goto('/dashboard');
    await expect(page.getByRole('button', { name: 'Assinar agora' })).toBeEnabled();
    await expect(page.getByTestId('forma-de-pagamento')).toHaveCount(0);
  });

  test('aba Assinatura: sem escolha nem quadro do boleto, botão do cartão de sempre', async ({ context }) => {
    const page = await abrirComo(context, 'gerente');
    await linhaDaConta(context, { subscription_status: null, manual_access_granted: true });
    await dadosDaNotaCompletos(context);
    await servirCobrancaBoleto(context, { estado: () => estadoDe([], { liberado: false, assinatura: null }) });
    await page.goto('/dashboard/settings?tab=subscription');

    await expect(page.getByRole('button', { name: /Assinar por R\$/ })).toBeVisible();
    await expect(page.getByTestId('forma-de-pagamento')).toHaveCount(0);
    await expect(page.getByTestId('cartao-boleto')).toHaveCount(0);
  });

  test('Gestor na tela de bloqueio nem pergunta pelo boleto', async ({ context }) => {
    const page = await abrirComo(context, 'gestor');
    await contaTrancada(context);
    const chamadas = await servirCobrancaBoleto(context, { estado: () => estadoDe([], { liberado: true, assinatura: null }) });
    await page.goto('/dashboard');
    await expect(page.getByText(/Gerente/).first()).toBeVisible();
    await expect(page.getByTestId('forma-de-pagamento')).toHaveCount(0);
    expect(chamadas).toEqual([]);
  });

});

test.describe('página de Ajuda', () => {
  test('Ajuda: o Gerente acha "Pagamento por boleto"', async ({ context }) => {
    const page = await abrirComo(context, 'gerente');
    await page.goto('/dashboard/help');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.getByRole('searchbox').or(page.getByPlaceholder(/Buscar/)).first().fill('boleto');
    await expect(page.getByRole('button', { name: /Pagamento por boleto/ }).first()).toBeVisible();
  });

  test('Ajuda: o Atendente não vê a entrada do boleto', async ({ context }) => {
    const page = await abrirComo(context, 'atendente');
    await page.goto('/dashboard/help');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.getByRole('searchbox').or(page.getByPlaceholder(/Buscar/)).first().fill('boleto');
    await expect(page.getByRole('button', { name: /Pagamento por boleto/ })).toHaveCount(0);
  });
});

// --------------------------------------------- ligado (modo de teste) --

test.describe('modo de teste: assinar por boleto', () => {
  test('tela de bloqueio: escolhe Boleto, gera com cupom e vê o boleto', async ({ context }) => {
    const page = await abrirComo(context, 'gerente');
    await contaTrancada(context);
    await testeGratis(context, 'conta_ja_assinou');
    await dadosDaNotaCompletos(context);
    const primeiro = linhaDoBoleto({ primeira: true, venceEmDias: 5 });
    let linhas: typeof primeiro[] = [];
    const chamadas = await servirCobrancaBoleto(context, {
      estado: () => estadoDe(linhas, { assinatura: linhas.length ? primeiro.stripe_subscription_id : null }),
      responder: (c) => {
        if (c.acao !== 'assinar') return { status: 400, body: { error: 'Ação desconhecida.' } };
        linhas = [primeiro];
        return { body: { ok: true, situacao: 'boleto', boleto: boletoParaTela(primeiro, new Date()) } };
      },
    });
    const pedidos = await checkoutDoCartao(context);
    await page.goto('/dashboard');

    const forma = page.getByTestId('forma-de-pagamento');
    await expect(forma).toBeVisible();
    await expect(page.getByRole('radio', { name: /^Cartão/ })).toBeChecked();
    await expect(page.getByTestId('boleto-sem-teste')).toHaveCount(0);
    await page.getByRole('radio', { name: /^Boleto/ }).click();
    await expect(page.getByTestId('boleto-sem-teste')).toHaveText(
      'No boleto não há teste grátis. O acesso libera assim que o pagamento for confirmado, em até 1 dia útil.',
    );
    await expect(page.getByRole('button', { name: 'Assinar agora' })).toHaveCount(0);

    await page.getByLabel('Cupom de desconto (opcional)').fill('PROMO10');
    await page.getByRole('button', { name: 'Gerar boleto' }).click();

    await expect(page.getByRole('heading', { name: 'Boleto gerado' })).toBeVisible();
    await expect(page.getByTestId('boleto-valor')).toHaveText(/R\$\s?499,90/);
    await expect(page.getByTestId('boleto-vencimento')).toHaveText(/\d{2}\/\d{2}\/\d{4}/);
    await expect(page.getByLabel('Código do boleto')).toHaveValue(NUMERO);
    await expect(page.getByRole('button', { name: 'Copiar' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Abrir boleto' })).toHaveAttribute('href', URL_BOLETO);
    await expect(page.getByRole('link', { name: 'Baixar PDF' })).toHaveAttribute('href', URL_PDF);
    await expect(page.getByTestId('boleto-por-email')).toContainText('enviamos este boleto por email');
    await expect(page.getByRole('button', { name: 'Já paguei, reconferir acesso' })).toBeVisible();

    expect(chamadas.find((c) => c.acao === 'assinar')).toEqual({ acao: 'assinar', cupom: 'PROMO10' });
    expect(pedidos).toEqual([]);
  });

  test('teste grátis disponível: com Boleto o título vira "Assine" e os termos do teste somem', async ({ context }) => {
    const page = await abrirComo(context, 'gerente');
    await contaTrancada(context);
    await testeGratis(context, 'disponivel');
    await dadosDaNotaCompletos(context);
    await servirCobrancaBoleto(context, { estado: () => estadoDe([], { assinatura: null }) });
    await page.goto('/dashboard');

    await expect(page.getByRole('heading', { name: /Comece seu teste grátis/ })).toBeVisible();
    await expect(page.getByTestId('termos-do-teste')).toBeVisible();
    await page.getByRole('radio', { name: /^Boleto/ }).click();
    await expect(page.getByRole('heading', { name: 'Assine o ConvoFlow' })).toBeVisible();
    await expect(page.getByTestId('termos-do-teste')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Começar teste grátis' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Gerar boleto' })).toBeEnabled();
  });

  test('aba Assinatura: escolhe Boleto e gera; depois só espera o pagamento', async ({ context }) => {
    const page = await abrirComo(context, 'gerente');
    await linhaDaConta(context, { subscription_status: null, manual_access_granted: true });
    await dadosDaNotaCompletos(context);
    const primeiro = linhaDoBoleto({ primeira: true, venceEmDias: 5 });
    let linhas: typeof primeiro[] = [];
    await servirCobrancaBoleto(context, {
      estado: () => estadoDe(linhas, { assinatura: null }),
      responder: () => {
        linhas = [primeiro];
        return { body: { ok: true, situacao: 'boleto', boleto: boletoParaTela(primeiro, new Date()) } };
      },
    });
    await page.goto('/dashboard/settings?tab=subscription');

    await page.getByRole('radio', { name: /^Boleto/ }).click();
    await expect(page.getByTestId('boleto-sem-teste')).toBeVisible();
    await page.getByRole('button', { name: 'Gerar boleto' }).click();

    const quadro = page.getByTestId('cartao-boleto');
    await expect(quadro).toContainText('Boleto aguardando pagamento');
    await expect(page.getByLabel('Código do boleto')).toHaveValue(NUMERO);
    await expect(page.getByTestId('assinatura-espera-boleto')).toBeVisible();
    await expect(page.getByTestId('forma-de-pagamento')).toHaveCount(0);
  });
});

// ------------------------------------------------- situações na aba --

test.describe('modo de teste: a situação do boleto na aba Assinatura', () => {
  const assinante = { subscription_id: 'sub_FAKEatual', subscription_status: 'active', manual_access_granted: false };

  test('aguardando: dias até o bloqueio, Ver boleto mostra o código', async ({ context }) => {
    const page = await abrirComo(context, 'gerente');
    await linhaDaConta(context, assinante);
    await dadosDaNotaCompletos(context);
    await servirCobrancaBoleto(context, { estado: () => estadoDe([linhaDoBoleto({ venceEmDias: 2 })]) });
    await page.goto('/dashboard/settings?tab=subscription');

    const quadro = page.getByTestId('boleto-da-conta');
    await expect(quadro).toHaveAttribute('data-situacao', 'aguardando');
    await expect(quadro).toContainText('Boleto aguardando pagamento');
    await expect(page.getByTestId('boleto-dias-para-bloqueio')).toContainText(/Faltam \d+ dias para o bloqueio/);
    await expect(page.getByRole('button', { name: 'Gerar novo boleto' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Atualizar cartão' })).toHaveCount(0);
    const ver = page.getByRole('button', { name: 'Ver boleto' });
    await ver.click();
    await expect(page.getByRole('button', { name: 'Esconder boleto' })).toHaveAttribute('aria-expanded', 'true');
    await expect(page.getByLabel('Código do boleto')).toHaveValue(NUMERO);
  });

  test('vencido: adicionais travados, Lojas travadas e "Gerar novo boleto" troca o boleto', async ({ context }) => {
    const page = await abrirComo(context, 'gerente');
    await linhaDaConta(context, { ...assinante, subscription_status: 'past_due' });
    await dadosDaNotaCompletos(context);
    const vencido = linhaDoBoleto({ venceEmDias: -2, boletoValeDias: -2 });
    const novo = { ...vencido, boleto_vence_em: new Date(Date.now() + 5 * 86_400_000).toISOString(), geracoes: 2 };
    let atual = vencido;
    const chamadas: Chamada[] = await servirCobrancaBoleto(context, {
      estado: () => estadoDe([atual]),
      responder: (c) => {
        if (c.acao !== 'gerar_novo') return { status: 400, body: { error: 'Ação desconhecida.' } };
        atual = novo;
        return { body: { ok: true, situacao: 'novo', boleto: boletoParaTela(novo, new Date()) } };
      },
    });
    await page.goto('/dashboard/settings?tab=subscription');

    const quadro = page.getByTestId('boleto-da-conta');
    await expect(quadro).toHaveAttribute('data-situacao', 'vencido');
    await expect(quadro).toContainText('Boleto vencido, gere um novo');
    await expect(page.getByTestId('adicionais-travados')).toContainText('Adicionais travados');
    await expect(page.getByTestId('lojas-travadas-boleto')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Contratar \d+ Loja/ })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Ver boleto' })).toHaveCount(0);

    await page.getByRole('button', { name: 'Gerar novo boleto' }).click();
    await expect(page.getByText('Boleto novo gerado').first()).toBeVisible();
    await expect(quadro).toHaveAttribute('data-situacao', 'aguardando');
    expect(chamadas.filter((c) => c.acao === 'gerar_novo')).toHaveLength(1);
  });

  test('mensalidade recusada: "Boleto não gerado", e o botão diz o campo a conferir', async ({ context }) => {
    const page = await abrirComo(context, 'gerente');
    await linhaDaConta(context, assinante);
    await dadosDaNotaCompletos(context);
    const semBoleto = linhaDoBoleto({ venceEmDias: 4, boleto_vence_em: null, boleto_numero: null, boleto_url: null, boleto_pdf: null, geracoes: 0 });
    const r = respostaDaRecusa(classificarRecusa({ type: 'StripeInvalidRequestError', code: 'postal_code_invalid' }), 'gerar_novo');
    await servirCobrancaBoleto(context, { estado: () => estadoDe([semBoleto]), responder: () => ({ status: r.status, body: { error: r.mensagem, code: r.code } }) });
    await page.goto('/dashboard/settings?tab=subscription');

    const quadro = page.getByTestId('boleto-da-conta');
    await expect(quadro).toHaveAttribute('data-situacao', 'sem_boleto');
    await expect(quadro).toContainText('Boleto não gerado');
    await page.getByRole('button', { name: 'Gerar novo boleto' }).click();
    await expect(page.getByText('Confira o CEP nos dados para a nota fiscal, salve e tente de novo.')).toBeVisible();
  });

  test('pago: selo "Pago", sem botões de boleto', async ({ context }) => {
    const page = await abrirComo(context, 'gerente');
    await linhaDaConta(context, assinante);
    await dadosDaNotaCompletos(context);
    const pago = linhaDoBoleto({ venceEmDias: -10, situacao: 'pago', pago_em: new Date().toISOString() });
    await servirCobrancaBoleto(context, { estado: () => estadoDe([pago]) });
    await page.goto('/dashboard/settings?tab=subscription');

    const quadro = page.getByTestId('boleto-da-conta');
    await expect(quadro).toHaveAttribute('data-situacao', 'pago');
    await expect(quadro).toContainText('Pago');
    await expect(page.getByRole('button', { name: 'Ver boleto' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Gerar novo boleto' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Atualizar cartão' })).toHaveCount(0);
    await expect(page.getByTestId('adicionais-travados')).toHaveCount(0);
  });
});

// ------------------------------------------------- o Stripe recusou --

for (const [nome, erro, frase] of [
  ['CPF ou CNPJ', { type: 'StripeInvalidRequestError', code: 'tax_id_invalid' }, 'Confira o CPF ou CNPJ nos dados para a nota fiscal, salve e tente de novo. Nada foi cobrado.'],
  ['problema nosso', { type: 'StripeAPIError' }, 'Não é problema nos seus dados. Assine com cartão ou tente mais tarde.'],
  ['motivo desconhecido', { type: 'StripeInvalidRequestError', code: 'novo' }, 'Ainda não sabemos o motivo, e nossa equipe já foi avisada.'],
] as const) {
  test(`ao assinar, boleto recusado (${nome}): a tela mostra a frase do servidor e o botão volta`, async ({ context }) => {
    const page = await abrirComo(context, 'gerente');
    await contaTrancada(context);
    await testeGratis(context, 'conta_ja_assinou');
    await dadosDaNotaCompletos(context);
    const r = respostaDaRecusa(classificarRecusa(erro), 'assinar');
    await servirCobrancaBoleto(context, {
      estado: () => estadoDe([], { assinatura: null }),
      responder: () => ({ status: r.status, body: { error: r.mensagem, code: r.code } }),
    });
    await page.goto('/dashboard');
    await page.getByRole('radio', { name: /^Boleto/ }).click();
    await page.getByRole('button', { name: 'Gerar boleto' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Boleto não gerado' })).toContainText(frase);
    await expect(page.getByRole('button', { name: 'Gerar boleto' })).toBeEnabled();
  });
}

// -------------------------------------------- Conta bloqueada por boleto --

test('tela de bloqueio: Conta bloqueada por boleto gera o novo e paga sem ligar para ninguém', async ({ context }) => {
  const page = await abrirComo(context, 'gerente');
  await contaTrancada(context);
  await testeGratis(context, 'conta_ja_assinou');
  await dadosDaNotaCompletos(context);
  const vencido = linhaDoBoleto({ venceEmDias: -6, boletoValeDias: -6 });
  const novo = { ...vencido, boleto_vence_em: new Date(Date.now() + 5 * 86_400_000).toISOString(), geracoes: 2 };
  let atual = vencido;
  await servirCobrancaBoleto(context, {
    estado: () => estadoDe([atual]),
    responder: () => {
      atual = novo;
      return { body: { ok: true, situacao: 'novo', boleto: boletoParaTela(novo, new Date()) } };
    },
  });
  await page.goto('/dashboard');

  await expect(page.getByRole('heading', { name: 'Acesso bloqueado por falta de pagamento' })).toBeVisible();
  await expect(page.getByTestId('boleto-da-conta')).toHaveAttribute('data-situacao', 'bloqueado');
  await expect(page.getByTestId('forma-de-pagamento')).toHaveCount(0);
  await page.getByRole('button', { name: 'Gerar novo boleto' }).click();
  await expect(page.getByText('Boleto novo gerado').first()).toBeVisible();
  // Na tela de bloqueio o boleto já vem aberto: é o que a pessoa veio fazer.
  await expect(page.getByRole('button', { name: 'Esconder boleto' })).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('link', { name: 'Abrir boleto' })).toHaveAttribute('href', URL_BOLETO);
  await expect(page.getByRole('button', { name: 'Já paguei, reconferir acesso' })).toBeVisible();
});

// ------------------------------------------------------- Superadmin --

test('superadmin: Faturamento › Boletos mostra as Contas no boleto com links', async ({ context }) => {
  const page = await abrirComo(context, 'superadmin');
  await context.route(/\/functions\/v1\/stripe-admin/, (route) =>
    route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 204 })
      : json(route, {
          generatedAt: '2026-12-14T12:00:00Z', mode: 'live', currency: 'brl',
          mrr: { net: 0, gross: 0, plan: 0, extraStores: 0, extraAttendants: 0, other: 0, discounts: 0, subscriptions: 0 },
          upcoming: [], revenueByMonth: [], failedPayments: [], legacy: [], warnings: [],
        }),
  );
  const bloqueado = linhaDoBoleto({ venceEmDias: -6, tenant_id: 'aaaaaaaa-0000-4000-8000-000000000001', stripe_invoice_id: 'in_FAKE1' });
  const vencido = linhaDoBoleto({ venceEmDias: -1, tenant_id: 'aaaaaaaa-0000-4000-8000-000000000002', stripe_invoice_id: 'in_FAKE2' });
  const aguardando = linhaDoBoleto({ venceEmDias: 3, tenant_id: 'aaaaaaaa-0000-4000-8000-000000000003', stripe_invoice_id: 'in_FAKE3' });
  const pago = linhaDoBoleto({ venceEmDias: -30, situacao: 'pago', pago_em: '2026-11-15T12:00:00Z', tenant_id: 'aaaaaaaa-0000-4000-8000-000000000003', stripe_invoice_id: 'in_FAKE4' });
  await servirPainelDeBoletos(context, [
    linhaDoPainel(bloqueado, 'Conta Alfa', { subscription_status: 'past_due' }),
    linhaDoPainel(vencido, 'Conta Beta', { subscription_status: 'past_due' }),
    linhaDoPainel(aguardando, 'Conta Gama'),
    linhaDoPainel(pago, 'Conta Gama'),
  ]);
  await servirRecusas(context, [
    linhaRecusada('Conta Delta'),
    linhaRecusada('Conta Alfa', { id: 'aaaaaaaa-0000-4000-8000-0000000000b2', momento: 'renovacao', classe: 'nosso', campo: null, tipo: 'StripeAPIError', codigo: null, mensagem: null, pedido: 'req_FAKE2' }),
  ]);
  await page.goto('/dashboard/admin');
  await page.getByRole('tab', { name: 'Faturamento' }).click();
  await page.getByRole('tab', { name: 'Boletos' }).click();

  const painel = page.getByTestId('boletos-da-plataforma');
  await expect(painel).toContainText('Contas no boleto');
  const abertos = page.getByRole('table', { name: 'Boletos em aberto' });
  await expect(abertos).toContainText('Conta Alfa');
  await expect(abertos).toContainText('Conta bloqueada');
  await expect(abertos).toContainText('Vencido');
  await expect(abertos).toContainText('Aguardando pagamento');
  await expect(page.getByRole('link', { name: 'Boleto de Conta Alfa', exact: true })).toHaveAttribute('href', URL_BOLETO);
  const recusados = page.getByRole('table', { name: 'Boletos recusados pelo Stripe' });
  await expect(recusados).toContainText('Conta Delta');
  await expect(recusados).toContainText('Dado do cliente: CPF ou CNPJ');
  await expect(recusados).toContainText('tax_id_invalid');
  await expect(recusados).toContainText('Pedido req_FAKE1');
  await expect(recusados).toContainText('Nosso ou do Stripe');
  await expect(painel).toContainText('Pagos e anulados');
});
