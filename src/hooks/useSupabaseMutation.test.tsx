/**
 * Item 3 da lista de decisões da faxina: chaves nos `case 'insert'` e
 * `case 'upsert'` (lint no-case-declarations). Este teste fixa o que as duas
 * operações gravam, e passa igual antes e depois das chaves.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const chamadas = vi.hoisted(() => [] as Array<{ tabela: string; metodo: string; args: unknown[] }>);

vi.mock('@/integrations/supabase/client', () => {
  const builder = (tabela: string) => {
    const b: Record<string, unknown> = {};
    for (const m of ['insert', 'upsert', 'update', 'delete', 'select', 'eq', 'in']) {
      b[m] = (...args: unknown[]) => {
        chamadas.push({ tabela, metodo: m, args });
        return b;
      };
    }
    b.then = (resolve: (v: unknown) => void) => resolve({ data: [{ id: 'linha-1' }], error: null });
    return b;
  };
  return { supabase: { from: (tabela: string) => builder(tabela) } };
});
vi.mock('@/contexts/TenantContext', () => ({ useTenant: () => ({ tenant: { id: 'loja-1' } }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() } }));

import { useSupabaseMutation } from './useSupabaseMutation';

const rodar = async (
  table: string,
  operation: 'insert' | 'upsert' | 'update' | 'delete',
  data: unknown,
  options?: { filter: { column: string; operator: 'eq'; value: unknown } },
) => {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  const { result } = renderHook(() => useSupabaseMutation({ table, operation }), { wrapper });
  act(() => result.current.mutate({ data, options }));
  await waitFor(() => expect(result.current.isSuccess).toBe(true));
  return result.current.data;
};

const argsDe = (metodo: string) => chamadas.find((c) => c.metodo === metodo)?.args;

describe('useSupabaseMutation: insert e upsert gravam o mesmo de sempre', () => {
  beforeEach(() => {
    chamadas.length = 0;
  });

  it('insert de um objeto ganha o tenant_id da Loja', async () => {
    const r = await rodar('tags', 'insert', { name: 'Quente' });
    expect(argsDe('insert')).toEqual([{ name: 'Quente', tenant_id: 'loja-1' }]);
    expect(r).toEqual([{ id: 'linha-1' }]);
  });

  it('insert de lista: cada item ganha o tenant_id', async () => {
    await rodar('tags', 'insert', [{ name: 'A' }, { name: 'B' }]);
    expect(argsDe('insert')).toEqual([[{ name: 'A', tenant_id: 'loja-1' }, { name: 'B', tenant_id: 'loja-1' }]]);
  });

  it.each(['profiles', 'tenants', 'affiliates'])('insert em %s vai como veio', async (tabela) => {
    await rodar(tabela, 'insert', { name: 'X' });
    expect(argsDe('insert')).toEqual([{ name: 'X' }]);
  });

  it('upsert de um objeto ganha o tenant_id da Loja', async () => {
    await rodar('tags', 'upsert', { id: 't1', name: 'Frio' });
    expect(argsDe('upsert')).toEqual([{ id: 't1', name: 'Frio', tenant_id: 'loja-1' }]);
  });

  it('upsert de lista: cada item ganha o tenant_id', async () => {
    await rodar('tags', 'upsert', [{ id: 't1' }, { id: 't2' }]);
    expect(argsDe('upsert')).toEqual([[{ id: 't1', tenant_id: 'loja-1' }, { id: 't2', tenant_id: 'loja-1' }]]);
  });

  it.each(['profiles', 'tenants', 'affiliates'])('upsert em %s vai como veio', async (tabela) => {
    await rodar(tabela, 'upsert', { id: 'x' });
    expect(argsDe('upsert')).toEqual([{ id: 'x' }]);
  });

  it('update e delete continuam sem tenant_id no corpo, com o filtro', async () => {
    await rodar('tags', 'update', { name: 'Novo' }, { filter: { column: 'id', operator: 'eq', value: 't1' } });
    expect(argsDe('update')).toEqual([{ name: 'Novo' }]);
    expect(argsDe('eq')).toEqual(['id', 't1']);
    chamadas.length = 0;
    await rodar('tags', 'delete', undefined, { filter: { column: 'id', operator: 'eq', value: 't2' } });
    // Desde o lote A (C20): o delete pede a contagem, para não dizer "excluído" quando nada saiu.
    expect(argsDe('delete')).toEqual([{ count: 'exact' }]);
    expect(argsDe('eq')).toEqual(['id', 't2']);
  });
});
