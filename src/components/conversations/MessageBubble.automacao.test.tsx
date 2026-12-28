/**
 * Mensagem mandada por uma automação (source 'automation', is_from_bot true):
 * o selo é "Automação", não "Chatbot".
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { MessageBubble, type RenderableMessage } from './MessageBubble';

const msg = (extra: Partial<RenderableMessage>): RenderableMessage => ({
  id: 'aaaaaaaa-0000-4000-8000-0000000000b2',
  content: 'Oi, tudo bem?',
  created_at: '2026-12-26T12:00:00Z',
  direction: 'outbound',
  status: 'delivered',
  message_type: 'text',
  ...extra,
});

const mostrar = (m: RenderableMessage) =>
  render(
    <TooltipProvider>
      <MessageBubble message={m} />
    </TooltipProvider>,
  );

describe('MessageBubble: selo de origem', () => {
  it('automação: "Automação", e não "Chatbot", mesmo com is_from_bot ligado', () => {
    mostrar(msg({ source: 'automation', is_from_bot: true }));
    expect(screen.getByText('Automação')).toBeTruthy();
    expect(screen.queryByText('Chatbot')).toBeNull();
  });

  it('chatbot continua como era', () => {
    mostrar(msg({ source: 'chatbot', is_from_bot: true }));
    expect(screen.getByText('Chatbot')).toBeTruthy();
  });
});
