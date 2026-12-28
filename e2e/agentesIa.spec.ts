import { test, expect as expectBase, type BrowserContext, type Page, type Route } from '@playwright/test';
import { installSupabaseMock, IDS, type MockRole } from './support/supabaseMock';

/**
 * Agentes de IA (2026-12-09), no navegador.
 *
 * Chave DESLIGADA (o padrão do backend falso: agentes_ia_liberado não devolve
 * true): o menu não tem "Agentes de IA" e o endereço volta ao Dashboard, sem
 * "Você não tem acesso" (a pessoa nem fica sabendo da tela).
 *
 * Chave LIGADA (agentes_ia_liberado devolve true): o menu tem o item, a página
 * mostra os cartões, "Criar novo agente" abre o painel de passos na mesma
 * página, e o passo "Testar e ligar" diz "IA não configurada", com o botão
 * Ligar travado. Com tudo certo, testa e liga. O Atendente vê, sem botão de
 * criar. Em Conversas: a sugestão com um clique, a marca na mensagem gravada e
 * "Pausar agente nesta conversa".
 *
 * Backend falso (e2e/support/supabaseMock.ts): nada chega ao Supabase.
 *
 * COMO RODAR
 *   npx playwright test e2e/agentesIa.spec.ts
 */

test.use({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 } });
const expect = expectBase.configure({ timeout: 20_000 });
test.describe.configure({ timeout: 90_000 });

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
  'access-control-expose-headers': '*',
};
const json = (route: Route, body: unknown) =>
  route.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) });

const agora = new Date().toISOString();
const AGENTE = {
  id: 'aaaaaaaa-0000-4000-8000-000000000301',
  tenant_id: IDS.tenant,
  nome: 'Ana',
  funcao: 'atendimento',
  tom: 'amigavel',
  ligado: false,
  instancias: [IDS.instance],
  horario: { modo: 'sempre' },
  passagem: {},
  contatos: 'todos',
  modo_sugestao: true,
  site: null,
  followup_ligado: false,
  followup_sequencia_id: null,
  criado_por: null,
  created_at: agora,
  updated_at: agora,
};

/** Liga (ou deixa desligada) a liberação e fixa as linhas das tabelas da tela. */
/** A Loja com o horário salvo em Configurações › Horário. */
const COM_HORARIO = { business_hours: { timezone: 'America/Sao_Paulo', schedule: { '0': null, '1': { start: '09:00', end: '18:00' }, '2': { start: '09:00', end: '18:00' }, '3': { start: '09:00', end: '18:00' }, '4': { start: '09:00', end: '18:00' }, '5': { start: '09:00', end: '18:00' }, '6': null } } };

async function preparar(context: BrowserContext, papel: MockRole, liberada: boolean, ajustesDaLoja?: Record<string, unknown>): Promise<Page> {
  await installSupabaseMock(context, papel, { ajustesDaLoja });
  await context.route(/\/rest\/v1\/rpc\/agentes_ia_liberado/, (route) =>
    route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: CORS }) : json(route, liberada),
  );
  await context.route(/\/rest\/v1\/agentes_ia(\?|$)/, (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (req.method() !== 'GET') return route.fallback();
    return json(route, [AGENTE]);
  });
  await context.route(/\/rest\/v1\/agentes_ia_conhecimento(\?|$)/, (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (req.method() !== 'GET') return route.fallback();
    return json(route, [
      { id: 'aaaaaaaa-0000-4000-8000-000000000311', agente_id: AGENTE.id, tenant_id: IDS.tenant, tipo: 'texto', titulo: null, inicio: 'Abrimos de segunda a sábado.', caracteres: 6200, arquivo_nome: null, arquivo_tipo: null, pagina_url: null, created_at: agora },
    ]);
  });
  await rotaDosEstudos(context, () => null);
  await context.route(/\/rest\/v1\/agentes_ia_sites/, (route) =>
    route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: CORS }) : route406(route),
  );
  return context.newPage();
}

/** O que o agente já aprendeu: a linha aprovada, ou nenhuma. */
async function rotaDosEstudos(context: BrowserContext, aprovado: () => unknown) {
  await context.route(/\/rest\/v1\/agentes_ia_estudos/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const linha = aprovado();
    return linha ? json(route, linha) : route406(route);
  });
}

const menu = (page: Page) => page.locator('nav').filter({ has: page.locator('a[href="/dashboard/help"]') }).first();

test.describe('chave desligada', () => {
  for (const papel of ['gestor', 'gerente', 'atendente'] as MockRole[]) {
    test(`${papel}: sem item no menu e o endereço volta ao Dashboard`, async ({ context }) => {
      const page = await preparar(context, papel, false);
      await page.goto('/dashboard');
      await expect(menu(page).locator('a[href="/dashboard/help"]')).toBeVisible();
      await expect(menu(page).locator('a[href="/dashboard/ai-agents"]')).toHaveCount(0);

      await page.goto('/dashboard/ai-agents');
      await expect(page).toHaveURL(/\/dashboard$/);
      await expect(page.getByTestId('sem-acesso')).toHaveCount(0);
      await expect(page.getByRole('heading', { name: 'Agentes de IA' })).toHaveCount(0);
    });
  }
});

test.describe('chave ligada', () => {
  test('gestor: menu, cartões, criar novo agente e os seis passos', async ({ context }) => {
    const page = await preparar(context, 'gestor', true);
    await page.goto('/dashboard');
    await menu(page).locator('a[href="/dashboard/ai-agents"]').click();
    await expect(page).toHaveURL(/\/dashboard\/ai-agents$/);
    await expect(page.getByRole('heading', { name: 'Agentes de IA', level: 1 })).toBeVisible();

    const cartao = page.getByTestId('cartao-do-agente');
    await expect(cartao).toHaveCount(1);
    await expect(cartao.getByText('Ana')).toBeVisible();
    await expect(cartao.getByText('Desligado')).toBeVisible();

    // Criar novo: o painel abre na mesma página, só o passo 1 liberado.
    await page.getByRole('button', { name: 'Criar novo agente' }).first().click();
    const painel = page.getByTestId('painel-do-agente');
    await expect(painel).toBeVisible();
    await expect(page).toHaveURL(/\/dashboard\/ai-agents$/);
    const passos = painel.getByRole('navigation', { name: 'Passos do agente' });
    await expect(passos.getByRole('button', { name: /Quem é/ })).toBeEnabled();
    for (const nome of [/O que ele sabe/, /Aprender com a equipe/, /Onde e quando/, /Follow up/, /Testar e ligar/]) {
      await expect(passos.getByRole('button', { name: nome })).toBeDisabled();
    }
    await expect(painel.getByRole('textbox', { name: 'Nome do agente' })).toBeVisible();
    await expect(painel.getByRole('button', { name: 'Criar agente' })).toBeVisible();
    await painel.getByRole('button', { name: 'Fechar o painel do agente' }).click();

    // Agente salvo: todos os passos abrem.
    await cartao.getByRole('button', { name: /Editar o agente Ana/ }).click();
    await expect(painel).toBeVisible();
    await passos.getByRole('button', { name: /O que ele sabe/ }).click();
    await expect(page.getByTestId('contador-de-paginas')).toContainText('3 de 200 páginas usadas');

    await passos.getByRole('button', { name: /Aprender com a equipe/ }).click();
    await expect(painel.getByText('Em breve')).toHaveCount(0);
    await expect(painel.getByRole('combobox', { name: 'Quem vai ensinar' })).toBeVisible();
    // A IA sem chave: dá para ver o material, não dá para estudar.
    await expect(page.getByTestId('ia-nao-configurada')).toContainText('IA não configurada');
    await expect(page.getByTestId('botao-estudar')).toBeDisabled();

    await passos.getByRole('button', { name: /Onde e quando/ }).click();
    await expect(painel.getByText('Fica salvo, mas só começa a valer quando o agente for ligado.')).toBeVisible();

    await expect(painel.getByRole('switch', { name: 'Modo sugestão' })).toBeChecked();

    await passos.getByRole('button', { name: /Testar e ligar/ }).click();
    await expect(page.getByTestId('ia-nao-configurada')).toContainText('IA não configurada');
    await expect(page.getByTestId('falta-para-ligar')).toContainText('limite de gasto por mês');
    await expect(page.getByTestId('botao-ligar')).toBeDisabled();
    await expect(page.getByRole('textbox', { name: 'Mensagem de teste' })).toBeDisabled();
  });

  test('gestor: o agente lê o site da Loja, com o contador, e lê de novo', async ({ context }) => {
    const page = await preparar(context, 'gestor', true);
    const pedidos: unknown[] = [];
    let linha: Record<string, unknown> | null = null;
    const site = (mudar: Record<string, unknown>) => ({
      agente_id: AGENTE.id, tenant_id: IDS.tenant, endereco: 'exemplo.com.br', estado: 'lendo', paginas_lidas: 0, limite_paginas: 50,
      aviso: null, comecado_em: agora, terminado_em: null, updated_at: new Date().toISOString(), ...mudar,
    });
    await context.route(/\/rest\/v1\/agentes_ia_sites/, (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      return linha ? json(route, linha) : route406(route);
    });
    await context.route(/\/functions\/v1\/agentes-ia-site/, (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      pedidos.push(route.request().postDataJSON());
      linha = site({ paginas_lidas: 12 });
      return json(route, { ok: true, limite: 50 });
    });
    await page.goto('/dashboard/ai-agents');
    await page.getByRole('button', { name: /Editar o agente Ana/ }).click();
    const painel = page.getByTestId('painel-do-agente');
    await painel.getByRole('button', { name: /O que ele sabe/ }).click();
    await painel.getByRole('tab', { name: 'Site' }).click();
    const campo = painel.getByRole('textbox', { name: 'Endereço do site' });
    await campo.fill('meu site');
    await painel.getByRole('button', { name: 'Ler o site' }).click();
    await expect(painel.getByText('Escreva só o endereço do site, como exemplo.com.br.')).toBeVisible();
    expect(pedidos).toEqual([]);

    await campo.fill('https://www.exemplo.com.br/loja');
    await painel.getByRole('button', { name: 'Ler o site' }).click();
    await expect(page.getByTestId('contador-do-site')).toContainText('12 de 50 páginas lidas');
    await expect(painel.getByRole('button', { name: 'Lendo o site…' })).toBeDisabled();
    expect(pedidos).toEqual([{ acao: 'ler', agente_id: AGENTE.id, endereco: 'exemplo.com.br' }]);

    linha = site({ estado: 'pronto', paginas_lidas: 50, aviso: 'O site tem mais páginas.', terminado_em: agora });
    await expect(painel.getByRole('button', { name: 'Ler de novo' })).toBeEnabled();
    await expect(page.getByTestId('contador-do-site')).toContainText('50 de 50 páginas lidas');
    await expect(painel.getByText('O site tem mais páginas.')).toBeVisible();
  });

  test('gestor: o follow up avisa que no modo sugestão não vale', async ({ context }) => {
    const page = await preparar(context, 'gestor', true);
    await page.goto('/dashboard/ai-agents');
    await page.getByRole('button', { name: /Editar o agente Ana/ }).click();
    const painel = page.getByTestId('painel-do-agente');
    await painel.getByRole('button', { name: /Follow up/ }).click();
    await painel.getByRole('switch', { name: /Inscrever o cliente/ }).click();
    await expect(painel.getByText(/O agente está em modo sugestão/)).toBeVisible();
    await expect(painel.getByText(/das 8h às 20h/)).toBeVisible();
    await expect(painel.getByText(/só sai template aprovado pela Meta/)).toBeVisible();
  });

  test('gestor: sem horário salvo na Loja, "só dentro" e "só fora" ficam travados', async ({ context }) => {
    const page = await preparar(context, 'gestor', true);
    await page.goto('/dashboard/ai-agents');
    await page.getByRole('button', { name: /Editar o agente Ana/ }).click();
    const painel = page.getByTestId('painel-do-agente');
    await painel.getByRole('button', { name: /Onde e quando/ }).click();
    await expect(painel.getByRole('radio', { name: /Só dentro do horário/ })).toBeDisabled();
    await expect(painel.getByRole('radio', { name: /Só fora do horário/ })).toBeDisabled();
    await expect(painel.getByText('Salve primeiro o horário da Loja em Configurações › Horário.')).toHaveCount(2);
  });

  test('gestor: muda onde e quando, e salva tudo', async ({ context }) => {
    const salvos: Array<Record<string, unknown>> = [];
    const page = await preparar(context, 'gestor', true, COM_HORARIO);
    await context.route(/\/rest\/v1\/agentes_ia\?/, (route) => {
      if (route.request().method() !== 'PATCH') return route.fallback();
      salvos.push(route.request().postDataJSON());
      return route.fulfill({ status: 204, headers: CORS });
    });
    await page.goto('/dashboard/ai-agents');
    await page.getByRole('button', { name: /Editar o agente Ana/ }).click();
    const painel = page.getByTestId('painel-do-agente');
    await painel.getByRole('button', { name: /Onde e quando/ }).click();
    await painel.getByRole('switch', { name: 'Modo sugestão' }).click();
    await painel.getByRole('radio', { name: /Só dentro do horário/ }).click();
    await painel.getByRole('radio', { name: /Só contatos novos/ }).click();
    const site = painel.getByRole('textbox', { name: /Site da Loja/ });
    await site.fill('meu site');
    await painel.getByRole('button', { name: /^Salvar$/ }).click();
    await expect(painel.getByText('Escreva só o endereço do site, como exemplo.com.br.')).toBeVisible();
    await site.fill('https://www.exemplo.com.br/loja');
    await painel.getByRole('button', { name: /^Salvar$/ }).click();
    await expect.poll(() => salvos.length).toBe(1);
    expect(salvos[0]).toMatchObject({ contatos: 'novos', site: 'exemplo.com.br', modo_sugestao: false, horario: { modo: 'dentro_do_horario' } });
    expect(salvos[0]).not.toHaveProperty('ligado');
  });

  test('gestor: com tudo certo, conversa com o agente e liga', async ({ context }) => {
    const page = await preparar(context, 'gestor', true);
    const chamadas: unknown[] = [];
    await context.route(/\/rpc\/agente_ia_situacao/, (route) =>
      route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: CORS }) : json(route, { ligado: false, bloqueios: [] }),
    );
    await context.route(/\/rpc\/agente_ia_ligar/, (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
      chamadas.push(route.request().postDataJSON());
      return json(route, true);
    });
    await context.route(/\/functions\/v1\/agente-ia-teste/, (route) =>
      route.request().method() === 'OPTIONS'
        ? route.fulfill({ status: 204, headers: CORS })
        : json(route, { ok: true, acao: 'passar', motivo: 'pagamento', frase: 'O cliente falou de pagamento', texto: 'Vou chamar a equipe.' }),
    );
    await page.goto('/dashboard/ai-agents');
    await page.getByRole('button', { name: /Editar o agente Ana/ }).click();
    await page.getByTestId('painel-do-agente').getByRole('button', { name: /Testar e ligar/ }).click();
    await page.getByRole('textbox', { name: 'Mensagem de teste' }).fill('Manda o pix');
    await page.getByRole('button', { name: 'Enviar mensagem de teste' }).click();
    await expect(page.getByTestId('falas-do-teste')).toContainText('Aqui ele passa a conversa para a equipe. O cliente falou de pagamento.');
    await page.getByTestId('botao-ligar').click();
    await expect(page.getByText('Agente ligado.')).toBeVisible();
    expect(chamadas).toEqual([{ p_agente: AGENTE.id, p_ligado: true }]);
  });

  test('atendente: vê os agentes, sem criar nem salvar', async ({ context }) => {
    const page = await preparar(context, 'atendente', true);
    await page.goto('/dashboard/ai-agents');
    await expect(page.getByRole('heading', { name: 'Agentes de IA', level: 1 })).toBeVisible();
    await expect(page.getByTestId('cartao-do-agente')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Criar novo agente' })).toHaveCount(0);

    await page.getByRole('button', { name: /Ver o agente Ana/ }).click();
    const painel = page.getByTestId('painel-do-agente');
    await expect(painel.getByRole('textbox', { name: 'Nome do agente' })).toBeDisabled();
    await expect(painel.getByRole('button', { name: /^Salvar$/ })).toHaveCount(0);
    await expect(painel.getByRole('button', { name: 'Apagar agente' })).toHaveCount(0);
  });
});

test.describe('celular', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('gestor: o painel de passos cabe na tela, sem rolagem lateral, em todos os passos', async ({ context }) => {
    const page = await preparar(context, 'gestor', true);
    await page.goto('/dashboard/ai-agents');
    await page.getByRole('button', { name: /Editar o agente Ana/ }).click();
    const passos = page.getByTestId('painel-do-agente').getByRole('navigation', { name: 'Passos do agente' });
    for (const nome of [/Quem é/, /O que ele sabe/, /Aprender com a equipe/, /Onde e quando/, /Follow up/, /Testar e ligar/]) {
      await passos.getByRole('button', { name: nome }).click();
      const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(sobra, String(nome)).toBeLessThanOrEqual(0);
    }
  });
});

// ---------------------------------------------------- aprender com a equipe

const ESTUDO = {
  cumprimento: 'Começa com "Oi, tudo bem?".',
  tom: 'Próximo e animado.',
  tamanho: 'Uma ou duas frases.',
  emojis: 'Um sorriso no fim.',
  perguntas: [
    { pergunta: 'Vocês abrem no sábado?', resposta: 'Abrimos sim, vem nos visitar!' },
    { pergunta: 'Tem estacionamento?', resposta: 'Tem sim, bem na frente.' },
  ],
};

test.describe('aprender com a equipe', () => {
  /** Abre o passo com a IA pronta, gravando o que sai para o servidor. */
  async function abrirPasso(context: BrowserContext, papel: MockRole, largura = 1280) {
    const visto = { estudos: [] as unknown[], aprovacoes: [] as Array<{ p_estudo: string; p_resultado: unknown }>, equipe: [] as unknown[], aprovado: null as unknown };
    const page = await preparar(context, papel, true);
    const rota = (padrao: RegExp, responder: (route: Route) => unknown) =>
      context.route(padrao, (route) => (route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: CORS }) : responder(route)));
    await rota(/\/rpc\/agente_ia_situacao/, (r) => json(r, { ligado: false, bloqueios: ['sem_numero', 'sem_conhecimento'] }));
    await rota(/\/rpc\/agente_ia_equipe/, (r) => {
      visto.equipe.push(r.request().postDataJSON());
      return r.fallback();
    });
    await rotaDosEstudos(context, () => visto.aprovado);
    await rota(/\/functions\/v1\/agente-ia-estudo/, (r) => {
      visto.estudos.push(r.request().postDataJSON());
      return json(r, { ok: true, estudo_id: 'aaaaaaaa-0000-4000-8000-000000000331', resultado: ESTUDO, de_fora: 2 });
    });
    await rota(/\/rpc\/agente_ia_aprovar_estudo/, (r) => {
      const corpo = r.request().postDataJSON();
      visto.aprovacoes.push(corpo);
      visto.aprovado = corpo.p_resultado ? { id: corpo.p_estudo, resultado: corpo.p_resultado } : null;
      return r.fulfill({ status: 204, headers: CORS });
    });
    await page.setViewportSize({ width: largura, height: 900 });
    await page.goto('/dashboard/ai-agents');
    await page.getByRole('button', { name: /o agente Ana/ }).first().click();
    const painel = page.getByTestId('painel-do-agente');
    await painel.getByRole('navigation', { name: 'Passos do agente' }).getByRole('button', { name: /Aprender com a equipe/ }).click();
    return { page, painel, visto };
  }
  const escolher = async (page: Page, campo: string, opcao: string) => {
    await page.getByRole('combobox', { name: campo }).click();
    await page.getByRole('option', { name: opcao }).click();
  };
  const semSobra = async (page: Page) =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

  for (const largura of [1280, 375]) {
    test(`gestor: estuda, revisa, aprova, corrige e apaga (${largura} px)`, async ({ context }) => {
      const { page, painel, visto } = await abrirPasso(context, 'gestor', largura);
      const botao = page.getByTestId('botao-estudar');
      await expect(botao).toBeDisabled();

      await escolher(page, 'Quem vai ensinar', 'Bruno Lima');
      await expect(page.getByTestId('material-da-pessoa')).toContainText('48 conversas e 620 mensagens escritas');
      // Sem a caixa do aviso, não estuda.
      await expect(botao).toBeDisabled();
      await painel.getByRole('checkbox', { name: 'Avisei este atendente que as conversas dele serão usadas para treinar o Agente de IA' }).click();
      await expect(botao).toBeEnabled();
      await semSobra(page);
      await botao.click();

      const revisao = page.getByTestId('revisao-do-estudo');
      await expect(revisao).toContainText('O agente ainda não aprendeu nada');
      await expect(revisao).toContainText('2 perguntas ficaram de fora');
      expect(visto.estudos).toEqual([{ agente_id: AGENTE.id, atendente_id: expect.any(String), meses: 3, avisei: true }]);
      await semSobra(page);

      // Trocar de passo e voltar não perde o rascunho.
      await revisao.getByRole('textbox', { name: 'Tom da conversa' }).fill('Próximo, sem gíria.');
      const passos = painel.getByRole('navigation', { name: 'Passos do agente' });
      await passos.getByRole('button', { name: /Quem é/ }).click();
      await passos.getByRole('button', { name: /Aprender com a equipe/ }).click();
      await expect(revisao.getByRole('textbox', { name: 'Tom da conversa' })).toHaveValue('Próximo, sem gíria.');
      expect(visto.aprovacoes).toEqual([]);

      await revisao.getByRole('button', { name: 'Remover a pergunta 2' }).click();
      await revisao.getByRole('button', { name: 'Aprovar e ensinar ao agente' }).click();
      const aprendeu = page.getByTestId('o-que-aprendeu');
      await expect(aprendeu).toContainText('Próximo, sem gíria.');
      expect(visto.aprovacoes[0]).toEqual({
        p_estudo: 'aaaaaaaa-0000-4000-8000-000000000331',
        p_resultado: { ...ESTUDO, tom: 'Próximo, sem gíria.', perguntas: [ESTUDO.perguntas[0]] },
      });
      await semSobra(page);

      await aprendeu.getByRole('button', { name: 'Corrigir' }).click();
      await revisao.getByRole('textbox', { name: 'Resposta 1' }).fill('Abrimos!');
      await revisao.getByRole('button', { name: 'Salvar a correção' }).click();
      await expect(aprendeu).toContainText('Abrimos!');

      await aprendeu.getByRole('button', { name: 'Apagar o que aprendeu' }).click();
      await page.getByRole('alertdialog').getByRole('button', { name: 'Apagar' }).click();
      await expect(botao).toBeVisible();
      expect(visto.aprovacoes[2]).toEqual({ p_estudo: 'aaaaaaaa-0000-4000-8000-000000000331', p_resultado: null });
    });
  }

  test('pouco material bloqueia; trocar de pessoa desmarca o aviso; o período vai para o servidor', async ({ context }) => {
    const { page, painel, visto } = await abrirPasso(context, 'gestor');
    const caixa = painel.getByRole('checkbox', { name: /Avisei este atendente/ });
    await expect(caixa).toBeDisabled();
    await escolher(page, 'Quem vai ensinar', 'Carla Dias');
    await caixa.click();
    await expect(page.getByTestId('pouco-material')).toContainText('10 conversas e 50 mensagens');
    await expect(page.getByTestId('material-da-pessoa')).toContainText('21/09/2026');
    await expect(page.getByTestId('botao-estudar')).toBeDisabled();

    await escolher(page, 'Quem vai ensinar', 'Bruno Lima');
    await expect(caixa).not.toBeChecked();
    await escolher(page, 'Período', 'Últimos 6 meses');
    await expect.poll(() => visto.equipe).toContainEqual({ p_agente: AGENTE.id, p_meses: 6 });
  });

  test('atendente: só lê que isso é com o Gestor', async ({ context }) => {
    const { page, painel, visto } = await abrirPasso(context, 'atendente');
    await expect(painel.getByText('Só o Gerente e o Gestor da Loja ensinam o agente')).toBeVisible();
    await expect(page.getByTestId('botao-estudar')).toHaveCount(0);
    expect(visto.equipe).toEqual([]);
  });
});

// ----------------------------------------------------------------- Conversas

const CONTATO = 'cccccccc-0000-4000-8000-000000000000';
const SUGESTAO = { id: 'aaaaaaaa-0000-4000-8000-000000000321', texto: 'Abrimos sábado, das 9h às 13h.', tipo: 'resposta' };

async function abrirConversa(context: BrowserContext, liberada: boolean, viewport = { width: 1280, height: 900 }) {
  await installSupabaseMock(context, 'atendente', { agentesIa: liberada });
  const visto = { gravadas: [] as Array<Record<string, unknown>>, decisoes: [] as unknown[], pausas: [] as unknown[], consultas: 0, pendente: true };
  const rota = (padrao: RegExp, responder: (route: Route) => unknown) =>
    context.route(padrao, (route) => (route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: CORS }) : responder(route)));

  await rota(/\/rest\/v1\/agentes_ia(\?|$)/, (r) => {
    visto.consultas += 1;
    return json(r, [{ ...AGENTE, ligado: true }]);
  });
  await rota(/\/rest\/v1\/agentes_ia_conversas/, (r) => {
    visto.consultas += 1;
    return json(r, { estado: 'com_pessoa', motivo: 'reclamacao', resumo: 'O cliente recebeu a peça errada e quer trocar.', pausado: false });
  });
  await rota(/\/rest\/v1\/agentes_ia_sugestoes/, (r) => {
    if (r.request().method() === 'PATCH') {
      visto.decisoes.push(r.request().postDataJSON());
      visto.pendente = false;
      return json(r, [{ id: SUGESTAO.id }]);
    }
    visto.consultas += 1;
    return visto.pendente ? json(r, SUGESTAO) : route406(r);
  });
  await rota(/\/rpc\/agente_ia_pausar/, (r) => {
    visto.pausas.push(r.request().postDataJSON());
    return json(r, true);
  });
  await rota(/\/functions\/v1\/whatsapp-send-message/, (r) => json(r, { ok: true, messageId: 'wamid.E2E' }));
  await context.route(/\/rest\/v1\/messages(\?|$)/, (r) => {
    if (r.request().method() !== 'POST') return r.fallback();
    const corpo = r.request().postDataJSON() as Record<string, unknown>;
    visto.gravadas.push(corpo);
    return json(r, { id: 'eeeeeeee-0000-4000-8000-0000000000f2', created_at: agora, ...corpo });
  });
  const page = await context.newPage();
  await page.setViewportSize(viewport);
  await page.goto(`/dashboard/conversations?contact=${CONTATO}`);
  await expect(page.locator('[data-rodape-fixo]').first()).toBeVisible();
  return { page, visto };
}

/** PostgREST: maybeSingle sem linha nenhuma. */
const route406 = (route: Route) =>
  route.fulfill({
    status: 406,
    headers: { ...CORS, 'content-type': 'application/json' },
    body: JSON.stringify({ code: 'PGRST116', details: 'The result contains 0 rows', hint: null, message: 'no rows' }),
  });

test.describe('na conversa', () => {
  test('Loja sem liberação: nada do agente, e nenhuma consulta sai', async ({ context }) => {
    const { page, visto } = await abrirConversa(context, false);
    await expect(page.getByTestId('faixa-do-agente')).toHaveCount(0);
    expect(visto.consultas).toBe(0);
  });

  test('a sugestão sai com um clique, com a marca do agente, e some', async ({ context }) => {
    const { page, visto } = await abrirConversa(context, true);
    const faixa = page.getByTestId('faixa-do-agente');
    await expect(faixa.getByTestId('passagem-do-agente')).toContainText('O cliente reclamou');
    await expect(faixa.getByTestId('sugestao-do-agente')).toContainText(SUGESTAO.texto);
    await faixa.getByRole('button', { name: 'Enviar' }).click();
    await expect.poll(() => visto.gravadas.length).toBe(1);
    expect(visto.decisoes).toEqual([{ estado: 'enviada' }]);
    expect(visto.gravadas[0]).toMatchObject({ content: SUGESTAO.texto, is_from_bot: false, metadata: { agente_ia_sugestao: SUGESTAO.id } });
    await expect(faixa.getByTestId('sugestao-do-agente')).toHaveCount(0);
  });

  test('editar põe o texto no campo; apagar tudo devolve a sugestão', async ({ context }) => {
    const { page, visto } = await abrirConversa(context, true);
    const faixa = page.getByTestId('faixa-do-agente');
    await faixa.getByRole('button', { name: 'Editar' }).click();
    const campo = page.locator('[data-rodape-fixo] textarea').first();
    await expect(campo).toHaveValue(SUGESTAO.texto);
    await expect(faixa.getByTestId('sugestao-do-agente')).toHaveCount(0);
    await campo.fill('');
    await expect(faixa.getByTestId('sugestao-do-agente')).toBeVisible();
    await faixa.getByRole('button', { name: 'Editar' }).click();
    await campo.fill('Sábado abrimos das 9h às 13h!');
    await campo.press('Enter');
    await expect.poll(() => visto.gravadas.length).toBe(1);
    expect(visto.gravadas[0]).toMatchObject({ content: 'Sábado abrimos das 9h às 13h!', metadata: { agente_ia_sugestao: SUGESTAO.id } });
  });

  test('celular: a faixa cabe, sem rolagem lateral, e o agente volta com "Retomar agente"', async ({ context }) => {
    const { page, visto } = await abrirConversa(context, true, { width: 375, height: 812 });
    const faixa = page.getByTestId('faixa-do-agente');
    await expect(faixa).toBeVisible();
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(sobra).toBeLessThanOrEqual(0);
    await faixa.getByRole('button', { name: 'Retomar agente' }).click();
    await expect.poll(() => visto.pausas.length).toBe(1);
    expect(visto.pausas[0]).toMatchObject({ p_pausar: false });
  });
});

// ------------------------------------------------------------ administração

test.describe('Admin › Ajustes de IA', () => {
  for (const largura of [1440, 375]) {
    test(`superadmin: sem chave a IA não liga; complemento, repasse e limite (${largura} px)`, async ({ context }) => {
      await installSupabaseMock(context, 'superadmin');
      const salvos: Array<[string, unknown]> = [];
      await context.route(/\/rpc\/agentes_ia_admin_salvar_(\w+)/, (route) => {
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
        salvos.push([/agentes_ia_admin_salvar_(\w+)/.exec(route.request().url())?.[1] ?? '', route.request().postDataJSON()]);
        return route.fulfill({ status: 204, headers: CORS });
      });
      const precos: unknown[] = [];
      await context.route(/\/functions\/v1\/agentes-ia-admin/, (route) => {
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
        const pedido = route.request().postDataJSON() as { acao?: string };
        if (pedido.acao === 'salvar_preco') precos.push(pedido);
        return route.fulfill({ status: 200, headers: CORS, json: { ok: true, chave: false } });
      });
      const page = await context.newPage();
      await page.setViewportSize({ width: largura, height: 900 });
      await page.goto('/dashboard/admin/ai-agents');

      await expect(page.getByTestId('ia-nao-configurada')).toContainText('IA não configurada');
      await expect(page.getByTestId('ligar-a-ia')).toBeDisabled();

      await page.getByRole('combobox', { name: 'Modelo das conversas' }).click();
      await page.getByRole('option', { name: /Claude Sonnet/ }).click();
      await page.getByRole('button', { name: 'Salvar ajustes' }).click();
      await expect.poll(() => salvos.length).toBe(1);

      // O preço cria o produto no Stripe: só depois do "sim".
      await page.getByRole('textbox', { name: 'Preço do complemento por mês (R$)' }).fill('97,00');
      await page.getByRole('button', { name: 'Salvar preço' }).click();
      await expect(page.getByRole('alertdialog')).toContainText('97,00 por mês');
      expect(precos).toEqual([]);
      await page.getByRole('alertdialog').getByRole('button', { name: 'Salvar preço' }).click();
      await expect.poll(() => precos).toEqual([{ acao: 'salvar_preco', preco_centavos: 9700 }]);
      await expect(page.getByRole('alertdialog')).toBeHidden();

      const conta = page.getByTestId('conta-da-ia').first();
      await conta.getByRole('combobox', { name: 'Gasto com a IA da Conta Conta Exemplo' }).click();
      await page.getByRole('option', { name: 'Absorver o gasto' }).click();
      await expect.poll(() => salvos.length).toBe(2);

      await conta.getByRole('textbox', { name: 'Limite de gasto por mês da Loja Centro' }).fill('50');
      await conta.getByRole('button', { name: 'Salvar o limite da Loja Centro' }).click();
      await expect.poll(() => salvos.length).toBe(3);

      expect(salvos[0]).toEqual([
        'plataforma',
        { p_dados: { modelo_conversa: 'anthropic/claude-sonnet-5.5', modelo_apoio: 'google/gemini-3.5-flash-lite', cotacao_dolar: 6 } },
      ]);
      expect(salvos[1]).toEqual(['conta', expect.objectContaining({ p_complemento: true, p_gasto: 'absorver' })]);
      expect(salvos[2]).toEqual(['loja', expect.objectContaining({ p_liberada: true, p_teto_centavos: 5000 })]);

      // Conta que paga assinatura, sem preço salvo: o complemento não liga.
      await expect(page.getByRole('switch', { name: 'Complemento Agentes de IA da Conta Outra Conta' })).toBeDisabled();

      const gasto = page.getByTestId('quadro-do-gasto');
      await expect(gasto).toContainText('Para repassar aos clientes');
      await expect(gasto).toContainText('Loja Praia');
      const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(sobra).toBeLessThanOrEqual(0);
    });
  }

  for (const papel of ['gerente', 'gestor', 'atendente'] as MockRole[]) {
    test(`${papel} não abre os ajustes`, async ({ context }) => {
      await installSupabaseMock(context, papel);
      const page = await context.newPage();
      await page.goto('/dashboard/admin/ai-agents');
      await expect(page.getByTestId('sem-acesso')).toBeVisible();
    });
  }
});
