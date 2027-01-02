import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  emailsDoPedido,
  type EmailMontado,
  type PedidoDoGancho,
} from '../../../supabase/functions/_shared/emails-de-acesso.ts';
import {
  assinarPedido,
  assinaturaValida,
  tratarPedidoDoGancho,
  type DependenciasDoGancho,
} from '../../../supabase/functions/_shared/gancho-de-email.ts';
import {
  marcaNaMensagem,
  type LinhaDaMarcaNaMensagem,
} from '../../../supabase/functions/_shared/marca-nas-mensagens.ts';
import {
  nomeDoArquivoDeEnsaio,
  transporteDeEmail,
  type EmailParaEnviar,
} from '../../../supabase/functions/_shared/envio-de-email.ts';

// Revenda F3: emails de login com a marca da Conta da pessoa. Tudo inventado.
const CTX = { supabaseUrl: 'https://projeto-teste.supabase.example', siteConvoFlow: 'https://site-teste.example' };
const PESSOA = 'bbbbbbbb-0000-4000-8000-000000000001';
const LOJA_ALFA = 'aaaaaaaa-0000-4000-8000-000000000011';

const ALFA: LinhaDaMarcaNaMensagem = {
  nome: 'Alfa Atende',
  logo_path: 'acacacac-0000-4000-8000-000000000001/logo.png',
  cor_primaria: '#1e6fd9',
  cor_secundaria: '#f59e0b',
  email_suporte: 'suporte@alfa.example',
  dominio: 'app.alfa.example',
};
const BETA: LinhaDaMarcaNaMensagem = {
  nome: 'Beta Conecta',
  logo_path: null,
  cor_primaria: '#0d8f8f',
  cor_secundaria: '#f97316',
  email_suporte: 'suporte@beta.example',
  dominio: 'app.beta.example',
};

function pedido(tipo: string, extra: Partial<PedidoDoGancho['email_data']> = {}, user: Partial<PedidoDoGancho['user']> = {}): PedidoDoGancho {
  return {
    user: { id: PESSOA, email: 'pessoa@exemplo.com.br', user_metadata: {}, ...user },
    email_data: { token: '123456', token_hash: 'hash-do-acesso', email_action_type: tipo, ...extra },
  };
}

/** O único email do pedido (falha alto se não saiu nenhum). */
function um(es: EmailMontado[]): EmailMontado {
  const e = es[0];
  if (!e) throw new Error('nenhum email montado');
  return e;
}

/** Todos os href do HTML (sem os mailto). */
function links(html: string): string[] {
  // O botão aparece duas vezes (a versão do Outlook e a normal): sem repetidos.
  return [...new Set([...html.matchAll(/href="([^"]+)"/g)].map((m) => (m[1] ?? '').replace(/&amp;/g, '&')))]
    .filter((h) => !h.startsWith('mailto:'));
}

describe('emails de login: ConvoFlow continua igual aos modelos de docs/', () => {
  const convo = marcaNaMensagem(null, CTX);

  it('convite: assunto, texto, cores, botão e código de sempre; link no site do ConvoFlow', () => {
    const e = um(emailsDoPedido(pedido('invite'), convo));
    expect(e.para).toBe('pessoa@exemplo.com.br');
    expect(e.assunto).toBe('Seu acesso ao ConvoFlow está pronto');
    expect(e.html).toContain('Convo<span style="color:#49511D;">Flow</span>');
    expect(e.html).toContain('pelo cadastro no nosso site ou por convite de alguém da sua empresa');
    expect(e.html).toContain('bgcolor="#DAE27C"');
    expect(e.html).toContain('>Criar minha senha</a>');
    expect(e.html).toContain('123456');
    expect(e.html).toContain('Vale por 1 hora, e só uma vez.');
    expect(e.html).toContain('Equipe ConvoFlow · <a href="mailto:contato@convoflow.com.br"');
    expect(links(e.html)).toEqual([
      'https://site-teste.example/definir-senha?token_hash=hash-do-acesso&type=invite',
      'https://site-teste.example/definir-senha?digitar=codigo',
    ]);
  });

  it('nova senha: assunto e link de sempre', () => {
    const e = um(emailsDoPedido(pedido('recovery'), convo));
    expect(e.assunto).toBe('Crie sua nova senha no ConvoFlow');
    expect(e.html).toContain('Vamos criar a sua senha');
    expect(e.html).toContain('Recebemos um pedido para criar uma nova senha na sua conta do ConvoFlow.');
    expect(links(e.html)[0]).toBe('https://site-teste.example/definir-senha?token_hash=hash-do-acesso&type=recovery');
    expect(e.texto).toContain('https://site-teste.example/definir-senha?token_hash=hash-do-acesso&type=recovery');
  });
});

describe('emails de login: a marca da Revenda', () => {
  it('Alfa: nome, logo, cores, suporte e TODO link no domínio da Alfa; nada do ConvoFlow', () => {
    const alfa = marcaNaMensagem(ALFA, CTX);
    for (const tipo of ['invite', 'recovery']) {
      const e = um(emailsDoPedido(pedido(tipo), alfa));
      expect(e.assunto).toContain('Alfa Atende');
      expect(e.html).toContain(`src="${alfa.logoUrl}"`);
      expect(e.html).toContain('alt="Alfa Atende"');
      expect(e.html).toContain(`bgcolor="${alfa.paleta.botao}"`);
      expect(e.html).toContain('Equipe Alfa Atende · <a href="mailto:suporte@alfa.example"');
      const hs = links(e.html);
      expect(hs.length).toBeGreaterThanOrEqual(2);
      for (const h of hs) expect(new URL(h).host).toBe('app.alfa.example');
      expect(hs[0]).toBe(`https://app.alfa.example/definir-senha?token_hash=hash-do-acesso&type=${tipo}`);
      expect(e.html).not.toMatch(/convoflow/i);
      expect(e.texto).not.toMatch(/convoflow/i);
      expect(e.html).not.toContain('#DAE27C');
      expect(e.html).not.toContain('Beta');
    }
  });

  it('convite na Revenda não fala em cadastro pelo site (não existe no domínio dela)', () => {
    const e = um(emailsDoPedido(pedido('invite'), marcaNaMensagem(ALFA, CTX)));
    expect(e.html).not.toContain('cadastro no nosso site');
    expect(e.html).toContain('por convite de alguém da sua empresa');
  });

  it('Beta: a marca da Beta, links no domínio da Beta, nada da Alfa nem do ConvoFlow', () => {
    const beta = marcaNaMensagem(BETA, CTX);
    const e = um(emailsDoPedido(pedido('recovery'), beta));
    expect(e.assunto).toBe('Crie sua nova senha no Beta Conecta');
    // Sem logo: o nome escrito no topo, na cor de destaque da marca.
    expect(e.html).toContain(`color:${beta.paleta.destaque}; letter-spacing:0.5px;">\n              Beta Conecta`);
    for (const h of links(e.html)) expect(new URL(h).host).toBe('app.beta.example');
    expect(e.html).not.toMatch(/alfa|convoflow/i);
  });

  it('marca sem domínio pronto: nome e cores da marca, links no endereço do ConvoFlow', () => {
    const semDominio = marcaNaMensagem({ ...ALFA, dominio: null }, CTX);
    const e = um(emailsDoPedido(pedido('invite'), semDominio));
    expect(e.assunto).toBe('Seu acesso ao Alfa Atende está pronto');
    for (const h of links(e.html)) expect(new URL(h).host).toBe('site-teste.example');
  });

  it('nome da marca é escapado no HTML', () => {
    const m = marcaNaMensagem({ ...ALFA, nome: '<b>Alfa</b> & Cia', logo_path: null }, CTX);
    const e = um(emailsDoPedido(pedido('invite'), m));
    expect(e.html).not.toContain('<b>Alfa</b>');
    expect(e.html).toContain('&lt;b&gt;Alfa&lt;/b&gt; &amp; Cia');
  });
});

describe('os outros emails de login', () => {
  const alfa = marcaNaMensagem(ALFA, CTX);

  it('link para entrar e confirmação de cadastro usam o tipo email', () => {
    const m = um(emailsDoPedido(pedido('magiclink'), alfa));
    expect(m.assunto).toBe('Seu link para entrar no Alfa Atende');
    expect(links(m.html)[0]).toBe('https://app.alfa.example/definir-senha?token_hash=hash-do-acesso&type=email');
    const c = um(emailsDoPedido(pedido('signup'), alfa));
    expect(c.assunto).toBe('Confirme seu email no Alfa Atende');
  });

  it('troca de email segura: dois emails, com os pares trocados do Supabase', () => {
    const es = emailsDoPedido(
      pedido('email_change', { token: '111111', token_hash: 'hash-novo', token_new: '222222', token_hash_new: 'hash-atual' }, { new_email: 'nova@exemplo.com.br' }),
      alfa,
    );
    expect(es.map((e) => e.para)).toEqual(['pessoa@exemplo.com.br', 'nova@exemplo.com.br']);
    expect(links(es[0]!.html)[0]).toBe('https://app.alfa.example/definir-senha?token_hash=hash-atual&type=email_change');
    expect(es[0]!.html).toContain('111111');
    expect(links(es[1]!.html)[0]).toBe('https://app.alfa.example/definir-senha?token_hash=hash-novo&type=email_change');
    expect(es[1]!.html).toContain('222222');
  });

  it('troca de email simples: um email, para o endereço novo', () => {
    const es = emailsDoPedido(pedido('email_change', { token_hash_new: '' }, { new_email: 'nova@exemplo.com.br' }), alfa);
    expect(es).toHaveLength(1);
    expect(es[0]!.para).toBe('nova@exemplo.com.br');
  });

  it('código de confirmação e aviso de senha trocada saem com a marca', () => {
    expect(um(emailsDoPedido(pedido('reauthentication'), alfa)).assunto).toBe('Seu código de confirmação no Alfa Atende');
    const a = um(emailsDoPedido(pedido('password_changed_notification', { token: '', token_hash: '' }), alfa));
    expect(a.assunto).toBe('Sua senha do Alfa Atende foi trocada');
    expect(a.html).toContain('suporte@alfa.example');
  });

  it('tipo desconhecido: com código sai um email de código; sem código, nada', () => {
    expect(um(emailsDoPedido(pedido('tipo_novo'), alfa)).assunto).toContain('código');
    expect(emailsDoPedido(pedido('tipo_novo', { token: '' }), alfa)).toEqual([]);
  });
});

// ── O gancho (assinatura Standard Webhooks) ──────────────────────────────────

const SEGREDO = `v1,whsec_${btoa('segredo-do-gancho-de-teste-0123456789')}`;
const AGORA = 1_795_000_000;

function cabecalhos(h: Record<string, string>) {
  return { get: (n: string) => h[n] ?? null };
}

async function assinado(corpo: string, segredo = SEGREDO, hora = AGORA) {
  return cabecalhos({
    'webhook-id': 'msg_teste_1',
    'webhook-timestamp': String(hora),
    'webhook-signature': await assinarPedido(corpo, segredo, 'msg_teste_1', hora),
  });
}

function dependencias(linha: LinhaDaMarcaNaMensagem | null, extra: Partial<DependenciasDoGancho> = {}) {
  const enviados: EmailParaEnviar[] = [];
  const rpc = vi.fn(async () => ({ data: linha ? [linha] : [], error: null }));
  const deps: DependenciasDoGancho = {
    segredos: SEGREDO,
    remetente: 'ConvoFlow <acesso@convoflow.example>',
    db: { rpc },
    ctx: CTX,
    enviar: async (e) => { enviados.push(e); return 'id'; },
    agoraEmSegundos: () => AGORA,
    ...extra,
  };
  return { deps, enviados, rpc };
}

describe('gancho do Supabase Auth', () => {
  it('assinatura: certa passa; corpo mexido, outro segredo ou hora velha não', async () => {
    const corpo = JSON.stringify(pedido('invite'));
    const h = await assinado(corpo);
    expect(await assinaturaValida(corpo, h, SEGREDO, AGORA)).toBe(true);
    expect(await assinaturaValida(`${corpo} `, h, SEGREDO, AGORA)).toBe(false);
    expect(await assinaturaValida(corpo, h, `v1,whsec_${btoa('outro-segredo-qualquer')}`, AGORA)).toBe(false);
    expect(await assinaturaValida(corpo, h, SEGREDO, AGORA + 301)).toBe(false);
    expect(await assinaturaValida(corpo, cabecalhos({}), SEGREDO, AGORA)).toBe(false);
    expect(await assinaturaValida(corpo, h, undefined, AGORA)).toBe(false);
  });

  it('segredo novo e antigo juntos (troca sem parar): qualquer um vale', async () => {
    const corpo = JSON.stringify(pedido('invite'));
    const h = await assinado(corpo);
    expect(await assinaturaValida(corpo, h, `v1,whsec_${btoa('segredo-novo-0000000000')}|${SEGREDO}`, AGORA)).toBe(true);
  });

  it('convite de Loja da Alfa: marca Alfa, nome no remetente, resposta ao suporte, dica do convite', async () => {
    const corpo = JSON.stringify(pedido('invite', {}, { user_metadata: { tenant_id: LOJA_ALFA } }));
    const { deps, enviados, rpc } = dependencias(ALFA);
    const r = await tratarPedidoDoGancho({ metodo: 'POST', cabecalhos: await assinado(corpo), corpo }, deps);
    expect(r).toEqual({ status: 200, corpo: {} });
    expect(rpc).toHaveBeenCalledWith('marca_do_usuario', { p_user: PESSOA, p_tenant_dica: LOJA_ALFA });
    expect(enviados).toHaveLength(1);
    expect(enviados[0]!.de).toBe('Alfa Atende <acesso@convoflow.example>');
    expect(enviados[0]!.responderPara).toBe('suporte@alfa.example');
    expect(enviados[0]!.para).toEqual(['pessoa@exemplo.com.br']);
    expect(enviados[0]!.assunto).toBe('Seu acesso ao Alfa Atende está pronto');
    expect(enviados[0]!.html).toContain('https://app.alfa.example/definir-senha?token_hash=hash-do-acesso&amp;type=invite');
  });

  it('Conta sem Revenda: ConvoFlow, remetente como configurado e sem resposta trocada', async () => {
    const corpo = JSON.stringify(pedido('recovery'));
    const { deps, enviados } = dependencias(null);
    await tratarPedidoDoGancho({ metodo: 'POST', cabecalhos: await assinado(corpo), corpo }, deps);
    expect(enviados[0]!.de).toBe('ConvoFlow <acesso@convoflow.example>');
    expect(enviados[0]!.responderPara).toBeUndefined();
    expect(enviados[0]!.assunto).toBe('Crie sua nova senha no ConvoFlow');
  });

  it('assinatura errada: 401 e nada sai', async () => {
    const corpo = JSON.stringify(pedido('invite'));
    const { deps, enviados } = dependencias(ALFA);
    const r = await tratarPedidoDoGancho({ metodo: 'POST', cabecalhos: await assinado(corpo, `v1,whsec_${btoa('errado-errado-errado')}`), corpo }, deps);
    expect(r.status).toBe(401);
    expect(enviados).toHaveLength(0);
  });

  it('sem provedor ou com o envio falhando: erro 500 com frase em português', async () => {
    const corpo = JSON.stringify(pedido('invite'));
    const sem = dependencias(ALFA, { enviar: null });
    const r1 = await tratarPedidoDoGancho({ metodo: 'POST', cabecalhos: await assinado(corpo), corpo }, sem.deps);
    expect(r1.status).toBe(500);
    expect(r1.corpo).toEqual({ error: { http_code: 500, message: 'O email não saiu agora. Tente de novo em alguns minutos.' } });
    const falha = dependencias(ALFA, { enviar: async () => { throw new Error('Resend fora do ar'); } });
    const r2 = await tratarPedidoDoGancho({ metodo: 'POST', cabecalhos: await assinado(corpo), corpo }, falha.deps);
    expect(r2.status).toBe(500);
  });

  it('GET é recusado', async () => {
    const { deps } = dependencias(null);
    expect((await tratarPedidoDoGancho({ metodo: 'GET', cabecalhos: cabecalhos({}), corpo: '' }, deps)).status).toBe(405);
  });
});

describe('transporte de email', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('ensaio (só no teste): guarda o email montado e não envia', async () => {
    const guardados: Array<[string, string]> = [];
    const enviar = transporteDeEmail((k) => ({ EMAIL_ENSAIO: '1', RESEND_API_KEY: 're_falsa' } as Record<string, string>)[k],
      async (n, c) => { guardados.push([n, c]); })!;
    const fetchFalso = vi.fn();
    vi.stubGlobal('fetch', fetchFalso);
    const id = await enviar({ de: 'Alfa Atende <acesso@convoflow.example>', para: ['pessoa@exemplo.com.br'], assunto: 'A', html: '<p>x</p>', responderPara: 'suporte@alfa.example' });
    expect(id).toMatch(/^ensaio:/);
    expect(fetchFalso).not.toHaveBeenCalled();
    expect(JSON.parse(guardados[0]![1])).toMatchObject({ de: 'Alfa Atende <acesso@convoflow.example>', responderPara: 'suporte@alfa.example', assunto: 'A' });
    expect(nomeDoArquivoDeEnsaio(new Date('2026-11-27T12:00:00Z'), 'ab/c..d')).toBe('2026-11-27T12-00-00-000Z-abcd.json');
  });

  it('ensaio sem onde guardar e nenhum provedor: não há transporte', () => {
    expect(transporteDeEmail((k) => (k === 'EMAIL_ENSAIO' ? '1' : undefined))).toBeNull();
    expect(transporteDeEmail(() => undefined)).toBeNull();
  });

  it('Resend: manda remetente, resposta e texto', async () => {
    const fetchFalso = vi.fn(async () => new Response(JSON.stringify({ id: 'email-1' }), { status: 200 }));
    vi.stubGlobal('fetch', fetchFalso);
    const enviar = transporteDeEmail((k) => (k === 'RESEND_API_KEY' ? 're_falsa' : undefined))!;
    await enviar({ de: 'Alfa Atende <acesso@convoflow.example>', para: ['pessoa@exemplo.com.br'], assunto: 'A', html: '<p>x</p>', texto: 'x', responderPara: 'suporte@alfa.example' });
    const corpo = JSON.parse((fetchFalso.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(corpo).toMatchObject({ from: 'Alfa Atende <acesso@convoflow.example>', reply_to: 'suporte@alfa.example', text: 'x' });
  });
});
