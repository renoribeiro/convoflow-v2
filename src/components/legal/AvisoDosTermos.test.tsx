/**
 * A faixa do aviso dos Termos: quem pergunta ao banco, o que diz, dois avisos
 * ao mesmo tempo (ordem, um por vez no celular), fechar cada aviso sem marcar o
 * outro (gravado por pessoa e por aviso) e o aviso que este site não conhece.
 *
 * O "um por vez no celular" é CSS (hidden md:flex): aqui se confere a classe;
 * no navegador, e2e/avisoLegal.spec.ts confere o que aparece a 390 e a 1440 px.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
import { lerAvisosLegais } from '@/hooks/useAvisoLegal';

// Os dois avisos de verdade (src/lib/legal/avisoDosTermos.ts).
const DEZ = { chave: 'termos-2026-12-10', vale_desde: '2027-01-09' };
const VINTE_NOVE = { chave: 'termos-2026-12-29', vale_desde: '2027-01-28' };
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
const linhas = () => Array.from(faixa()?.querySelectorAll<HTMLElement>('[data-aviso]') ?? []);
const linha = (chave: string) => linhas().find((l) => l.dataset.aviso === chave);
/** No celular (abaixo de 768 px) a linha some; no computador aparece. */
const soNoComputador = (el: HTMLElement | undefined) =>
  !!el && el.classList.contains('hidden') && el.classList.contains('md:flex');
const fechamentos = () => rpc.mock.calls.filter(([nome]) => nome === 'fechar_aviso_legal').map(([, a]) => a.p_aviso);

beforeEach(() => {
  estado.papel = 'gerente';
  estado.userId = 'aaaaaaaa-0000-4000-8000-000000000001';
  aberto = [DEZ];
  fechar = { error: null };
  rpc.mockReset();
  rpc.mockImplementation(async (nome: string) =>
    nome === 'aviso_legal_atual' ? { data: aberto, error: null } : { data: null, ...fechar },
  );
});

describe('um aviso', () => {
  it.each(['gerente', 'gestor'])('%s vê a mensagem de 10/12, a data e os links para a versão anunciada', async (papel) => {
    estado.papel = papel;
    abrir();
    await waitFor(() => expect(faixa()).toBeInTheDocument());
    expect(faixa()).toHaveTextContent('Atualizamos os Termos de Uso e a Política de Privacidade');
    expect(faixa()).toHaveTextContent('As novas versões passam a valer em 09/01/2027.');
    expect(screen.getByRole('link', { name: 'Ler os Termos de Uso que valem a partir de 09/01/2027' })).toHaveAttribute(
      'href',
      '/terms-of-service?versao=2026-12-10',
    );
    expect(
      screen.getByRole('link', { name: 'Ler a Política de Privacidade que vale a partir de 09/01/2027' }),
    ).toHaveAttribute('href', '/privacy-policy?versao=2026-12-10');
    // Sozinho, aparece também no celular.
    expect(soNoComputador(linha('termos-2026-12-10'))).toBe(false);
  });

  it('o de 29/12 traz o texto curto e "Valem a partir de 28/01/2027."', async () => {
    aberto = [VINTE_NOVE];
    abrir();
    await waitFor(() => expect(faixa()).toBeInTheDocument());
    expect(faixa()).toHaveTextContent(
      'Atualizamos de novo os Termos de Uso e a Política de Privacidade do ConvoFlow: boleto, cancelamento com ' +
        'mensalidade em atraso, lojas adicionais, cobrança da Meta, Instagram, serviços que recebem dados e ' +
        'mensagens guardadas na conexão por QR Code. Valem a partir de 28/01/2027.',
    );
    expect(faixa()).not.toHaveTextContent('passam a valer');
  });

  it('links curtos no celular e longos no computador, com o mesmo nome para o leitor de tela', async () => {
    aberto = [VINTE_NOVE];
    abrir();
    const termos = await screen.findByRole('link', { name: 'Ler os Termos de Uso que valem a partir de 28/01/2027' });
    const politica = screen.getByRole('link', { name: 'Ler a Política de Privacidade que vale a partir de 28/01/2027' });
    expect(termos).toHaveAttribute('href', '/terms-of-service?versao=2026-12-29');
    expect(politica).toHaveAttribute('href', '/privacy-policy?versao=2026-12-29');
    expect(within(termos).getByText('Termos')).toHaveClass('md:hidden');
    expect(within(termos).getByText('Ler os Termos de Uso')).toHaveClass('hidden', 'md:inline');
    expect(within(politica).getByText('Política')).toHaveClass('md:hidden');
    expect(within(politica).getByText('Ler a Política de Privacidade')).toHaveClass('hidden', 'md:inline');
    // O texto que se vê está dentro do nome (WCAG 2.5.3) e os dois ficam lado a lado.
    expect(termos.parentElement).toBe(politica.parentElement);
    expect(termos.parentElement).toHaveClass('flex');
  });
});

describe('os três cargos', () => {
  it.each(['gerente', 'gestor'])('%s recebe os dois avisos', async (papel) => {
    estado.papel = papel;
    aberto = [DEZ, VINTE_NOVE];
    abrir();
    await waitFor(() => expect(linhas()).toHaveLength(2));
  });

  it('atendente pergunta ao banco e vê só o de 29/12 (o de 10/12 não é para ele)', async () => {
    estado.papel = 'atendente';
    aberto = [VINTE_NOVE];
    abrir();
    await waitFor(() => expect(faixa()).toBeInTheDocument());
    expect(rpc).toHaveBeenCalledWith('aviso_legal_atual');
    expect(linhas().map((l) => l.dataset.aviso)).toEqual(['termos-2026-12-29']);
    expect(soNoComputador(linha('termos-2026-12-29'))).toBe(false);
  });

  it('superadmin não vê, e nem pergunta ao banco', async () => {
    estado.papel = 'superadmin';
    abrir();
    await new Promise((r) => setTimeout(r, 20));
    expect(faixa()).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe('dois avisos ao mesmo tempo', () => {
  beforeEach(() => {
    aberto = [DEZ, VINTE_NOVE];
  });

  it('no computador, os dois, do mais antigo para o mais novo, cada um com os seus links', async () => {
    abrir();
    await waitFor(() => expect(linhas()).toHaveLength(2));
    expect(linhas().map((l) => l.dataset.aviso)).toEqual(['termos-2026-12-10', 'termos-2026-12-29']);
    const termos = screen.getAllByRole('link', { name: /^Ler os Termos de Uso/ }).map((l) => l.getAttribute('href'));
    expect(termos).toEqual(['/terms-of-service?versao=2026-12-10', '/terms-of-service?versao=2026-12-29']);
    expect(screen.getAllByRole('button', { name: /^Fechar o aviso/ })).toHaveLength(2);
  });

  it('no celular, um por vez: o mais novo; o de 10/12 espera', async () => {
    abrir();
    await waitFor(() => expect(linhas()).toHaveLength(2));
    expect(soNoComputador(linha('termos-2026-12-29'))).toBe(false);
    expect(soNoComputador(linha('termos-2026-12-10'))).toBe(true);
  });

  it('a ordem vem das datas, mesmo se o banco mandar fora de ordem', async () => {
    aberto = [VINTE_NOVE, DEZ];
    abrir();
    await waitFor(() => expect(linhas()).toHaveLength(2));
    expect(linhas().map((l) => l.dataset.aviso)).toEqual(['termos-2026-12-10', 'termos-2026-12-29']);
    expect(soNoComputador(linha('termos-2026-12-10'))).toBe(true);
  });

  it('fechar o de 29/12 grava só ele, e o de 10/12 passa a aparecer no celular', async () => {
    abrir();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Fechar o aviso das versões que valem a partir de 28/01/2027' }),
    );
    await waitFor(() => expect(linhas().map((l) => l.dataset.aviso)).toEqual(['termos-2026-12-10']));
    expect(soNoComputador(linha('termos-2026-12-10'))).toBe(false);
    await waitFor(() => expect(fechamentos()).toEqual(['termos-2026-12-29']));
  });

  it('fechar o de 10/12 (no computador) grava só ele, e o de 29/12 continua', async () => {
    abrir();
    fireEvent.click(
      await screen.findByRole('button', { name: 'Fechar o aviso das versões que valem a partir de 09/01/2027' }),
    );
    await waitFor(() => expect(linhas().map((l) => l.dataset.aviso)).toEqual(['termos-2026-12-29']));
    await waitFor(() => expect(fechamentos()).toEqual(['termos-2026-12-10']));
  });

  it('fechar os dois, um depois do outro, grava cada um uma vez e a faixa some', async () => {
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: /a partir de 28\/01\/2027$/ }));
    fireEvent.click(await screen.findByRole('button', { name: /a partir de 09\/01\/2027$/ }));
    await waitFor(() => expect(faixa()).toBeNull());
    await waitFor(() => expect(fechamentos()).toEqual(['termos-2026-12-29', 'termos-2026-12-10']));
  });

  it('se a gravação falhar, o aviso fechado continua fechado nesta visita, e o outro aberto', async () => {
    fechar = { error: { code: '500' } };
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: /a partir de 28\/01\/2027$/ }));
    await waitFor(() => expect(linhas().map((l) => l.dataset.aviso)).toEqual(['termos-2026-12-10']));
  });
});

describe('o que não aparece', () => {
  it('já fechou, ou a data passou (o banco devolve vazio)', async () => {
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
    expect(lerAvisosLegais([DEZ, DEZ, null, VINTE_NOVE])).toEqual([
      { chave: 'termos-2026-12-10', valeDesde: '2027-01-09' },
      { chave: 'termos-2026-12-29', valeDesde: '2027-01-28' },
    ]);
  });
});
