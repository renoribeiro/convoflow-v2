/**
 * A faixa do aviso dos Termos: quem pergunta ao banco, o que diz, dois avisos
 * ao mesmo tempo, fechar (gravado por pessoa e por aviso) e o aviso que este
 * site não conhece.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';

const { rpc, estado } = vi.hoisted(() => ({
  rpc: vi.fn(),
  estado: { papel: 'gerente', userId: 'aaaaaaaa-0000-4000-8000-000000000001' as string | null },
}));

vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));
vi.mock('@/contexts/TenantContext', () => ({
  useRole: () => estado.papel,
  useTenant: () => ({ profile: estado.userId ? { user_id: estado.userId } : null }),
}));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
// Um segundo aviso inventado, para provar dois ao mesmo tempo sem depender do
// registro real.
vi.mock('@/lib/legal/avisoDosTermos', async (original) => {
  const real = await original<typeof import('@/lib/legal/avisoDosTermos')>();
  const segundo = {
    chave: 'termos-2099-01-02',
    dataDoAviso: '2099-01-02',
    valeDesde: '2099-02-01',
    versaoDosTermos: '2099-01-02',
    versaoDaPolitica: '2099-01-02',
    cargosDaFaixa: ['gerente', 'gestor', 'atendente'],
    faixa: 'Segundo aviso de teste.',
    assunto: 'x',
    emailAbertura: 'x',
    emailDetalhes: [],
  };
  return {
    ...real,
    avisoPelaChave: (chave: string) => (chave === segundo.chave ? segundo : real.avisoPelaChave(chave)),
  };
});

import { AvisoDosTermos } from './AvisoDosTermos';
import { lerAvisosLegais } from '@/hooks/useAvisoLegal';

const PRIMEIRO = { chave: 'termos-2026-12-10', vale_desde: '2027-01-09' };
const SEGUNDO = { chave: 'termos-2099-01-02', vale_desde: '2099-02-01' };
let aberto: unknown;
let fechar: { error: { code: string } | null };

function abrir() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <AvisoDosTermos />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const faixa = () => screen.queryByRole('region', { name: /Aviso sobre os Termos/ });

beforeEach(() => {
  estado.papel = 'gerente';
  estado.userId = 'aaaaaaaa-0000-4000-8000-000000000001';
  aberto = [PRIMEIRO];
  fechar = { error: null };
  rpc.mockReset();
  rpc.mockImplementation(async (nome: string) =>
    nome === 'aviso_legal_atual' ? { data: aberto, error: null } : { data: null, ...fechar },
  );
});

describe('a faixa', () => {
  it.each(['gerente', 'gestor'])('%s vê a mensagem, a data e os links para a versão anunciada', async (papel) => {
    estado.papel = papel;
    abrir();
    await waitFor(() => expect(faixa()).toBeInTheDocument());
    expect(faixa()).toHaveTextContent('Atualizamos os Termos de Uso e a Política de Privacidade');
    expect(faixa()).toHaveTextContent('passam a valer em 09/01/2027.');
    expect(screen.getByRole('link', { name: 'Ler os Termos de Uso' })).toHaveAttribute(
      'href',
      '/terms-of-service?versao=2026-12-10',
    );
    expect(screen.getByRole('link', { name: 'Ler a Política de Privacidade' })).toHaveAttribute(
      'href',
      '/privacy-policy?versao=2026-12-10',
    );
  });

  it('atendente pergunta ao banco (quem filtra pelo aviso é o banco)', async () => {
    estado.papel = 'atendente';
    aberto = [];
    abrir();
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('aviso_legal_atual'));
    expect(faixa()).toBeNull();
  });

  it('superadmin não vê, e nem pergunta ao banco', async () => {
    estado.papel = 'superadmin';
    abrir();
    await new Promise((r) => setTimeout(r, 20));
    expect(faixa()).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('já fechou, ou a data passou (o banco devolve vazio): não aparece', async () => {
    aberto = [];
    abrir();
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    expect(faixa()).toBeNull();
  });

  it('erro na leitura não mostra nada', async () => {
    rpc.mockImplementation(async () => ({ data: null, error: { code: 'PGRST202' } }));
    abrir();
    await new Promise((r) => setTimeout(r, 20));
    expect(faixa()).toBeNull();
  });

  it('dois avisos: um parágrafo para cada, na ordem do banco, cada um com os seus links', async () => {
    aberto = [PRIMEIRO, SEGUNDO];
    abrir();
    await waitFor(() => expect(faixa()).toBeInTheDocument());
    const texto = faixa()!.textContent ?? '';
    expect(texto.indexOf('09/01/2027')).toBeLessThan(texto.indexOf('Segundo aviso de teste.'));
    expect(texto).toContain('Segundo aviso de teste. As novas versões passam a valer em 01/02/2099.');
    const termos = screen.getAllByRole('link', { name: 'Ler os Termos de Uso' }).map((l) => l.getAttribute('href'));
    expect(termos).toEqual(['/terms-of-service?versao=2026-12-10', '/terms-of-service?versao=2099-01-02']);
  });

  it('fechar some na hora e grava cada aviso mostrado', async () => {
    aberto = [PRIMEIRO, SEGUNDO];
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Fechar este aviso' }));
    await waitFor(() => expect(faixa()).toBeNull());
    await waitFor(() => expect(rpc).toHaveBeenCalledWith('fechar_aviso_legal', { p_aviso: 'termos-2099-01-02' }));
    expect(rpc).toHaveBeenCalledWith('fechar_aviso_legal', { p_aviso: 'termos-2026-12-10' });
  });

  it('se a gravação falhar, continua fechada nesta visita', async () => {
    fechar = { error: { code: '500' } };
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Fechar este aviso' }));
    await waitFor(() => expect(faixa()).toBeNull());
  });

  it('aviso que o site não conhece, ou com outra data, não aparece', async () => {
    aberto = [
      { chave: 'termos-1999-01-01', vale_desde: '1999-01-31' },
      { chave: 'termos-2026-12-10', vale_desde: '2027-01-10' },
    ];
    abrir();
    await waitFor(() => expect(rpc).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(faixa()).toBeNull();
  });

  it('resposta estranha do banco vale como sem aviso; linha repetida conta uma vez', () => {
    for (const ruim of [null, undefined, {}, [], [{}], [{ chave: 'x', vale_desde: '09/01/2027' }], [{ chave: 1, vale_desde: '2027-01-09' }]]) {
      expect(lerAvisosLegais(ruim)).toEqual([]);
    }
    expect(lerAvisosLegais([PRIMEIRO, PRIMEIRO, null, SEGUNDO])).toEqual([
      { chave: 'termos-2026-12-10', valeDesde: '2027-01-09' },
      { chave: 'termos-2099-01-02', valeDesde: '2099-02-01' },
    ]);
  });
});
