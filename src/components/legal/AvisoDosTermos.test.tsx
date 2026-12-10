/**
 * A faixa do aviso dos Termos: quem vê, o que diz, fechar (gravado por
 * pessoa) e a data nas duas páginas públicas.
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

import { AvisoDosTermos } from './AvisoDosTermos';
import { lerAvisoLegal } from '@/hooks/useAvisoLegal';
import TermsOfService from '@/pages/TermsOfService';
import PrivacyPolicy from '@/pages/PrivacyPolicy';

const LINHA = [{ chave: 'termos-2026-12-10', vale_desde: '2027-01-09' }];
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
  aberto = LINHA;
  fechar = { error: null };
  rpc.mockReset();
  rpc.mockImplementation(async (nome: string) =>
    nome === 'aviso_legal_atual' ? { data: aberto, error: null } : { data: null, ...fechar },
  );
});

describe('a faixa', () => {
  it.each(['gerente', 'gestor'])('%s vê a mensagem, a data e os dois links', async (papel) => {
    estado.papel = papel;
    abrir();
    await waitFor(() => expect(faixa()).toBeInTheDocument());
    expect(faixa()).toHaveTextContent('Atualizamos os Termos de Uso e a Política de Privacidade');
    expect(faixa()).toHaveTextContent('passam a valer em 09/01/2027.');
    expect(screen.getByRole('link', { name: 'Ler os Termos de Uso' })).toHaveAttribute('href', '/terms-of-service');
    expect(screen.getByRole('link', { name: 'Ler a Política de Privacidade' })).toHaveAttribute('href', '/privacy-policy');
  });

  it.each(['atendente', 'superadmin'])('%s não vê, e nem pergunta ao banco', async (papel) => {
    estado.papel = papel;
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

  it('fechar some na hora e grava para a pessoa', async () => {
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Fechar este aviso' }));
    await waitFor(() => expect(faixa()).toBeNull());
    expect(rpc).toHaveBeenCalledWith('fechar_aviso_legal', { p_aviso: 'termos-2026-12-10' });
  });

  it('se a gravação falhar, continua fechada nesta visita', async () => {
    fechar = { error: { code: '500' } };
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: 'Fechar este aviso' }));
    await waitFor(() => expect(faixa()).toBeNull());
  });

  it('resposta estranha do banco vale como sem aviso', () => {
    for (const ruim of [null, undefined, {}, [], [{}], [{ chave: 'x', vale_desde: '09/01/2027' }], [{ chave: 1, vale_desde: '2027-01-09' }]]) {
      expect(lerAvisoLegal(ruim)).toBeNull();
    }
  });
});

describe('as páginas', () => {
  it.each([
    ['Termos de Uso', TermsOfService],
    ['Política de Privacidade', PrivacyPolicy],
  ])('%s mostra a data em que passa a valer', (_nome, Pagina) => {
    render(
      <MemoryRouter>
        <Pagina />
      </MemoryRouter>,
    );
    expect(screen.getByText('Esta versão passa a valer em 09/01/2027')).toBeInTheDocument();
  });
});
