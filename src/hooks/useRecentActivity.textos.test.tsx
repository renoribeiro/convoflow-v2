/**
 * Atividades recentes do Dashboard (checkup 2026-12, C36.2): contato novo não
 * "foi adicionado ao funil" e não sai como "null" sem nome; chatbot editado
 * não é "Automação ativada".
 */
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const DADOS: Record<string, unknown[]> = {
  messages: [],
  mass_message_campaigns: [],
  contacts: [
    { id: 'c1', name: null, phone: '5585999990201', channel: 'whatsapp', created_at: '2026-12-29T10:00:00.000Z' },
    { id: 'c2', name: 'Cliente Exemplo', phone: '5511999999999', channel: 'whatsapp', created_at: '2026-12-29T09:00:00.000Z' },
  ],
  chatbots: [
    { id: 'b1', name: 'Bot de teste', is_active: true, created_at: '2026-12-01T10:00:00.000Z', updated_at: '2026-12-29T08:00:00.000Z' },
  ],
};

vi.mock('./useSupabaseQuery', () => ({
  useSupabaseQuery: ({ table }: { table: string }) => ({
    data: DADOS[table] ?? [],
    isLoading: false,
    error: null,
    refetch: vi.fn(),
    isFetching: false,
  }),
}));

vi.mock('@/contexts/TenantContext', () => ({
  useTenant: () => ({ tenant: { id: 'aaaaaaaa-0000-4000-8000-000000000001' } }),
}));

import { useRecentActivity } from './useRecentActivity';

describe('textos das atividades recentes', () => {
  it('contato novo entra nos contatos, sem "null" e sem falar de funil', () => {
    const { result } = renderHook(() => useRecentActivity(10));
    const contatos = result.current.activities.filter((a) => a.type === 'contact');
    expect(contatos.map((a) => a.title)).toEqual(['Novo contato', 'Novo contato']);
    expect(contatos.map((a) => a.description)).toEqual([
      '5585999990201 entrou nos contatos',
      'Cliente Exemplo (5511999999999) entrou nos contatos',
    ]);
    for (const a of contatos) {
      expect(a.description).not.toContain('null');
      expect(a.description).not.toContain('funil');
    }
  });

  it('chatbot mudado é "Chatbot atualizado", com a situação dele', () => {
    const { result } = renderHook(() => useRecentActivity(10));
    const bot = result.current.activities.find((a) => a.type === 'automation');
    expect(bot?.title).toBe('Chatbot atualizado');
    expect(bot?.description).toBe('Bot de teste (ativo)');
  });
});
