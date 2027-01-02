import { beforeEach, describe, expect, it, vi } from 'vitest';

// O banco de mentira: cada domínio tem a marca dele (duas Revendas inventadas).
const MARCAS: Record<string, Record<string, unknown>> = {
  'revenda-alfa-teste.vercel.app': {
    nome: 'Alfa Atende', logo_path: 'r1/logo-claro.png', logo_escuro_path: null, icone_path: 'r1/icone.png',
    cor_primaria: '#1e6fd9', cor_secundaria: '#f59e0b', termos_url: 'https://www.alfa.example/termos',
  },
  'revenda-beta-teste.vercel.app': {
    nome: 'Beta Conecta', logo_path: 'r2/logo-claro.png', logo_escuro_path: 'r2/logo-escuro.png', icone_path: null,
    cor_primaria: '#0d8f8f', cor_secundaria: '#f97316',
  },
};
const rpc = vi.fn(async (_fn: string, args: { p_dominio: string }) => {
  const m = MARCAS[args.p_dominio];
  return { data: m ? [m] : [], error: null };
});
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: (fn: string, args: { p_dominio: string }) => rpc(fn, args),
    storage: { from: () => ({ getPublicUrl: (p: string) => ({ data: { publicUrl: `https://arquivos.example/marcas/${p}` } }) }) },
    auth: { onAuthStateChange: vi.fn() },
  },
}));

const { iniciarMarca } = await import('./carregar');
const { definirMarca, marcaAtual } = await import('./atual');
const { MARCA_PADRAO } = await import('./padrao');

beforeEach(() => {
  rpc.mockClear();
  definirMarca(MARCA_PADRAO);
  window.localStorage.clear();
  document.getElementById('cores-da-marca')?.remove();
  document.title = 'ConvoFlow - Gestão Inteligente de WhatsApp';
});

describe('marca pelo domínio', () => {
  it('domínio do ConvoFlow abre como ConvoFlow sem perguntar ao banco', async () => {
    for (const host of ['convoflow.com.br', 'www.convoflow.com.br', 'localhost', 'convoflow-revenda-teste.vercel.app']) {
      await iniciarMarca(host);
      expect(marcaAtual().padrao).toBe(true);
    }
    expect(rpc).not.toHaveBeenCalled();
    expect(document.getElementById('cores-da-marca')).toBeNull();
  });

  it('domínio desconhecido abre como ConvoFlow', async () => {
    await iniciarMarca('qualquer.exemplo.com.br');
    expect(rpc).toHaveBeenCalledWith('marca_do_dominio', { p_dominio: 'qualquer.exemplo.com.br' });
    expect(marcaAtual()).toBe(MARCA_PADRAO);
    expect(document.title).toBe('ConvoFlow - Gestão Inteligente de WhatsApp');
  });

  it('cada Revenda no próprio domínio: a marca A nunca aparece no domínio da B', async () => {
    await iniciarMarca('Revenda-Alfa-Teste.vercel.app');
    const alfa = marcaAtual();
    expect(alfa).toMatchObject({ padrao: false, nome: 'Alfa Atende', corPrimaria: '#1e6fd9' });
    expect(alfa.termos).toBe('https://www.alfa.example/termos');
    expect(alfa.logoClaro).toContain('r1/logo-claro.png');
    expect(alfa.logoEscuro).toBe(alfa.logoClaro);
    expect(document.title).toBe('Alfa Atende');
    expect(document.getElementById('cores-da-marca')?.textContent).toContain('--primary:');

    definirMarca(MARCA_PADRAO);
    await iniciarMarca('revenda-beta-teste.vercel.app');
    const beta = marcaAtual();
    expect(beta.nome).toBe('Beta Conecta');
    expect(JSON.stringify(beta)).not.toMatch(/Alfa|r1\//);
    expect(document.title).toBe('Beta Conecta');
    // O manifesto vem do servidor, no próprio domínio (F7): nada montado no navegador.
    expect(document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.getAttribute('href')).toBe('/api/manifesto');
  });

  it('erro do banco: segue como ConvoFlow', async () => {
    rpc.mockImplementationOnce((async () => ({ data: null, error: { message: 'fora do ar' } })) as never);
    await iniciarMarca('revenda-alfa-teste.vercel.app');
    expect(marcaAtual()).toBe(MARCA_PADRAO);
  });

  it('a função pública só devolve campos seguros e o site não pede outros', async () => {
    await iniciarMarca('revenda-alfa-teste.vercel.app');
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(['marca_do_dominio']);
    expect(marcaAtual().suporte).toEqual({ email: null, whatsapp: null });
  });
});
