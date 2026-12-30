/**
 * Calendário de Follow ups no dia de Brasília (checkup 2026-12, frente A4).
 *
 * Dois defeitos: o calendário só olhava `scheduled_at`, que só o "Envio
 * agendado" grava, então o follow up manual (só `due_date`) nunca aparecia; e
 * o dia saía em UTC, então das 21h à meia noite de Brasília "hoje" já era
 * amanhã e o follow up das 22h caía no dia seguinte. Relógio fixo às 23h30 de
 * 29/12/2026 (Brasília), dados inventados.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';

const { lista } = vi.hoisted(() => ({ lista: { followups: [] as unknown[] } }));

vi.mock('@/hooks/useFollowups', () => ({
  useFollowups: () => ({
    followups: lista.followups,
    loading: false,
    falhou: false,
    tentarDeNovo: () => {},
    tentando: false,
  }),
}));

import { FollowupCalendarModal } from './FollowupCalendarModal';

const CONTATO = 'aaaaaaaa-0000-4000-8000-000000000001';

const manual = {
  id: 'aaaaaaaa-0000-4000-8000-000000000101',
  contact_id: CONTATO,
  task: 'Ligar para o cliente inventado',
  type: 'call',
  priority: 'high',
  mode: 'manual',
  status: 'pending',
  // 22h00 de 29/12 em Brasília = 01h00 de 30/12 em UTC.
  due_date: '2026-12-30T01:00:00.000Z',
  scheduled_at: null,
  contacts: { name: 'Cliente Inventado' },
};

const agendado = {
  ...manual,
  id: 'aaaaaaaa-0000-4000-8000-000000000102',
  task: 'Envio agendado de WhatsApp',
  type: 'whatsapp',
  mode: 'scheduled',
  // O envio agendado usa scheduled_at: 21h30 de 29/12 em Brasília.
  due_date: '2026-12-31T15:00:00.000Z',
  scheduled_at: '2026-12-30T00:30:00.000Z',
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  // 23h30 de 29/12/2026 em Brasília (UTC já é 30/12).
  vi.setSystemTime(new Date('2026-12-30T02:30:00.000Z'));
  lista.followups = [manual, agendado];
});

afterEach(() => {
  vi.useRealTimers();
});

const casaDoDia = (dia: number) =>
  screen.getByRole('button', { name: new RegExp(`^${dia} de dezembro,`) });

describe('Calendário de Follow ups às 23h30 de Brasília', () => {
  it('o follow up manual e o agendado aparecem no dia 29, não no 30', () => {
    render(<FollowupCalendarModal isOpen onClose={() => {}} />);
    expect(casaDoDia(29)).toHaveAccessibleName('29 de dezembro, 2 follow ups');
    expect(casaDoDia(30)).toHaveAccessibleName('30 de dezembro, nenhum follow up');
  });

  it('"hoje" é o dia 29 de Brasília', () => {
    render(<FollowupCalendarModal isOpen onClose={() => {}} />);
    expect(casaDoDia(29)).toHaveAttribute('aria-current', 'date');
    expect(casaDoDia(30)).not.toHaveAttribute('aria-current');
  });

  it('"Hoje" abre o dia 29, com o título certo e a hora de Brasília', () => {
    render(<FollowupCalendarModal isOpen onClose={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Hoje' }));
    expect(screen.getByText('29 de dezembro')).toBeInTheDocument();
    const tarefa = screen.getAllByText('Ligar para o cliente inventado')[0]!;
    const cartao = tarefa.closest('div.p-3') as HTMLElement;
    expect(within(cartao).getByText('22:00')).toBeInTheDocument();
    expect(within(cartao).getByText('Alta')).toBeInTheDocument();
  });
});
