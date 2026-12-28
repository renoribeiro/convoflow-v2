/**
 * Passo 2, "O que ele sabe": a aba "Site" (ler, ler de novo, o contador, o
 * endereço errado), as páginas do site juntas na lista e o limite de 200
 * páginas. E o passo 5, "Follow up": o que a tela avisa.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AgenteIa } from '@/hooks/useAgentesIa';

const servidor = vi.hoisted(() => ({
  itens: [] as unknown[],
  site: null as unknown,
  sequencias: [] as unknown[],
  colunas: [] as string[],
  invoke: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: { invoke: servidor.invoke },
    from: (tabela: string) => {
      const q = {
        select: (c: string) => {
          if (tabela === 'agentes_ia_conhecimento') servidor.colunas.push(c);
          return q;
        },
        eq: () => q,
        order: async () => ({ data: tabela === 'agentes_ia_conhecimento' ? servidor.itens : servidor.sequencias, error: null }),
        maybeSingle: async () => ({ data: servidor.site, error: null }),
      };
      return q;
    },
  },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { PassoFollowup } from './PassoFollowup';
import { PassoSabe } from './PassoSabe';

const AGENTE = 'aaaaaaaa-0000-4000-8000-000000000301';
const LOJA = 'aaaaaaaa-0000-4000-8000-000000000302';
const item = (tipo: string, mudar: Record<string, unknown> = {}) => ({
  id: `${tipo}${Math.random()}`, agente_id: AGENTE, tenant_id: LOJA, tipo, titulo: null, inicio: 'Abrimos às 9h.', caracteres: 3000,
  arquivo_nome: null, arquivo_tipo: null, pagina_url: null, created_at: '2026-12-09T12:00:00Z', ...mudar,
});
const comQuery = (ui: React.ReactNode) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
const montar = (podeEditar = true, site: string | null = null) =>
  comQuery(<PassoSabe agenteId={AGENTE} tenantId={LOJA} site={site} podeEditar={podeEditar} />);
const abrirSite = async () => userEvent.click(screen.getByRole('tab', { name: 'Site' }));

beforeEach(() => {
  vi.clearAllMocks();
  servidor.itens = [];
  servidor.site = null;
  servidor.sequencias = [];
  servidor.colunas = [];
  servidor.invoke.mockResolvedValue({ data: { ok: true, limite: 50 }, error: null });
});

describe('o site da Loja', () => {
  it('lê o endereço escrito, limpo, pela função do servidor', async () => {
    montar(true, 'loja.example');
    await abrirSite();
    const campo = screen.getByLabelText('Endereço do site');
    expect(campo).toHaveValue('loja.example');
    fireEvent.change(campo, { target: { value: 'https://www.Outra.example/produtos?x=1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Ler o site' }));
    await waitFor(() => expect(servidor.invoke).toHaveBeenCalledWith('agentes-ia-site', { body: { acao: 'ler', agente_id: AGENTE, endereco: 'outra.example' } }));
  });

  it('endereço errado: diz na tela e não chama o servidor', async () => {
    montar();
    await abrirSite();
    for (const ruim of ['', 'minha loja', 'loja']) {
      fireEvent.change(screen.getByLabelText('Endereço do site'), { target: { value: ruim } });
      fireEvent.click(screen.getByRole('button', { name: 'Ler o site' }));
      expect(screen.getByText('Escreva só o endereço do site, como exemplo.com.br.')).toBeInTheDocument();
    }
    expect(servidor.invoke).not.toHaveBeenCalled();
  });

  it('lendo: o contador aparece e o botão espera', async () => {
    servidor.site = { agente_id: AGENTE, endereco: 'loja.example', estado: 'lendo', paginas_lidas: 12, limite_paginas: 50, aviso: null, terminado_em: null, updated_at: new Date().toISOString() };
    montar();
    await abrirSite();
    expect(await screen.findByTestId('contador-do-site')).toHaveTextContent('12 de 50 páginas lidas');
    expect(screen.getByRole('button', { name: 'Lendo o site…' })).toBeDisabled();
  });

  it('terminou: "Ler de novo", com o aviso do que faltou', async () => {
    servidor.site = { agente_id: AGENTE, endereco: 'loja.example', estado: 'pronto', paginas_lidas: 50, limite_paginas: 50, aviso: 'O site tem mais páginas. Paramos no limite.', terminado_em: '2026-12-09T12:00:00Z', updated_at: '2026-12-09T12:00:00Z' };
    montar();
    await abrirSite();
    expect(await screen.findByTestId('contador-do-site')).toHaveTextContent('50 de 50 páginas lidas');
    expect(screen.getByText('O site tem mais páginas. Paramos no limite.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ler de novo' }));
    await waitFor(() => expect(servidor.invoke).toHaveBeenCalledWith('agentes-ia-site', { body: { acao: 'ler', agente_id: AGENTE, endereco: 'loja.example' } }));
  });

  it('as páginas entram juntas na lista, e saem juntas', async () => {
    servidor.itens = [
      item('texto'),
      item('site', { titulo: 'Início', pagina_url: 'https://www.loja.example/' }),
      item('site', { titulo: 'Sobre', pagina_url: 'https://www.loja.example/sobre', caracteres: 4000 }),
    ];
    montar();
    const lista = await screen.findByRole('list');
    expect(within(lista).getAllByRole('listitem')).toHaveLength(2);
    expect(within(lista).getByText('Site loja.example')).toBeInTheDocument();
    expect(within(lista).getByText(/2 páginas do site/)).toBeInTheDocument();
    expect(screen.getByTestId('contador-de-paginas')).toHaveTextContent('4 de 200 páginas usadas');
    fireEvent.click(screen.getByRole('button', { name: 'Remover Site loja.example' }));
    await waitFor(() => expect(servidor.invoke).toHaveBeenCalledWith('agentes-ia-site', { body: { acao: 'apagar', agente_id: AGENTE } }));
  });

  it('o Atendente vê, sem as abas e sem remover', async () => {
    servidor.itens = [item('site', { pagina_url: 'https://loja.example/' })];
    montar(false);
    expect(await screen.findByText('Site loja.example')).toBeInTheDocument();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByRole('button', { name: /Remover/ })).toBeNull();
  });
});

describe('muito conteúdo', () => {
  it('acima de 30 páginas, explica que ele lê só as partes do assunto', async () => {
    servidor.itens = [item('texto', { caracteres: 90_000 })];
    const { unmount } = montar();
    expect(await screen.findByText('30 de 200 páginas usadas')).toBeInTheDocument();
    expect(screen.queryByText(/lê só as partes/)).toBeNull();
    unmount();
    servidor.itens = [item('texto', { caracteres: 90_001 })];
    montar();
    expect(await screen.findByText(/lê só as partes que falam do assunto/)).toBeInTheDocument();
  });

  it('a lista não baixa o texto inteiro', async () => {
    montar();
    await waitFor(() => expect(servidor.colunas.length).toBeGreaterThan(0));
    for (const c of servidor.colunas) {
      expect(c).not.toContain('*');
      expect(c).not.toContain('conteudo');
    }
  });
});

describe('Follow up', () => {
  const agente = (mudar: Partial<AgenteIa> = {}) =>
    ({ id: AGENTE, tenant_id: LOJA, followup_ligado: true, followup_sequencia_id: null, modo_sugestao: false, ...mudar }) as unknown as AgenteIa;
  const passo = (mudar: Partial<AgenteIa> = {}) => comQuery(<PassoFollowup agente={agente(mudar)} podeEditar salvando={false} onSalvar={vi.fn()} />);

  it('ligado: diz o horário e a regra do número oficial', () => {
    passo();
    expect(screen.getByText(/das 8h às 20h/)).toBeInTheDocument();
    expect(screen.getByText(/só sai template aprovado pela Meta/)).toBeInTheDocument();
    expect(screen.queryByText(/modo sugestão/)).toBeNull();
    expect(screen.queryByText(/ainda não/i)).toBeNull();
  });

  it('em modo sugestão, avisa que não vale', () => {
    passo({ modo_sugestao: true });
    expect(screen.getByText(/O agente está em modo sugestão/)).toBeInTheDocument();
  });

  it('desligado: sem avisos', () => {
    passo({ followup_ligado: false, modo_sugestao: true });
    expect(screen.queryByText(/modo sugestão/)).toBeNull();
    expect(screen.queryByText(/das 8h às 20h/)).toBeNull();
  });
});

describe('o que foi escrito e não adicionado (C17)', () => {
  it('avisa o painel enquanto há texto no campo, e para de avisar quando ele fica vazio', async () => {
    const onAlterado = vi.fn();
    comQuery(<PassoSabe agenteId={AGENTE} tenantId={LOJA} site={null} podeEditar onAlterado={onAlterado} />);
    const campo = await screen.findByLabelText('O que o agente precisa saber');
    expect(onAlterado).toHaveBeenLastCalledWith(false);
    fireEvent.change(campo, { target: { value: 'Abrimos às 9h.' } });
    await waitFor(() => expect(onAlterado).toHaveBeenLastCalledWith(true));
    fireEvent.change(campo, { target: { value: '' } });
    await waitFor(() => expect(onAlterado).toHaveBeenLastCalledWith(false));
  });
});
