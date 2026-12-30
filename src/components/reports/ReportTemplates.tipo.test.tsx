import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

/**
 * Tipo do modelo de relatório (checkup 2026-12, T17): todo modelo é gravado
 * com type 'dashboard'; o tipo que a pessoa escolheu em "Criar" (Geral,
 * Conversas, Campanhas, Funil de Vendas) está em config.reportType. A lista e
 * a janela "Ver" mostravam "dashboard" e "Painel" para todos.
 */

const MODELO = {
  id: 'aaaaaaaa-0000-4000-8000-000000000011',
  name: 'Funil do mês',
  description: 'Modelo inventado',
  category: 'sales',
  type: 'dashboard',
  config: { reportType: 'funnel', format: 'html', metrics: [] },
  is_public: false,
  created_at: '2026-12-01T12:00:00.000Z',
  updated_at: '2026-12-01T12:00:00.000Z',
};

vi.mock('@/hooks/useReports', () => ({
  useReportTemplates: () => ({ data: [MODELO], isLoading: false, error: null }),
  useDeleteReportTemplate: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/contexts/TenantContext', () => ({
  useTenant: () => ({ tenant: { id: 't1' }, loading: false }),
  useCan: () => true,
}));
vi.mock('./NewReportModal', () => ({ NewReportModal: () => null }));
vi.mock('./DeleteConfirmationModal', () => ({ DeleteConfirmationModal: () => null }));

import { ReportTemplates } from './ReportTemplates';
import { ViewTemplateModal } from './ViewTemplateModal';
import { nomeDoTipoDoModelo } from '@/lib/reports/tiposDeRelatorio';

describe('tipo do modelo de relatório', () => {
  it('a lista mostra o tipo escolhido, não "dashboard"', () => {
    render(<ReportTemplates onCriar={vi.fn()} />);
    expect(screen.getByText('Funil de Vendas')).toBeInTheDocument();
    expect(screen.queryByText('dashboard')).toBeNull();
  });

  it('a janela "Ver" mostra o mesmo tipo, não "Painel"', () => {
    render(<ViewTemplateModal isOpen onClose={vi.fn()} template={MODELO} />);
    expect(screen.getByText('Funil de Vendas')).toBeInTheDocument();
    expect(screen.queryByText('Painel')).toBeNull();
  });

  it('modelo sem tipo guardado é Geral, como o "Gerar" já trata', () => {
    expect(nomeDoTipoDoModelo({})).toBe('Geral');
    expect(nomeDoTipoDoModelo(null)).toBe('Geral');
    expect(nomeDoTipoDoModelo({ reportType: 'conversations' })).toBe('Conversas');
  });
});
