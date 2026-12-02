import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import { provisionWaha, type WahaProvisionDeps } from '../../../supabase/functions/_shared/waha-provision.ts';
import { assertPublicUrl, OutboundUrlError } from '../../../supabase/functions/_shared/safe-outbound-url.ts';
import type { ProviderRequest, ProviderResponse } from '../../../supabase/functions/_shared/instance-control.ts';

/** Cadastro de número WAHA pelo servidor. Valores inventados; nada toca a rede. */

const CONTA = 'aaaaaaaa-0000-4000-8000-000000000001';
const LOJA = 'aaaaaaaa-0000-4000-8000-000000000002';
const OUTRA_CONTA = 'aaaaaaaa-0000-4000-8000-000000000003';
const LOJA_DE_OUTRA_CONTA = 'aaaaaaaa-0000-4000-8000-000000000004';
const TENANTS: Record<string, { id: string; kind: string; parent_tenant_id: string | null }> = {
  [CONTA]: { id: CONTA, kind: 'account', parent_tenant_id: null },
  [LOJA]: { id: LOJA, kind: 'store', parent_tenant_id: CONTA },
  [OUTRA_CONTA]: { id: OUTRA_CONTA, kind: 'account', parent_tenant_id: null },
  [LOJA_DE_OUTRA_CONTA]: { id: LOJA_DE_OUTRA_CONTA, kind: 'store', parent_tenant_id: OUTRA_CONTA },
};
const NOVO = 'aaaaaaaa-0000-4000-8000-0000000000b1';
const SENHA = 'b'.repeat(64);
const gestor = { tenant_id: LOJA, role: 'gestor', status: 'active', capabilities: null };

const entrada = {
  name: 'WhatsApp Suporte',
  server_url: 'https://waha.exemplo.com.br',
  api_key: 'chave-waha-FAKE',
  session_name: 'loja-exemplo',
};

/** O mesmo checkUrl da função de verdade, com DNS falso. */
const checkUrlCom = (ips: string[]) => async (raw: string) => {
  try {
    return { ok: true as const, url: (await assertPublicUrl(raw, async () => ips)).toString() };
  } catch (e) {
    return { ok: false as const, message: e instanceof OutboundUrlError ? e.message : 'inválido' };
  }
};

function deps(over: Partial<WahaProvisionDeps> & { responses?: ProviderResponse[] } = {}) {
  const calls: ProviderRequest[] = [];
  const responses = [...(over.responses ?? [{ status: 200, json: { status: 'ok' } }, { status: 201, json: {} }])];
  const d = {
    caller: gestor,
    loadTenant: vi.fn(async (id: string) => TENANTS[id] ?? null),
    supabaseUrl: 'https://projeto.exemplo.supabase.co',
    newInstanceId: () => NOVO,
    newSecret: () => SENHA,
    checkUrl: checkUrlCom(['8.8.8.8']),
    instanceKeyTaken: vi.fn(async () => false),
    callWaha: vi.fn(async (req: ProviderRequest) => {
      calls.push(req);
      return responses.shift() ?? { status: 200, json: {} };
    }),
    insertInstance: vi.fn(async () => ({ error: null })),
    saveCredentials: vi.fn(async () => ({ error: null })),
    deleteInstance: vi.fn(async () => {}),
    ...over,
    calls,
  };
  return d as WahaProvisionDeps & { calls: ProviderRequest[] } & typeof d;
}

describe('quem pode cadastrar', () => {
  it('atendente: recusado antes de tocar no servidor do cliente', async () => {
    const d = deps({ caller: { ...gestor, role: 'atendente' } });
    const r = await provisionWaha(entrada, d);
    expect(r.status).toBe(403);
    expect(r.body.reason).toBe('forbidden');
    expect(d.callWaha).not.toHaveBeenCalled();
    expect(d.insertInstance).not.toHaveBeenCalled();
  });

  it('perfil suspenso ou sem Conta: recusado', async () => {
    expect((await provisionWaha(entrada, deps({ caller: { ...gestor, status: 'suspended' } }))).status).toBe(403);
    const semConta = await provisionWaha(entrada, deps({ caller: { ...gestor, tenant_id: null } }));
    expect(semConta.body.reason).toBe('tenant_required');
  });
});

describe('em que Loja o número nasce (lote 6b, B2)', () => {
  const gerente = { tenant_id: CONTA, role: 'gerente', status: 'active', capabilities: null };

  it('Gerente com a Loja filha aberta no topo: o número nasce na Loja, não na Conta', async () => {
    const d = deps({ caller: gerente });
    const r = await provisionWaha({ ...entrada, tenant_id: LOJA }, d);
    expect(r.status).toBe(200);
    expect(d.insertInstance).toHaveBeenCalledWith(expect.objectContaining({ tenant_id: LOJA }));
  });

  it('Gerente com a Conta em foco: recusado antes de tocar no servidor do cliente', async () => {
    for (const pedido of [{ tenant_id: CONTA }, {}]) {
      const d = deps({ caller: gerente });
      const r = await provisionWaha({ ...entrada, ...pedido }, d);
      expect(r.body.reason).toBe('not_store');
      expect(d.callWaha).not.toHaveBeenCalled();
      expect(d.insertInstance).not.toHaveBeenCalled();
    }
  });

  it('Loja de outra Conta e Loja inexistente: a mesma recusa, nada criado', async () => {
    const alheia = deps({ caller: gerente });
    const r1 = await provisionWaha({ ...entrada, tenant_id: LOJA_DE_OUTRA_CONTA }, alheia);
    const inexistente = deps({ caller: gerente });
    const r2 = await provisionWaha({ ...entrada, tenant_id: 'aaaaaaaa-0000-4000-8000-0000000000ff' }, inexistente);
    expect(r1).toEqual(r2);
    expect(r1.status).toBe(403);
    expect(r1.body.reason).toBe('forbidden_tenant');
    expect(alheia.callWaha).not.toHaveBeenCalled();
  });

  it('Gestor não cria número em outra Loja, mesmo mandando o id dela', async () => {
    const d = deps();
    const r = await provisionWaha({ ...entrada, tenant_id: LOJA_DE_OUTRA_CONTA }, d);
    expect(r.body.reason).toBe('forbidden_tenant');
    expect(d.insertInstance).not.toHaveBeenCalled();
  });

  it('tenant_id que não é uuid: recusado', async () => {
    const r = await provisionWaha({ ...entrada, tenant_id: "x' or 1=1" }, deps());
    expect(r.body.reason).toBe('invalid_tenant');
  });
});

describe('bloqueio de endereço interno', () => {
  it.each([
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://10.0.0.8',
    'http://169.254.169.254',
    'http://[::1]:3000',
    'http://metadata.google.internal',
    'http://waha',
  ])('%s: recusado sem nenhuma chamada', async (server_url) => {
    const d = deps();
    const r = await provisionWaha({ ...entrada, server_url }, d);
    expect(r.status).toBe(400);
    expect(r.body.reason).toBe('blocked_address');
    expect(d.callWaha).not.toHaveBeenCalled();
  });

  it('nome público que resolve para rede interna: recusado', async () => {
    const d = deps({ checkUrl: checkUrlCom(['192.168.0.20']) });
    const r = await provisionWaha(entrada, d);
    expect(r.body.reason).toBe('blocked_address');
    expect(d.callWaha).not.toHaveBeenCalled();
  });
});

describe('cadastro', () => {
  it('cria a sessão com webhook do número e senha só dele; nada disso fica na linha nem na resposta', async () => {
    const d = deps();
    const r = await provisionWaha(entrada, d);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ ok: true, instance_id: NOVO, instance_key: 'loja-exemplo', name: 'WhatsApp Suporte' });

    expect(d.calls[0]).toMatchObject({ method: 'GET', url: 'https://waha.exemplo.com.br/api/health', customerServer: true });
    const sessao = d.calls[1]!;
    expect(sessao).toMatchObject({ method: 'POST', url: 'https://waha.exemplo.com.br/api/sessions', customerServer: true });
    const hook = (sessao.body as { config: { webhooks: Array<Record<string, unknown>> } }).config.webhooks[0]!;
    expect(hook.url).toBe(`https://projeto.exemplo.supabase.co/functions/v1/waha-webhook?instance=${NOVO}`);
    expect(hook.hmac).toEqual({ key: SENHA });
    expect(sessao.headers['X-Api-Key']).toBe('chave-waha-FAKE');

    const linha = (d.insertInstance as ReturnType<typeof vi.fn>).mock.calls[0]![0] as Record<string, unknown>;
    expect(linha).toMatchObject({ id: NOVO, tenant_id: LOJA, provider: 'waha', instance_key: 'loja-exemplo' });
    const textoLinha = JSON.stringify(linha);
    expect(textoLinha).not.toContain('chave-waha-FAKE');
    expect(textoLinha).not.toContain(SENHA);
    expect(textoLinha).not.toContain('waha.exemplo.com.br');

    expect(d.saveCredentials).toHaveBeenCalledWith(NOVO, {
      baseUrl: 'https://waha.exemplo.com.br',
      apiKey: 'chave-waha-FAKE',
      webhookSecret: SENHA,
    });
    const resposta = JSON.stringify(r.body);
    expect(resposta).not.toContain('chave-waha-FAKE');
    expect(resposta).not.toContain(SENHA);
    expect(resposta).not.toContain('waha.exemplo.com.br');
  });

  it('sessão que já existe no servidor do cliente: só troca o webhook', async () => {
    const d = deps({ responses: [{ status: 200 }, { status: 422 }, { status: 200 }] });
    const r = await provisionWaha(entrada, d);
    expect(r.status).toBe(200);
    expect(d.calls[2]).toMatchObject({ method: 'PUT', url: 'https://waha.exemplo.com.br/api/sessions/loja-exemplo' });
  });

  it('nome de sessão já usado no ConvoFlow: recusado antes de chamar o servidor', async () => {
    const d = deps({ instanceKeyTaken: vi.fn(async () => true) });
    const r = await provisionWaha(entrada, d);
    expect(r.status).toBe(409);
    expect(d.callWaha).not.toHaveBeenCalled();
  });

  it('API Key recusada pelo WAHA: nada salvo', async () => {
    const d = deps({ responses: [{ status: 200 }, { status: 401 }] });
    const r = await provisionWaha(entrada, d);
    expect(r.body.reason).toBe('key_rejected');
    expect(d.insertInstance).not.toHaveBeenCalled();
  });

  it('cofre recusa: tira a linha e a sessão que NÓS criamos', async () => {
    const d = deps({ saveCredentials: vi.fn(async () => ({ error: 'cofre fora do ar' })) });
    const r = await provisionWaha(entrada, d);
    expect(r.status).toBe(500);
    expect(d.deleteInstance).toHaveBeenCalledWith(NOVO);
    expect(d.calls.at(-1)).toMatchObject({ method: 'DELETE', url: 'https://waha.exemplo.com.br/api/sessions/loja-exemplo' });
  });

  it('cofre recusa numa sessão que já existia: a sessão do cliente fica', async () => {
    const d = deps({
      responses: [{ status: 200 }, { status: 409 }, { status: 200 }],
      saveCredentials: vi.fn(async () => ({ error: 'cofre fora do ar' })),
    });
    await provisionWaha(entrada, d);
    expect(d.calls.some((c) => c.method === 'DELETE')).toBe(false);
  });

  it('valida nome e sessão', async () => {
    expect((await provisionWaha({ ...entrada, name: 'ab' }, deps())).body.reason).toBe('invalid_name');
    expect((await provisionWaha({ ...entrada, session_name: 'com espaço' }, deps())).body.reason).toBe('invalid_session');
  });
});

describe('limite do teste grátis: só para a Loja conferida (30/11/2026)', () => {
  it('Loja de outra Conta: o limite nem é perguntado (não diz se ela está no teste)', async () => {
    const conferirLimite = vi.fn(async () => ({ status: 429, body: { ok: false, code: 'limite_do_teste' } }));
    const d = deps({ conferirLimite });
    const r = await provisionWaha({ ...entrada, tenant_id: LOJA_DE_OUTRA_CONTA }, d);
    expect(r.status).toBe(403);
    expect(conferirLimite).not.toHaveBeenCalled();
    expect(JSON.stringify(r.body)).not.toContain('limite_do_teste');
  });

  it('Loja que a pessoa alcança: o limite é perguntado para ela e a recusa volta como veio', async () => {
    const recusa = { status: 429, body: { ok: false, code: 'limite_do_teste', error: 'No teste grátis, até 1 número.' } };
    const conferirLimite = vi.fn(async () => recusa);
    const d = deps({ conferirLimite });
    const r = await provisionWaha({ ...entrada, tenant_id: LOJA }, d);
    expect(conferirLimite).toHaveBeenCalledWith(LOJA);
    expect(r).toEqual(recusa);
    expect(d.calls).toHaveLength(0);
  });

  it('Loja de outra Conta e Loja que não existe: a mesma recusa, sem nada do teste grátis', async () => {
    const conferirLimite = vi.fn(async () => ({ status: 429, body: { ok: false, code: 'limite_do_teste', error: 'No teste grátis, até 1 número.' } }));
    const outra = await provisionWaha({ ...entrada, tenant_id: LOJA_DE_OUTRA_CONTA }, deps({ conferirLimite }));
    const inexistente = await provisionWaha({ ...entrada, tenant_id: 'aaaaaaaa-0000-4000-8000-0000000000ff' }, deps({ conferirLimite }));
    expect(outra).toEqual(inexistente);
    expect(conferirLimite).not.toHaveBeenCalled();
    expect(JSON.stringify(outra.body)).not.toMatch(/teste grátis|limite/i);
  });

  it('perfil suspenso: recusado, sem perguntar o limite de Loja nenhuma', async () => {
    const conferirLimite = vi.fn(async () => null);
    const d = deps({ caller: { ...gestor, status: 'suspended' }, conferirLimite });
    const r = await provisionWaha({ ...entrada, tenant_id: LOJA }, d);
    expect(r.status).toBe(403);
    expect(conferirLimite).not.toHaveBeenCalled();
    expect(d.calls).toHaveLength(0);
  });

  it('sem tenant_id no pedido: o limite é o da própria Loja (como antes)', async () => {
    const conferirLimite = vi.fn(async () => null);
    const r = await provisionWaha({ ...entrada }, deps({ conferirLimite }));
    expect(r.status).toBe(200);
    expect(conferirLimite).toHaveBeenCalledWith(LOJA);
  });

  it('a função publicada só pergunta o limite pela Loja conferida', () => {
    const fonte = readFileSync(path.resolve(__dirname, '../../../supabase/functions/waha-provision/index.ts'), 'utf8');
    expect(fonte).not.toMatch(/lojaPedida/);
    expect(fonte.match(/conferirLimiteDoTeste\(/g)).toHaveLength(1);
    expect(fonte).toMatch(/conferirLimite: async \(lojaConferida\) =>\s*\{\s*const limite = await conferirLimiteDoTeste\(admin, caller, lojaConferida, 'numeros'\)/);
  });

  it('dentro do limite: segue o cadastro', async () => {
    const conferirLimite = vi.fn(async () => null);
    const d = deps({ conferirLimite });
    const r = await provisionWaha({ ...entrada, tenant_id: LOJA }, d);
    expect(r.status).toBe(200);
    expect(conferirLimite).toHaveBeenCalledWith(LOJA);
  });
});
