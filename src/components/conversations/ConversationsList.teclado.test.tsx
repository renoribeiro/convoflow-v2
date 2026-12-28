/**
 * Lista de Conversas pelo teclado e pelo leitor de tela (checkup item 8,
 * lote 1). Antes cada item era uma div com clique: o Tab não chegava nele e o
 * leitor de tela não dizia que dava para abrir. Dados inventados.
 */
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TooltipProvider } from '@/components/ui/tooltip';

const { rows, botSessions } = vi.hoisted(() => {
  const row = (id: string, contactId: string, name: string) => ({
    id,
    contact_id: contactId,
    last_message_at: '2026-09-14T10:00:00Z',
    unread_count: 0,
    is_archived: false,
    created_at: '2026-09-14T09:00:00Z',
    updated_at: '2026-09-14T10:00:00Z',
    tenant_id: 'loja-1',
    assigned_profile_id: null,
    last_message: { content: 'oi', direction: 'inbound', message_type: 'text', status: null },
    contacts: { id: contactId, name, phone: '5511999990000', contact_tags: [] },
  });
  return {
    rows: [
      { ...row('conv-a', 'contact-a', 'Ana Teste'), unread_count: 2 },
      row('conv-b', 'contact-b', 'Bruno Teste'),
    ],
    botSessions: {
      'contact-a': [
        {
          id: 'sess-1',
          contact_id: 'contact-a',
          whatsapp_instance_id: 'inst-1',
          chatbot_id: 'bot-1',
          awaiting_input: true,
          last_activity_at: '2026-09-14T10:00:00Z',
        },
      ],
    },
  };
});

vi.mock('@/hooks/useConversations', async () => {
  const actual = await vi.importActual<typeof import('@/hooks/useConversations')>('@/hooks/useConversations');
  return {
    ...actual,
    useConversations: () => ({
      data: { pages: [{ data: rows, hasMore: false }], pageParams: [null] },
      isLoading: false,
      error: null,
      hasNextPage: false,
      isFetchingNextPage: false,
      fetchNextPage: vi.fn(),
      refetch: vi.fn(),
    }),
  };
});
vi.mock('@/hooks/useChatbotSessions', () => ({
  useActiveBotSessions: () => ({ data: botSessions }),
}));
vi.mock('@/contexts/TenantContext', () => ({
  useTenant: () => ({ tenant: { id: 'loja-1' }, profile: { id: 'eu' } }),
}));
vi.mock('@/hooks/useConversationRotation', () => ({
  useIneligibleOwners: () => ({ canManage: false, ownerIds: [] }),
}));
vi.mock('@/hooks/useLojaTemEtapas', () => ({ useLojaTemEtapas: () => true }));
vi.mock('@/hooks/useTeamDirectory', () => ({
  useTeamMemberLookup: () => () => undefined,
}));
vi.mock('@/hooks/useSlaConfig', () => ({
  useSlaConfig: () => ({ enabled: false, thresholds: { atencao: 30, critica: 120 } }),
}));
vi.mock('@/hooks/useSlaMute', () => ({ useSlaMutedConversations: () => ({ data: {} }) }));
vi.mock('@/hooks/useRealtimeMessages', () => ({ useRealtimeConversations: () => {} }));
vi.mock('@/hooks/useWhatsAppApi', () => ({
  useWhatsAppInstancesWithAdapter: () => ({ instances: [] }),
  useWhatsAppInstancesSafe: () => ({ instances: [] }),
}));
vi.mock('./InstanceSelector', () => ({ InstanceSelector: () => null }));
vi.mock('./NewConversationModal', () => ({ NewConversationModal: () => null }));
vi.mock('react-intersection-observer', () => ({ useInView: () => ({ ref: vi.fn(), inView: false }) }));

import { ConversationsList } from './ConversationsList';

function montar(selectedId: string | null, onSelect = vi.fn()) {
  const r = render(
    <TooltipProvider>
      <ConversationsList searchQuery="" selectedId={selectedId} onSelect={onSelect} />
    </TooltipProvider>,
  );
  return { ...r, onSelect };
}

describe('ConversationsList pelo teclado', () => {
  it('cada conversa tem um botão com nome, não lidas e última mensagem', () => {
    montar(null);
    expect(screen.getByRole('button', { name: 'Ana Teste, 2 mensagens não lidas, última mensagem: oi' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bruno Teste, última mensagem: oi' })).toBeInTheDocument();
  });

  it('Tab chega na conversa e Enter abre', async () => {
    const { onSelect } = montar(null);
    const botao = screen.getByRole('button', { name: /^Bruno Teste/ });
    botao.focus();
    expect(botao).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith('conv-b');
  });

  it('a aberta é marcada para o leitor de tela', () => {
    montar('conv-a');
    const aberta = screen.getByRole('button', { name: /^Ana Teste.*aberta agora$/ });
    expect(aberta).toHaveAttribute('aria-current', 'true');
  });

  it('a seta abre a vizinha e o foco do teclado vai junto', () => {
    const { rerender } = montar('conv-a');
    screen.getByRole('button', { name: /^Ana Teste/ }).focus();
    rerender(
      <TooltipProvider>
        <ConversationsList searchQuery="" selectedId="conv-b" onSelect={() => {}} />
      </TooltipProvider>,
    );
    expect(screen.getByRole('button', { name: /^Bruno Teste/ })).toHaveFocus();
  });
});
