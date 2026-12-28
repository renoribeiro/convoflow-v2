import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

/**
 * Sequências quando a leitura falha (checkup 2026-12, lote B): o gancho diz
 * que falhou (a tela mostra o erro em vez de "Nenhuma sequência criada"), e
 * uma releitura que falha não tira da tela a lista da última leitura boa.
 */

const { estado } = vi.hoisted(() => ({
  estado: { falhar: true, toastErro: vi.fn() },
}));

vi.mock('@/integrations/supabase/client', () => {
  const consulta = () => {
    const c: Record<string, unknown> = {};
    c.select = () => c;
    c.eq = () => c;
    c.order = () =>
      Promise.resolve(
        estado.falhar
          ? { data: null, error: { code: '57014', message: 'canceling statement due to statement timeout' } }
          : {
              data: [
                {
                  id: 'aaaaaaaa-0000-4000-8000-000000000040',
                  name: 'Pós-visita',
                  followup_sequence_steps: [],
                  followup_sequence_enrollments: [{ count: 2 }],
                },
              ],
              error: null,
            },
      );
    return c;
  };
  return { supabase: { from: () => consulta() } };
});
vi.mock('@/contexts/TenantContext', () => ({ useTenant: () => ({ tenant: { id: 't' } }) }));
vi.mock('sonner', () => ({ toast: { error: estado.toastErro, success: vi.fn() } }));

import { useFollowupSequences } from './useFollowupSequences';

beforeEach(() => {
  estado.falhar = true;
  estado.toastErro.mockReset();
});

describe('useFollowupSequences: leitura', () => {
  it('primeira leitura falhou: erro, sem lista lida e sem carregando', async () => {
    const { result } = renderHook(() => useFollowupSequences());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.erro).not.toBeNull();
    expect(result.current.carregou).toBe(false);
    expect(estado.toastErro).not.toHaveBeenCalled();
  });

  it('releitura que falha mantém a lista e não volta ao carregando', async () => {
    estado.falhar = false;
    const { result } = renderHook(() => useFollowupSequences());
    await waitFor(() => expect(result.current.sequences).toHaveLength(1));
    estado.falhar = true;
    await act(async () => {
      await result.current.refresh();
    });
    expect(result.current.sequences).toHaveLength(1);
    expect(result.current.carregou).toBe(true);
    expect(result.current.loading).toBe(false);
    expect(result.current.erro).not.toBeNull();
    expect(estado.toastErro).toHaveBeenCalledOnce();
  });
});
