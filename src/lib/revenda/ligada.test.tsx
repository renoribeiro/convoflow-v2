/**
 * A Revenda foi ao ar DESLIGADA (20270105000001). Enquanto estiver assim,
 * nada é criado, cobrado ou enviado: as quatro funções perguntam ao banco
 * antes de qualquer coisa, e a tela do Superadmin não oferece os botões.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { revendaLigada } from '../../../supabase/functions/_shared/revenda-ligada';
import { MSG, criarAssinatura, type DepsDaCobranca } from '../../../supabase/functions/_shared/revenda-cobranca';

const estado = vi.hoisted(() => ({
  ligada: { data: false as unknown, error: null as unknown },
  invocadas: [] as string[],
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: async (fn: string) => (fn === 'revenda_ligada' ? estado.ligada : { data: [], error: null }),
    from: () => ({ select: () => ({ order: async () => ({ data: [], error: null }) }) }),
    functions: { invoke: async (fn: string) => { estado.invocadas.push(fn); return { data: {}, error: null }; } },
    storage: { from: () => ({ getPublicUrl: (p: string) => ({ data: { publicUrl: p } }) }) },
  },
}));
const { MarcasTab } = await import('@/components/admin/marcas/MarcasTab');
const { EditorDeMarca } = await import('@/components/admin/marcas/EditorDeMarca');

const fonte = (nome: string) =>
  fs.readFileSync(path.join(process.cwd(), 'supabase', 'functions', nome, 'index.ts'), 'utf8').replace(/\r\n/g, '\n');

describe('a pergunta do servidor falha fechada', () => {
  it('só um true de verdade liga', async () => {
    expect(await revendaLigada({ rpc: async () => ({ data: true, error: null }) })).toBe(true);
    for (const data of [false, null, undefined, 'true', 1, [true]]) {
      expect(await revendaLigada({ rpc: async () => ({ data, error: null }) })).toBe(false);
    }
    expect(await revendaLigada({ rpc: async () => ({ data: true, error: { code: 'PGRST202' } }) })).toBe(false);
    expect(await revendaLigada({ rpc: async () => { throw new Error('fora do ar'); } })).toBe(false);
  });
});

describe('as quatro funções conferem a chave antes de agir', () => {
  // [função, o que só pode vir depois da conferência]
  const CASOS: Array<[string, string[]]> = [
    ['revenda-cobranca', ['new Stripe(', 'sincronizar(deps', 'switch (alvo.acao)']],
    ['revenda-painel', ["corpo?.acao === 'confirmar_email'", 'inviteUserByEmail', 'transporteDeEmail(getEnv', 'switch (corpo?.acao)']],
    ['dominio-da-marca', ['criarClienteVercel({', "acao === 'estado'", 'switch (acao)']],
    ['revenda-avisos-de-atraso', ['await enviarAvisosPendentes(', 'transporteDeEmail(getEnv']],
  ];
  it.each(CASOS)('%s', (nome, depois) => {
    const t = fonte(nome);
    const corpo = t.slice(t.indexOf('Deno.serve('));
    const pergunta = corpo.indexOf('await revendaLigada(admin)');
    expect(pergunta, 'não pergunta pela chave').toBeGreaterThan(0);
    for (const d of depois) {
      const onde = corpo.indexOf(d);
      expect(onde, `${d} sumiu`).toBeGreaterThan(0);
      expect(onde, `${d} vem antes da chave`).toBeGreaterThan(pergunta);
    }
  });

  it('nenhuma outra função da Revenda ficou de fora', () => {
    const pasta = path.join(process.cwd(), 'supabase', 'functions');
    const daRevenda = fs.readdirSync(pasta).filter((d) => /^revenda-|^dominio-da-marca$/.test(d)).sort();
    expect(daRevenda).toEqual(CASOS.map(([n]) => n).sort());
  });
});

describe('sem os Termos da Revenda não há assinatura', () => {
  it('recusa antes de falar com o Stripe', async () => {
    const stripe = new Proxy({}, { get: () => { throw new Error('falou com o Stripe'); } });
    const cadeia = { select: () => cadeia, eq: () => cadeia, maybeSingle: async () => ({ data: { id: 'x', nome: 'Alfa' }, error: null }) } as Record<string, unknown>;
    const deps = (data: unknown, error: unknown = null) => ({
      stripe, db: { from: () => cadeia, rpc: async () => ({ data, error }) }, precoMarca: 'price_FAKE', produtoConta: 'prod_FAKE',
      portalConfig: null, siteUrl: '', usuarioId: null, agora: () => new Date(),
    }) as unknown as DepsDaCobranca;
    await expect(criarAssinatura(deps(false), 'aaaaaaaa-0000-4000-8000-000000000001')).rejects.toThrow(MSG.semTermos);
    await expect(criarAssinatura(deps(null), 'aaaaaaaa-0000-4000-8000-000000000001')).rejects.toThrow(MSG.semTermos);
    await expect(criarAssinatura(deps(null, { message: 'x' }), 'aaaaaaaa-0000-4000-8000-000000000001')).rejects.toThrow(/Termos da Revenda/);
  });
});

const abrir = (no: React.ReactElement) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter>{no}</MemoryRouter>
  </QueryClientProvider>,
);

describe('a aba Marcas do Superadmin', () => {
  beforeEach(() => {
    estado.invocadas = [];
    estado.ligada = { data: false, error: null };
  });

  it('desligada: diz, trava "Nova Revenda", não mostra preço e não chama o servidor', async () => {
    abrir(<MarcasTab />);
    expect(await screen.findByTestId('revenda-desligada')).toHaveTextContent('A Revenda está desligada');
    await screen.findByText('Nenhuma Revenda ainda');
    const botoes = screen.getAllByRole('button', { name: /Nova Revenda/ });
    expect(botoes).toHaveLength(1);
    expect(botoes[0]).toBeDisabled();
    expect(screen.queryByText(/Preço padrão por Conta/)).toBeNull();
    expect(estado.invocadas).toEqual([]);
  });

  it('ligada: os botões e o preço voltam', async () => {
    estado.ligada = { data: true, error: null };
    abrir(<MarcasTab />);
    await waitFor(() => expect(screen.getAllByRole('button', { name: /Nova Revenda/ })[0]).toBeEnabled());
    expect(screen.queryByTestId('revenda-desligada')).toBeNull();
    expect(screen.getAllByText(/Preço padrão por Conta/).length).toBeGreaterThan(0);
  });
});

describe('o editor da marca', () => {
  it('marca nova nasce desligada e o interruptor só abre com o endereço dos Termos', async () => {
    const { default: userEvent } = await import('@testing-library/user-event');
    abrir(<EditorDeMarca revenda={{ id: 'aaaaaaaa-0000-4000-8000-000000000001', nome: 'Alfa' }} marca={null} aberta aoFechar={() => {}} />);
    const chave = screen.getByRole('switch', { name: 'Marca ligada' });
    expect(chave).toBeDisabled();
    expect(chave).not.toBeChecked();
    expect(screen.getByText('Desligada: falta o link dos Termos.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Termos de Uso da Revenda', { selector: 'input' }), 'https://www.alfa.example/termos');
    expect(chave).toBeEnabled();
  });
});
