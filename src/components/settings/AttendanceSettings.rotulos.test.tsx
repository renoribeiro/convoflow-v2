import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';

/**
 * Níveis de atendimento sem nome de cor (checkup 2026-12, C36.9): o rótulo
 * dizia "Atrasada (laranja)", mas o ponto de Atrasada é vermelho, igual ao de
 * Crítica. O ponto colorido já aparece ao lado; o rótulo é só o nome do nível.
 */

// Objetos fixos: um objeto novo a cada render reabriria o useEffect da tela sem fim.
const { TENANT, SLA } = vi.hoisted(() => ({
  TENANT: { tenant: { id: 'aaaaaaaa-0000-4000-8000-000000000002', settings: {} }, updateTenantSettings: () => {} },
  SLA: { enabled: true, thresholds: { atencao: 2, atrasada: 8, critica: 24 }, isLoading: false },
}));

vi.mock('@/contexts/TenantContext', () => ({
  useTenant: () => TENANT,
  useCan: () => true,
}));
vi.mock('@/hooks/useSlaConfig', () => ({
  useSlaConfig: () => SLA,
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { AttendanceSettings } from './AttendanceSettings';

describe('rótulos dos níveis de atendimento', () => {
  it('Atenção, Atrasada e Crítica, sem nome de cor', () => {
    render(
      <TooltipProvider>
        <AttendanceSettings />
      </TooltipProvider>,
    );
    for (const nivel of ['Atenção', 'Atrasada', 'Crítica']) {
      expect(screen.getAllByText(nivel).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText(/amarelo|laranja|vermelho/)).toBeNull();
  });
});
