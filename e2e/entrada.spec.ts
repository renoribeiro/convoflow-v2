/**
 * As entradas do site, com o "não sou um robô" (Turnstile) funcionando,
 * falhando e bloqueado (checkup 2026-12, item 3: S02, S04, S09 e item 7).
 *
 *   npx playwright test -c playwright.entrada.config.ts
 *
 * Roda nos três motores, no computador e no celular (a configuração tem os
 * projetos). Backend falso: nada chega ao Supabase nem à Cloudflare, exceto no
 * caso "script de verdade", que baixa o script real com a chave de teste
 * pública da Cloudflare (sempre passa).
 *
 * O que se confere:
 *   - entrar com senha manda a resposta do Turnstile ao Supabase
 *     (gotrue_meta_security.captcha_token), e cada tentativa usa uma nova;
 *   - "Esqueci minha senha" e "Não recebi, enviar de novo" mandam a resposta no /recover;
 *   - o cadastro manda a resposta à função public-signup;
 *   - verificação que falha ou não carrega: frase clara, e o envio segue (quem
 *     decide é o servidor); recusa do servidor: frase clara, nada de "sucesso";
 *   - link de convite e de nova senha (sem Turnstile: o Supabase não pede);
 *   - troca de senha em Configurações › Segurança;
 *   - o código do celular na entrada de quem cadastrou;
 *   - a sessão que termina sozinha avisa o porquê e mostra o que estava escrito;
 *   - "Sair" não deixa a tela pedir nada ao servidor sem login (item 7).
 */
import { test, expect as expectBase, type BrowserContext, type Page, type Route } from '@playwright/test';
import { installSupabaseMock, sessionFor } from './support/supabaseMock';

// Com três navegadores juntos a primeira carga de uma tela passa de 20 s às vezes.
const expect = expectBase.configure({ timeout: 40_000 });
test.describe.configure({ timeout: 90_000 });

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': '*',
  'access-control-expose-headers': '*',
};
const responder = (route: Route, status: number, body: unknown) =>
  route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(body) });
const preflight = (route: Route) => route.fulfill({ status: 204, headers: CORS });

const NAO_CARREGOU = /não carregou/;
const RECUSADA = /A verificação "não sou um robô" não passou/;

// ------------------------------------------------------------- Turnstile --
type Modo = 'funciona' | 'falha' | 'bloqueado' | 'real';

/**
 * O script da Cloudflare, falso. "funciona" entrega uma resposta nova a cada
 * render/reset (tk-<ação>-<n>); "falha" chama o error-callback, como quando a
 * Cloudflare recusa o desafio; "bloqueado" nem baixa (bloqueador de anúncios).
 */
async function turnstile(context: BrowserContext, modo: Modo) {
  if (modo === 'real') return;
  await context.route(/challenges\.cloudflare\.com/, (route) => {
    if (modo === 'bloqueado') return route.abort('blockedbyclient');
    return route.fulfill({
      status: 200,
      headers: { 'content-type': 'application/javascript', 'access-control-allow-origin': '*' },
      body: `(() => {
        const modo = ${JSON.stringify(modo)};
        let n = 0; const ws = {};
        const emitir = (id) => setTimeout(() => {
          const w = ws[id]; if (!w) return;
          if (modo === 'falha') { w.o['error-callback'] && w.o['error-callback'](); return; }
          w.o.callback && w.o.callback('tk-' + (w.o.action || 'sem-acao') + '-' + (++n));
          w.el.setAttribute('data-turnstile-resposta', String(n));
        }, 40);
        window.turnstile = {
          render(el, o) { const id = 'w' + (++n); ws[id] = { el, o }; el.setAttribute('data-turnstile-falso', modo); emitir(id); return id; },
          reset(id) { emitir(id); },
          remove(id) { delete ws[id]; },
        };
      })();`,
    });
  });
}

/** O captcha_token que o supabase-js pôs no corpo (ou undefined). */
function captchaDe(corpo: unknown): string | undefined {
  return (corpo as { gotrue_meta_security?: { captcha_token?: string } } | null)?.gotrue_meta_security?.captcha_token;
}

// ---------------------------------------------------------- Supabase falso --
interface Pedidos {
  senha: Array<{ corpo: unknown }>;
  recover: Array<{ corpo: unknown }>;
  cadastro: Array<{ corpo: unknown }>;
  logout: number;
  troca: number;
  rpcDepoisDeSair: string[];
  verifyMfa: number;
}

interface Opcoes {
  /** Há sessão guardada no navegador ao abrir. */
  sessao?: boolean;
  /** O Supabase recusa por falta da resposta do Turnstile (proteção ligada). */
  recusaCaptcha?: boolean;
  /** A pessoa tem um celular cadastrado (código na entrada). */
  comCelular?: boolean;
}

const FATOR = {
  id: 'aaaaaaaa-0000-4000-8000-0000000000f1',
  friendly_name: 'Celular de teste',
  factor_type: 'totp',
  status: 'verified',
  created_at: '2026-12-01T12:00:00Z',
  updated_at: '2026-12-01T12:00:00Z',
};

/** Sessão falsa com o nível do token escolhido (aal1 ou aal2). */
function sessaoCom(aal: 'aal1' | 'aal2', comCelular: boolean) {
  const base = sessionFor('gerente');
  const [cab, carga] = base.access_token.split('.');
  const dados = JSON.parse(Buffer.from(carga, 'base64url').toString());
  const nova = Buffer.from(JSON.stringify({ ...dados, aal, amr: [{ method: aal === 'aal2' ? 'totp' : 'password', timestamp: 1 }] })).toString('base64url');
  return {
    ...base,
    access_token: `${cab}.${nova}.assinatura-falsa`,
    user: { ...base.user, factors: comCelular ? [FATOR] : [] },
  };
}

async function abrir(context: BrowserContext, opcoes: Opcoes = {}): Promise<{ page: Page; pedidos: Pedidos }> {
  await installSupabaseMock(context, 'gerente', { sessao: opcoes.sessao ?? false });
  const pedidos: Pedidos = { senha: [], recover: [], cadastro: [], logout: 0, troca: 0, rpcDepoisDeSair: [], verifyMfa: 0 };
  const recusa = { code: 400, error_code: 'captcha_failed', msg: 'captcha protection: request disallowed (no captcha response)' };

  // Registradas depois do mock geral: o Playwright tenta as rotas da última para a primeira.
  await context.route(/\/auth\/v1\/(token|recover|logout|user|factors)/, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    if (req.method() === 'OPTIONS') return preflight(route);

    if (url.pathname.endsWith('/token') && url.searchParams.get('grant_type') === 'password') {
      const corpo = req.postDataJSON();
      pedidos.senha.push({ corpo });
      if (opcoes.recusaCaptcha && !captchaDe(corpo)) return responder(route, 400, recusa);
      if ((corpo as { password?: string }).password !== 'senhaatual12') {
        return responder(route, 400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' });
      }
      return responder(route, 200, sessaoCom('aal1', !!opcoes.comCelular));
    }
    if (url.pathname.endsWith('/recover')) {
      const corpo = req.postDataJSON();
      pedidos.recover.push({ corpo });
      if (opcoes.recusaCaptcha && !captchaDe(corpo)) return responder(route, 400, recusa);
      return responder(route, 200, {});
    }
    if (url.pathname.endsWith('/logout')) {
      pedidos.logout += 1;
      return route.fulfill({ status: 204, headers: CORS });
    }
    if (url.pathname.endsWith('/user') && req.method() === 'PUT') {
      pedidos.troca += 1;
      return responder(route, 200, sessionFor('gerente').user);
    }
    if (url.pathname.endsWith('/user')) {
      return responder(route, 200, { ...sessionFor('gerente').user, factors: opcoes.comCelular ? [FATOR] : [] });
    }
    if (url.pathname.endsWith('/challenge')) {
      return responder(route, 200, { id: 'aaaaaaaa-0000-4000-8000-0000000000c1', type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 });
    }
    if (url.pathname.endsWith('/verify')) {
      pedidos.verifyMfa += 1;
      const codigo = (req.postDataJSON() as { code?: string }).code;
      if (codigo !== '123456') return responder(route, 422, { code: 422, error_code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' });
      return responder(route, 200, sessaoCom('aal2', true));
    }
    return route.fallback();
  });

  await context.route(/\/functions\/v1\/public-signup/, (route) => {
    if (route.request().method() === 'OPTIONS') return preflight(route);
    pedidos.cadastro.push({ corpo: route.request().postDataJSON() });
    return responder(route, 200, { ok: true });
  });

  const page = await context.newPage();
  return { page, pedidos };
}

// ------------------------------------------------------------- entrar --
async function preencherEntrada(page: Page, senha = 'senhaatual12') {
  await page.getByLabel('Email').fill('pessoa@exemplo.com.br');
  await page.getByLabel('Senha', { exact: true }).fill(senha);
}

test.describe('Entrar com senha', () => {
  test('com a verificação funcionando: manda a resposta e entra', async ({ context }) => {
    await turnstile(context, 'funciona');
    const { page, pedidos } = await abrir(context);
    await page.goto('/auth');
    await expect(page.locator('[data-turnstile-falso="funciona"]')).toHaveCount(1);
    await preencherEntrada(page, 'senhaerrada1');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect.poll(() => pedidos.senha.length).toBe(1);

    // Senha errada gasta a resposta: a segunda tentativa usa outra.
    await page.getByLabel('Senha', { exact: true }).fill('senhaatual12');
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    expect(pedidos.senha).toHaveLength(2);
    const [primeira, segunda] = pedidos.senha.map((p) => captchaDe(p.corpo));
    expect(primeira).toMatch(/^tk-entrar-/);
    expect(segunda).toMatch(/^tk-entrar-/);
    expect(segunda).not.toBe(primeira);
  });

  test('clicar antes da resposta chegar: pede para esperar e não envia', async ({ context }) => {
    // Script que nunca responde: a pessoa clica antes.
    await context.route(/challenges\.cloudflare\.com/, (route) =>
      route.fulfill({ status: 200, headers: { 'content-type': 'application/javascript' }, body: 'window.turnstile={render(){return "w1"},reset(){},remove(){}};' }),
    );
    const { page, pedidos } = await abrir(context);
    await page.goto('/auth');
    await preencherEntrada(page);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByText('Espere a verificação "não sou um robô" terminar e tente de novo.')).toBeVisible();
    expect(pedidos.senha).toHaveLength(0);
  });

  for (const modo of ['falha', 'bloqueado'] as const) {
    test(`verificação ${modo === 'falha' ? 'que falha' : 'bloqueada'}: frase clara; com a proteção ligada, o servidor recusa e a tela explica`, async ({ context }) => {
      await turnstile(context, modo);
      const { page, pedidos } = await abrir(context, { recusaCaptcha: true });
      await page.goto('/auth');
      await expect(page.getByText(NAO_CARREGOU)).toBeVisible();
      await preencherEntrada(page);
      await page.getByRole('button', { name: 'Entrar' }).click();
      await expect.poll(() => pedidos.senha.length).toBe(1);
      expect(captchaDe(pedidos.senha[0].corpo)).toBeUndefined();
      await expect(page.getByText(RECUSADA).first()).toBeVisible();
      await expect(page).toHaveURL(/\/auth/);
    });
  }

  test('verificação bloqueada com a proteção ainda desligada: a pessoa entra (é o site novo antes da chave do Supabase)', async ({ context }) => {
    await turnstile(context, 'bloqueado');
    const { page, pedidos } = await abrir(context);
    await page.goto('/auth');
    await preencherEntrada(page);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    expect(pedidos.senha).toHaveLength(1);
  });

  test('script de verdade da Cloudflare (chave de teste que sempre passa)', async ({ context }, info) => {
    test.skip(!!process.env.SEM_REDE, 'sem internet');
    test.skip(!info.project.name.startsWith('chromium'), 'basta um motor: o resto usa o script falso');
    await turnstile(context, 'real');
    const { page, pedidos } = await abrir(context);
    await page.goto('/auth');
    await preencherEntrada(page);
    // A chave de teste responde sozinha; o script real põe a resposta num campo escondido.
    await expect(page.locator('[data-testid="verificacao-humana"] input[name="cf-turnstile-response"]')).not.toHaveValue('', { timeout: 45_000 });
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    expect(captchaDe(pedidos.senha[0]?.corpo)).toBeTruthy();
  });
});

// ------------------------------------------------- código do celular --
test.describe('Código do celular na entrada', () => {
  test('quem cadastrou o celular digita o código; errado explica, certo entra', async ({ context }) => {
    await turnstile(context, 'funciona');
    const { page, pedidos } = await abrir(context, { comCelular: true });
    await page.goto('/auth');
    await expect(page.locator('[data-turnstile-falso="funciona"]')).toHaveCount(1);
    await preencherEntrada(page);
    await page.getByRole('button', { name: 'Entrar' }).click();

    const campo = page.getByLabel('Código do aplicativo');
    await expect(campo).toBeVisible();
    // Ainda não entrou: o resto do site não vê a sessão.
    await expect(page).toHaveURL(/\/auth/);

    await campo.fill('000000');
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await expect.poll(() => pedidos.verifyMfa).toBe(1);
    await expect(page.getByRole('alert').filter({ hasText: /código/i }).first()).toBeVisible();

    await campo.fill('123 456');
    await page.getByRole('button', { name: 'Confirmar' }).click();
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test('"Entrar com outra conta" sai e volta para a entrada', async ({ context }) => {
    await turnstile(context, 'funciona');
    const { page, pedidos } = await abrir(context, { comCelular: true });
    await page.goto('/auth');
    await expect(page.locator('[data-turnstile-falso="funciona"]')).toHaveCount(1);
    await preencherEntrada(page);
    await page.getByRole('button', { name: 'Entrar' }).click();
    await expect(page.getByLabel('Código do aplicativo')).toBeVisible();
    await page.getByRole('button', { name: 'Entrar com outra conta' }).click();
    await expect(page.getByLabel('Senha', { exact: true })).toBeVisible();
    await expect.poll(() => pedidos.logout).toBeGreaterThan(0);
  });
});

// ------------------------------------------------- esqueci a senha --
test.describe('Esqueci minha senha', () => {
  test('com a verificação funcionando: o pedido e o reenvio levam cada um uma resposta nova', async ({ context }) => {
    await turnstile(context, 'funciona');
    const { page, pedidos } = await abrir(context);
    // O reenvio só vale 1 minuto depois do primeiro: o relógio da página anda rápido.
    await page.clock.install();
    await page.goto('/definir-senha');
    await expect(page.locator('[data-turnstile-falso="funciona"]')).toHaveCount(1);
    await page.getByLabel('Seu email').fill('pessoa@exemplo.com.br');
    await page.getByRole('button', { name: 'Enviar código' }).click();
    await expect(page.getByLabel('Código recebido por email')).toBeVisible();
    expect(pedidos.recover).toHaveLength(1);
    expect(captchaDe(pedidos.recover[0].corpo)).toMatch(/^tk-esqueci-senha-/);

    await page.clock.fastForward('01:05');
    await page.getByRole('button', { name: 'Não recebi, enviar de novo' }).click();
    await expect.poll(() => pedidos.recover.length).toBe(2);
    const segunda = captchaDe(pedidos.recover[1].corpo);
    expect(segunda).toMatch(/^tk-esqueci-senha-/);
    expect(segunda).not.toBe(captchaDe(pedidos.recover[0].corpo));
    await expect(page.getByText('Enviamos de novo. Use o código mais recente.')).toBeVisible();
  });

  for (const modo of ['falha', 'bloqueado'] as const) {
    test(`verificação ${modo === 'falha' ? 'que falha' : 'bloqueada'} e proteção ligada: fica no passo, explica, não diz que enviou`, async ({ context }) => {
      await turnstile(context, modo);
      const { page, pedidos } = await abrir(context, { recusaCaptcha: true });
      await page.goto('/definir-senha');
      await expect(page.getByText(NAO_CARREGOU)).toBeVisible();
      await page.getByLabel('Seu email').fill('pessoa@exemplo.com.br');
      await page.getByRole('button', { name: 'Enviar código' }).click();
      await expect.poll(() => pedidos.recover.length).toBe(1);
      await expect(page.getByText(RECUSADA).first()).toBeVisible();
      await expect(page.getByLabel('Código recebido por email')).toHaveCount(0);
      await expect(page.getByLabel('Seu email')).toBeVisible();
    });
  }
});

// ------------------------------------------- convite e nova senha --
test.describe('Links do email (convite e nova senha)', () => {
  for (const tipo of ['invite', 'recovery'] as const) {
    test(`link de ${tipo === 'invite' ? 'convite' : 'nova senha'}: abre, "Continuar" usa o link, define a senha`, async ({ context }) => {
      await turnstile(context, 'funciona');
      const { page, pedidos } = await abrir(context);
      await context.route(/\/auth\/v1\/verify/, (route) =>
        route.request().method() === 'OPTIONS' ? preflight(route) : responder(route, 200, sessionFor('gerente')),
      );
      await page.goto(`/definir-senha?token_hash=hash-falso-${tipo}&type=${tipo}`);
      await expect(page.getByText(tipo === 'invite' ? 'Aceite seu convite' : 'Crie sua nova senha')).toBeVisible();
      await page.getByRole('button', { name: 'Continuar' }).click();
      await page.getByLabel('Nova senha').fill('senhanova123');
      await page.getByLabel('Repita a senha').fill('senhanova123');
      await page.getByRole('button', { name: 'Salvar e entrar' }).click();
      await expect.poll(() => pedidos.troca).toBe(1);
      await expect(page).toHaveURL(/\/dashboard/);
    });
  }
});

// ------------------------------------------------------- cadastro --
test.describe('Cadastro (teste grátis)', () => {
  async function preencherCadastro(page: Page) {
    await page.getByLabel('Nome', { exact: true }).fill('Pessoa');
    await page.getByLabel('Sobrenome').fill('Inventada');
    await page.getByLabel('Email').fill('pessoa@exemplo.com.br');
    await page.getByLabel('Nome da empresa').fill('Loja Exemplo');
    await page.getByLabel('Telefone com DDD').fill('(11) 99999-9999');
    await page.locator('#acceptedTerms').click();
  }

  test('com a verificação funcionando: manda a resposta à função de cadastro', async ({ context }) => {
    await turnstile(context, 'funciona');
    const { page, pedidos } = await abrir(context);
    await page.goto('/cadastro');
    test.skip(!/\/cadastro$/.test(page.url()), 'cadastro pelo site desligado');
    await preencherCadastro(page);
    await page.getByRole('button', { name: 'Criar minha conta' }).click();
    await expect(page.getByTestId('cadastro-enviado')).toBeVisible();
    expect((pedidos.cadastro[0]?.corpo as { turnstileToken?: string }).turnstileToken).toMatch(/^tk-cadastro-/);
  });

  for (const modo of ['falha', 'bloqueado'] as const) {
    test(`verificação ${modo === 'falha' ? 'que falha' : 'bloqueada'}: frase clara e nada sai`, async ({ context }) => {
      await turnstile(context, modo);
      const { page, pedidos } = await abrir(context);
      await page.goto('/cadastro');
      test.skip(!/\/cadastro$/.test(page.url()), 'cadastro pelo site desligado');
      await expect(page.getByText(NAO_CARREGOU)).toBeVisible();
      await preencherCadastro(page);
      await expect(page.getByRole('button', { name: 'Criar minha conta' })).toBeDisabled();
      expect(pedidos.cadastro).toHaveLength(0);
    });
  }
});

// ------------------------------------- troca de senha em Segurança --
test.describe('Configurações › Segurança: trocar a senha', () => {
  async function trocar(page: Page, esperarAviso = false) {
    await page.goto('/dashboard/settings?tab=security');
    await expect(page.getByLabel('Senha atual')).toBeVisible();
    // O aviso de falha chega depois da tela e empurra o botão: espere por ele, como a pessoa.
    if (esperarAviso) await expect(page.getByText(NAO_CARREGOU)).toBeVisible();
    // Funcionando: espere a resposta chegar, como a pessoa (o botão não espera por ela).
    else await expect(page.locator('[data-turnstile-resposta]')).toHaveCount(1);
    await page.getByLabel('Senha atual').fill('senhaatual12');
    await page.getByLabel('Nova senha', { exact: true }).fill('novasenha123');
    await page.getByLabel('Repita a nova senha').fill('novasenha123');
    await page.getByRole('button', { name: 'Salvar nova senha' }).click();
  }

  test('com a verificação funcionando: confere a senha com a resposta e troca', async ({ context }) => {
    await turnstile(context, 'funciona');
    const { page, pedidos } = await abrir(context, { sessao: true });
    await trocar(page);
    await expect.poll(() => pedidos.troca).toBe(1);
    expect(captchaDe(pedidos.senha[0]?.corpo)).toMatch(/^tk-trocar-senha-/);
  });

  for (const modo of ['falha', 'bloqueado'] as const) {
    test(`verificação ${modo === 'falha' ? 'que falha' : 'bloqueada'} e proteção ligada: explica e não troca`, async ({ context }) => {
      await turnstile(context, modo);
      const { page, pedidos } = await abrir(context, { sessao: true, recusaCaptcha: true });
      await trocar(page, true);
      await expect.poll(() => pedidos.senha.length).toBe(1);
      await expect(page.getByText(RECUSADA).first()).toBeVisible();
      expect(pedidos.troca).toBe(0);
    });
  }
});

// ------------------------------------------------------------ Sair --
test.describe('Sair', () => {
  test('depois de "Sair" a tela não pede nada ao servidor (item 7)', async ({ context }) => {
    await turnstile(context, 'funciona');
    const { page, pedidos } = await abrir(context, { sessao: true });
    // Conta a partir do pedido de saída. maintenance_state fica de fora: o aviso
    // de manutenção da tela de entrar é público de propósito (anon pode ler).
    let saiu = false;
    page.on('request', (r) => {
      if (r.url().includes('/auth/v1/logout')) saiu = true;
      const nome = new URL(r.url()).pathname.split('/').pop() ?? '';
      if (saiu && /\/rest\/v1\/rpc\//.test(r.url()) && r.method() !== 'OPTIONS' && nome !== 'maintenance_state') {
        pedidos.rpcDepoisDeSair.push(nome);
      }
    });
    await page.goto('/dashboard');
    await expect(page.getByRole('button', { name: 'Menu do usuário' })).toBeVisible();
    await page.waitForTimeout(2000);
    await page.getByRole('button', { name: 'Menu do usuário' }).click();
    await page.getByRole('menuitem', { name: 'Sair' }).click();
    await expect(page).toHaveURL(/\/(auth|login)/);
    await expect(page.getByLabel('Email')).toBeVisible();
    await page.waitForTimeout(2500);
    expect(pedidos.logout).toBeGreaterThan(0);
    expect(pedidos.rpcDepoisDeSair).toEqual([]);
    // Saída pedida: sem o aviso de sessão terminada.
    await expect(page.getByTestId('sessao-terminou')).toHaveCount(0);
  });
});

// ---------------------------------------------- sessão que terminou --
test.describe('Sessão que terminou sem a pessoa pedir', () => {
  test('saiu em outra aba: esta aba vai para a entrada, diz o porquê e mostra o que estava escrito', async ({ context }) => {
    await turnstile(context, 'funciona');
    const { page } = await abrir(context, { sessao: true });
    await page.goto('/dashboard/settings?tab=security');
    await expect(page.getByLabel('Senha atual')).toBeVisible();
    // Um texto digitado (o nome do celular, no cadastro do código) e uma senha.
    await page.getByLabel('Senha atual').fill('nao-pode-aparecer');
    await page.evaluate(() => {
      const t = document.createElement('textarea');
      t.setAttribute('aria-label', 'Mensagem em andamento');
      t.value = 'Texto que a pessoa estava escrevendo';
      document.body.appendChild(t);
    });

    // Outra aba do mesmo navegador sai.
    const outra = await context.newPage();
    await outra.goto('/dashboard');
    await outra.getByRole('button', { name: 'Menu do usuário' }).click();
    await outra.getByRole('menuitem', { name: 'Sair' }).click();
    await expect(outra).toHaveURL(/\/(auth|login)/);

    await expect(page).toHaveURL(/\/(auth|login)/);
    const aviso = page.getByTestId('sessao-terminou');
    await expect(aviso).toBeVisible();
    await expect(aviso).toContainText('Sua sessão terminou');
    await expect(aviso).toContainText('7 dias sem usar');
    await expect(aviso).toContainText('Texto que a pessoa estava escrevendo');
    await expect(aviso).not.toContainText('nao-pode-aparecer');
    await aviso.getByRole('button', { name: 'Fechar aviso' }).click();
    await expect(aviso).toHaveCount(0);
    // Quem saiu de propósito não vê o aviso.
    await expect(outra.getByTestId('sessao-terminou')).toHaveCount(0);
  });

  test('abrir o site com uma sessão vencida: a entrada diz o porquê', async ({ context }) => {
    await turnstile(context, 'funciona');
    // Sessão guardada, já vencida, e o Supabase não aceita renovar.
    const velha = { ...sessionFor('gerente'), expires_at: Math.floor(Date.now() / 1000) - 3600 };
    const { page } = await abrir(context, { sessao: false });
    // Depois do mock: os scripts de início rodam na ordem, e o do mock limpa a sessão.
    await context.addInitScript((s) => {
      if (!sessionStorage.getItem('e2e-vencida')) {
        sessionStorage.setItem('e2e-vencida', '1');
        localStorage.setItem('convoflow-auth', JSON.stringify(s));
      }
    }, velha);
    await context.route(/\/auth\/v1\/token\?grant_type=refresh_token/, (route) =>
      route.request().method() === 'OPTIONS'
        ? preflight(route)
        : responder(route, 400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token: Refresh Token Not Found' }),
    );
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/(auth|login)/);
    await expect(page.getByTestId('sessao-terminou')).toBeVisible();
  });
});
