import { describe, it, expect, vi } from 'vitest';
import {
  runInstanceAction,
  type ControlDeps,
  type ProviderRequest,
  type ProviderResponse,
} from '../../../supabase/functions/_shared/instance-control.ts';

/**
 * Checkup C29: três avisos de número Evolution/WAHA mandavam "Exclua e conecte
 * de novo", mas número com histórico não se exclui (e excluir apagaria as
 * conversas). Valores inventados.
 */

const LOJA = 'aaaaaaaa-0000-4000-8000-000000000002';
const CONTA = 'aaaaaaaa-0000-4000-8000-000000000001';
const SERVIDOR = 'https://evolution.exemplo.com.br';
const CHAVE = 'chave-da-instancia-FAKE-1234';

const gestor = { tenant_id: LOJA, role: 'gestor', status: 'active', capabilities: null };
const evolution = {
  id: 'aaaaaaaa-0000-4000-8000-0000000000a1',
  tenant_id: LOJA,
  instance_key: 'loja-exemplo',
  provider: 'evolution',
  status: 'close',
  connection_config: {},
};
const waha = { ...evolution, provider: 'waha', instance_key: 'sessao-exemplo', connection_config: { sessionName: 'sessao-exemplo' } };

function deps(over: Partial<ControlDeps> & { responses?: ProviderResponse[] } = {}): ControlDeps {
  const responses = [...(over.responses ?? [])];
  return {
    caller: gestor,
    instance: evolution,
    instanceTenant: { id: LOJA, kind: 'store', parent_tenant_id: CONTA },
    env: { evolutionBaseUrl: SERVIDOR, evolutionGlobalKey: 'chave-global-FAKE' },
    loadCredentials: vi.fn(async () => ({ source: 'vault' as const, credentials: { baseUrl: SERVIDOR, apiKey: CHAVE } })),
    saveCredentials: vi.fn(async () => ({ error: null })),
    clearLegacyRowSecrets: vi.fn(async () => {}),
    updateStatus: vi.fn(async () => {}),
    callProvider: vi.fn(async (_req: ProviderRequest) => responses.shift() ?? { status: 200, json: {} }),
    now: () => new Date('2026-12-26T12:00:00Z'),
    ...over,
  } as ControlDeps;
}

const MANDA_EXCLUIR = /\bexclua e\b|exclua e crie|Exclua e cadastre|Exclua e conecte/i;

describe('avisos de número que não mandam excluir', () => {
  it('número que sumiu do servidor Evolution: fale com o suporte, não exclua', async () => {
    const r = await runInstanceAction('status', {}, deps({ responses: [{ status: 404, json: {} }] }));
    expect(r.body.reason).toBe('provider_not_found');
    expect(String(r.body.error)).not.toMatch(MANDA_EXCLUIR);
    expect(r.body.error).toBe(
      'Este número não existe mais no servidor de WhatsApp do ConvoFlow. Não exclua o número: fale com o suporte do ConvoFlow para recriá-lo. As conversas ficam guardadas.',
    );
  });

  it('número sem chave salva: Substituir chave, não exclua', async () => {
    const r = await runInstanceAction(
      'status',
      {},
      deps({ loadCredentials: vi.fn(async () => ({ source: 'none' as const, credentials: null })) }),
    );
    expect(r.body.reason).toBe('no_credentials');
    expect(String(r.body.error)).not.toMatch(MANDA_EXCLUIR);
    expect(String(r.body.error)).toMatch(/Substituir chave/);
    expect(String(r.body.error)).toMatch(/Não exclua o número/);
  });

  it('WAHA sem endereço do servidor salvo: fale com o suporte, não exclua', async () => {
    const r = await runInstanceAction(
      'replace_key',
      { api_key: 'chave-nova-FAKE-5678' },
      deps({ instance: waha, loadCredentials: vi.fn(async () => ({ source: 'none' as const, credentials: null })) }),
    );
    expect(r.body.reason).toBe('no_server');
    expect(String(r.body.error)).not.toMatch(MANDA_EXCLUIR);
    expect(String(r.body.error)).toMatch(/fale com o suporte do ConvoFlow/);
  });
});
