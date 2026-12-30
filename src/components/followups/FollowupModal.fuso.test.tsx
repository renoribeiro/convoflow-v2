/**
 * "Agendar Follow up" do cartão do Funil no dia de Brasília (checkup 2026-12, A4).
 *
 * A data mínima saía de toISOString(), que é UTC: das 21h à meia noite de
 * Brasília o campo já não deixava escolher hoje. Relógio fixo às 23h30 de
 * 29/12/2026 em Brasília, dados inventados.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

vi.mock('@/hooks/useFollowups', () => ({
  useFollowupMutations: () => ({ createFollowup: vi.fn() }),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { FollowupModal } from './FollowupModal';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-30T02:30:00.000Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('Agendar Follow up às 23h30 de Brasília', () => {
  it('a data mínima é hoje em Brasília (29/12), não amanhã', () => {
    render(
      <FollowupModal
        isOpen
        onClose={() => {}}
        contactId="aaaaaaaa-0000-4000-8000-000000000002"
        contactName="Cliente Inventado"
      />,
    );
    expect(screen.getByLabelText('Data *')).toHaveAttribute('min', '2026-12-29');
  });
});
