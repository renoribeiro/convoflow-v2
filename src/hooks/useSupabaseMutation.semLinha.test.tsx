import React from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/**
 * Checkup C20: o Gerente "excluía" um contato de Loja, aparecia "Contato
 * excluído com sucesso!" e o contato continuava lá. O DELETE que a regra de
 * acesso barra não dá erro: só não apaga. O apagar genérico passa a contar as
 * linhas apagadas (count, sem ler a linha de volta) e avisa quando foi zero.
 */

const { estado } = vi.hoisted(() => ({
  estado: {
    apagadas: 0 as number | null,
    pediuContagem: undefined as unknown,
    leuDeVolta: false,
    toast: vi.fn(),
  },
}));

function consulta() {
  const c: Record<string, unknown> = {};
  c.delete = (opcoes?: unknown) => {
    estado.pediuContagem = opcoes;
    return c;
  };
  c.eq = () => c;
  c.select = () => {
    estado.leuDeVolta = true;
    return c;
  };
  c.then = (ok: (r: unknown) => unknown) => ok({ data: null, error: null, count: estado.apagadas });
  return c;
}

vi.mock('@/integrations/supabase/client', () => ({ supabase: { from: () => consulta() } }));
vi.mock('@/contexts/TenantContext', () => ({ useTenant: () => ({ tenant: { id: 'aaaaaaaa-0000-4000-8000-000000000002' } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: estado.toast }) }));

import { useSupabaseMutation, SEM_LINHA_PADRAO } from './useSupabaseMutation';

const FRASE_DO_CONTATO = 'Você não tem permissão para excluir este contato. Peça ao Gestor da Loja.';

const embrulho = ({ children }: { children: React.ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>{children}</QueryClientProvider>
);

const filtro = { data: {}, options: { filter: { column: 'id', operator: 'eq' as const, value: 'x' } } };

beforeEach(() => {
  estado.toast.mockReset();
  estado.apagadas = 0;
  estado.pediuContagem = undefined;
  estado.leuDeVolta = false;
});

describe('apagar genérico sem linha apagada', () => {
  it('contato do Gerente numa Loja: erro com a frase do contato, nunca sucesso', async () => {
    const onSuccess = vi.fn();
    const { result } = renderHook(
      () =>
        useSupabaseMutation({
          table: 'contacts',
          operation: 'delete',
          successMessage: 'Contato excluído com sucesso!',
          errorMessage: 'Não foi possível excluir o contato. Tente de novo em instantes.',
          semLinhaMessage: FRASE_DO_CONTATO,
          onSuccess,
        }),
      { wrapper: embrulho },
    );
    await act(async () => {
      await result.current.mutateAsync(filtro).catch(() => {});
    });
    expect(onSuccess).not.toHaveBeenCalled();
    expect(estado.toast).toHaveBeenCalledTimes(1);
    const aviso = estado.toast.mock.calls[0]![0];
    expect(aviso.variant).toBe('destructive');
    expect(aviso.description).toBe(FRASE_DO_CONTATO);
    expect(aviso.title).not.toMatch(/sucesso/);
  });

  it('conta as linhas pelo próprio DELETE, sem ler a linha de volta', async () => {
    estado.apagadas = 1;
    const { result } = renderHook(
      () => useSupabaseMutation({ table: 'contacts', operation: 'delete', successMessage: 'Contato excluído com sucesso!' }),
      { wrapper: embrulho },
    );
    await act(async () => {
      await result.current.mutateAsync(filtro);
    });
    expect(estado.pediuContagem).toEqual({ count: 'exact' });
    expect(estado.leuDeVolta).toBe(false);
    expect(estado.toast.mock.calls[0]![0].title).toBe('Contato excluído com sucesso!');
  });

  it('sem frase própria, usa a frase neutra', async () => {
    const { result } = renderHook(() => useSupabaseMutation({ table: 'automation_flows', operation: 'delete' }), {
      wrapper: embrulho,
    });
    await act(async () => {
      await result.current.mutateAsync(filtro).catch(() => {});
    });
    expect(estado.toast.mock.calls[0]![0].description).toBe(SEM_LINHA_PADRAO);
  });

  it('contagem ausente (resposta sem o número) não vira erro', async () => {
    estado.apagadas = null;
    const { result } = renderHook(
      () => useSupabaseMutation({ table: 'funnel_stages', operation: 'delete', successMessage: 'ok' }),
      { wrapper: embrulho },
    );
    await act(async () => {
      await result.current.mutateAsync(filtro);
    });
    expect(estado.toast.mock.calls[0]![0].title).toBe('ok');
  });

  it('as três telas que usam este apagar têm frase própria', () => {
    const ler = (p: string) => readFileSync(resolve(__dirname, '..', p), 'utf8');
    expect(ler('components/contacts/ContactsTable.tsx')).toContain(`semLinhaMessage: '${FRASE_DO_CONTATO}'`);
    expect(ler('components/funnel/StageConfigModal.tsx')).toMatch(/semLinhaMessage: 'Nada foi apagado: esta etapa/);
    expect(ler('pages/Automation.tsx')).toMatch(/semLinhaMessage: 'Nada foi excluído: esta automação/);
  });
});
