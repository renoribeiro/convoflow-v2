import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';

// Checkup T03: o Superadmin sem Conta escolhida via os cartões carregando
// para sempre e "Nenhum contato com origem no período".

const escopo = vi.hoisted(() => ({ tenantId: null as string | null, todasLojas: false }));
const resumo = vi.hoisted(() => ({ data: undefined, isLoading: false, error: null as unknown }));

vi.mock('@/hooks/useTracking', () => ({
  useEscopoDoRastreamento: () => escopo,
  useRastreamentoResumo: () => resumo,
}));
vi.mock('./TrafficChart', () => ({ TrafficChart: () => null }));
vi.mock('./ConversionFunnel', () => ({ ConversionFunnel: () => null }));
vi.mock('./SourceBreakdown', () => ({ SourceBreakdown: () => null }));
vi.mock('./AnunciosConversas', () => ({ AnunciosConversas: () => null }));

import { TrackingDashboard } from './TrackingDashboard';

const periodo = { de: new Date('2026-12-01T12:00:00Z'), ate: new Date('2026-12-26T12:00:00Z') };

describe('Resumo do Rastreamento sem Conta escolhida', () => {
  beforeEach(() => {
    escopo.tenantId = null;
    resumo.isLoading = false;
    resumo.error = null;
  });

  it('pede para escolher uma Conta e não diz que não há contatos', () => {
    render(<TrackingDashboard periodo={periodo as never} />);
    expect(screen.getByText('Escolha uma Conta')).toBeInTheDocument();
    expect(
      screen.getByText('O Resumo mostra os números de uma Conta ou Loja. Escolha uma no seletor do topo.'),
    ).toBeInTheDocument();
    expect(screen.queryByText('Nenhum contato com origem no período')).toBeNull();
  });

  it('com uma Conta escolhida, não mostra o aviso', () => {
    escopo.tenantId = 'aaaaaaaa-0000-4000-8000-000000000001';
    resumo.isLoading = true;
    render(<TrackingDashboard periodo={periodo as never} />);
    expect(screen.queryByText('Escolha uma Conta')).toBeNull();
  });
});
