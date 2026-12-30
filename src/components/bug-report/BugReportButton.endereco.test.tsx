/**
 * Checkup 2026-12, S11 passo 2 / lote F: o relato de problema gravava e
 * mandava por email o endereço COMPLETO da página (window.location.href), com
 * o que vem depois do caminho: `?contact=<id>`, `#access_token=...`. Agora vai
 * só o caminho limpo, o mesmo dos registros de erro.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const { insert, invoke } = vi.hoisted(() => ({
  insert: vi.fn().mockResolvedValue({ error: null }),
  invoke: vi.fn().mockResolvedValue({ error: null }),
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (tabela: string) =>
      tabela === 'bug_reports'
        ? { insert }
        : { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { bug_report_enabled: true }, error: null }) }) }) },
    functions: { invoke },
    storage: { from: () => ({}) },
  },
}));
vi.mock('@/contexts/TenantContext', () => ({
  useTenant: () => ({
    tenant: { id: 'aaaaaaaa-0000-4000-8000-000000000002', name: 'Loja Exemplo', kind: 'store' },
    tenantId: 'aaaaaaaa-0000-4000-8000-000000000002',
    profile: { role: 'gestor' },
  }),
}));
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'aaaaaaaa-0000-4000-8000-000000000011', email: 'gestor@exemplo.com.br' } }),
}));

import { BugReportButton } from './BugReportButton';

describe('relato de problema: endereço da página', () => {
  it('grava e manda só o caminho limpo, sem o que vem depois dele', async () => {
    window.history.pushState({}, '', '/dashboard/contacts/aaaaaaaa-0000-4000-8000-000000000041?contact=aaaaaaaa-0000-4000-8000-000000000041#access_token=abc');
    render(
      <QueryClientProvider client={new QueryClient()}>
        <BugReportButton />
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Relatar problema' }));
    fireEvent.change(screen.getByLabelText('Descrição do problema'), {
      target: { value: 'A lista de contatos não carregou depois de filtrar.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Enviar Relato/ }));

    await waitFor(() => expect(invoke).toHaveBeenCalled());
    expect(insert.mock.calls[0]?.[0]?.page_url).toBe('/dashboard/contacts/:id');
    expect(invoke.mock.calls[0]?.[1]?.body?.page_url).toBe('/dashboard/contacts/:id');
    expect(JSON.stringify([insert.mock.calls, invoke.mock.calls])).not.toMatch(/access_token|contact=/);

    window.history.pushState({}, '', '/');
  });
});
