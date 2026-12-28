import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { lerResumo } from '@/lib/rastreamento/resumo';

// Checkup 2026-12, lote C: nada no sistema marca um contato como venda, então
// Conversões, Receita e Taxa de conversão ficavam sempre em zero. Saem da tela
// (os dados do banco continuam), e "Total de contatos" ganha o nome do que
// ele conta de verdade.

const escopo = vi.hoisted(() => ({ tenantId: 'aaaaaaaa-0000-4000-8000-000000000001', todasLojas: true }));
const resumo = vi.hoisted(() => ({ data: undefined as unknown, isLoading: false, error: null as unknown }));

vi.mock('@/hooks/useTracking', () => ({
  useEscopoDoRastreamento: () => escopo,
  useRastreamentoResumo: () => resumo,
}));
vi.mock('./AnunciosConversas', () => ({ AnunciosConversas: () => null }));
vi.mock('./SourceBreakdown', () => ({ SourceBreakdown: () => null }));

import { TrackingDashboard } from './TrackingDashboard';

const CONTA = 'aaaaaaaa-0000-4000-8000-000000000001';
const LOJA = 'aaaaaaaa-0000-4000-8000-000000000002';

resumo.data = lerResumo({
  todas_lojas: true,
  lojas: [
    { id: CONTA, nome: 'Conta Exemplo', tipo: 'account' },
    { id: LOJA, nome: 'Loja Exemplo', tipo: 'store' },
  ],
  totais: { contatos: 12, conversoes: 0, receita: 0, conversas_anuncio: 5, novos: 4, voltaram: 1 },
  anterior: { contatos: 6, conversoes: 0, receita: 0, conversas_anuncio: 2, novos: 2, voltaram: 0 },
  por_dia: [{ dia: '2026-12-01', contatos: 12, conversoes: 0, conversas_anuncio: 5, novos: 4, voltaram: 1 }],
  por_loja: [{ tenant_id: LOJA, contatos: 12, conversoes: 0, receita: 0, conversas_anuncio: 5, novos: 4, voltaram: 1 }],
  por_fonte: [{ tenant_id: LOJA, fonte_id: null, fonte: 'Anúncio A', tipo: 'facebook', contatos: 7, conversoes: 0, receita: 0 }],
});

const periodo = { de: '2026-12-01', ate: '2026-12-26', rapido: 'custom' };

describe('Resumo do Rastreamento sem números de venda', () => {
  it('não mostra Conversões, Receita nem Taxa de conversão', () => {
    render(<TrackingDashboard periodo={periodo as never} />);
    expect(screen.queryByText('Conversões')).toBeNull();
    expect(screen.queryByText('Receita gerada')).toBeNull();
    expect(screen.queryByText('Taxa de conversão')).toBeNull();
    expect(screen.queryByText('Funil de Conversão')).toBeNull();
    expect(screen.queryByText(/conversões/)).toBeNull();
    expect(screen.queryByText(/R\$/)).toBeNull();
  });

  it('o cartão de contatos se chama "Contatos com origem rastreada"', () => {
    render(<TrackingDashboard periodo={periodo as never} />);
    expect(screen.getByText('Contatos com origem rastreada')).toBeInTheDocument();
    expect(screen.queryByText('Total de contatos')).toBeNull();
  });

  it('a tabela por Loja não tem a coluna Conversões', () => {
    render(<TrackingDashboard periodo={periodo as never} />);
    const quadro = screen.getByTestId('quadro-por-loja');
    expect(within(quadro).queryByText('Conversões')).toBeNull();
    expect(within(quadro).getAllByText('Contatos').length).toBeGreaterThan(0);
  });

  it('cada fonte mostra quantos contatos trouxe, sem porcentagem de conversão', () => {
    render(<TrackingDashboard periodo={periodo as never} />);
    expect(screen.getByTestId('contatos-da-fonte')).toHaveTextContent('7 contatos');
    expect(screen.queryByText('0%')).toBeNull();
  });

  it('o gráfico por dia fala só de contatos e conversas de anúncio', () => {
    render(<TrackingDashboard periodo={periodo as never} />);
    expect(screen.getByText('Contatos e conversas de anúncio por dia')).toBeInTheDocument();
  });
});
