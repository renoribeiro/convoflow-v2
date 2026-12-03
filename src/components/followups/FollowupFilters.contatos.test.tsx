import React from 'react';
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * Filtro "Contato" da tela de Follow ups (defeito B, 2026-12-03).
 *
 * O filtro lia `data` e `isLoading`, mas useContacts devolve `contacts` e
 * `loading`: a lista vinha sempre vazia e só aparecia "Todos os contatos".
 */

const { state } = vi.hoisted(() => ({
  state: { contacts: [] as Record<string, unknown>[], loading: false },
}));

vi.mock('@/hooks/useContacts', () => ({
  useContacts: () => ({ contacts: state.contacts, loading: state.loading }),
}));

import { FollowupFilters } from './FollowupFilters';

beforeAll(() => {
  const proto = window.HTMLElement.prototype as unknown as Record<string, unknown>;
  proto.hasPointerCapture ??= () => false;
  proto.releasePointerCapture ??= () => {};
  proto.setPointerCapture ??= () => {};
  proto.scrollIntoView ??= () => {};
});

const ANA = { id: 'aaaaaaaa-0000-4000-8000-000000000001', channel: 'whatsapp', name: 'Ana Beatriz Nogueira', phone: '5585999990201', username: null };
const BRUNO = { id: 'aaaaaaaa-0000-4000-8000-000000000002', channel: 'whatsapp', name: 'Bruno Carvalho Lima', phone: '5585999990202', username: null };
const SEM_NOME = { id: 'aaaaaaaa-0000-4000-8000-000000000003', channel: 'whatsapp', name: null, phone: '5585999990203', username: null };

const VAZIOS = { search: '', type: '', priority: '', status: '', contactId: '', dateFrom: undefined, dateTo: undefined };

beforeEach(() => {
  state.contacts = [ANA, BRUNO, SEM_NOME];
  state.loading = false;
});

/** Os quatro seletores, na ordem da tela: tipo, prioridade, status, contato. */
const seletores = () => screen.getAllByRole('combobox');

async function opcoesDo(user: ReturnType<typeof userEvent.setup>, gatilho: HTMLElement) {
  await user.click(gatilho);
  const lista = await screen.findByRole('listbox');
  return within(lista).getAllByRole('option').map((o) => o.textContent?.trim());
}

describe('Filtro de contato dos Follow ups', () => {
  it('lista os contatos da Loja (sem nome, aparece o telefone)', async () => {
    const user = userEvent.setup();
    render(<FollowupFilters filters={VAZIOS} onFiltersChange={vi.fn()} />);
    expect(await opcoesDo(user, seletores()[3]!)).toEqual([
      'Todos os contatos',
      'Ana Beatriz Nogueira',
      'Bruno Carvalho Lima',
      '5585999990203',
    ]);
  });

  it('escolher um contato filtra por ele', async () => {
    const user = userEvent.setup();
    const onFiltersChange = vi.fn();
    render(<FollowupFilters filters={VAZIOS} onFiltersChange={onFiltersChange} />);
    await user.click(seletores()[3]!);
    await user.click(await screen.findByRole('option', { name: 'Bruno Carvalho Lima' }));
    expect(onFiltersChange).toHaveBeenCalledWith({ ...VAZIOS, contactId: BRUNO.id });
  });

  it('enquanto os contatos carregam, mostra o espaço reservado', () => {
    state.loading = true;
    state.contacts = [];
    render(<FollowupFilters filters={VAZIOS} onFiltersChange={vi.fn()} />);
    // Só tipo, prioridade e status: o de contato ainda não aparece.
    expect(seletores()).toHaveLength(3);
  });
});

describe('Filtros dos Follow ups: o resto segue igual', () => {
  it('tipo, prioridade e status oferecem as mesmas opções', async () => {
    const user = userEvent.setup();
    render(<FollowupFilters filters={VAZIOS} onFiltersChange={vi.fn()} />);
    expect(await opcoesDo(user, seletores()[0]!)).toEqual(['Todos os tipos', 'Ligação', 'WhatsApp', 'Email', 'Reunião', 'Tarefa']);
    await user.keyboard('{Escape}');
    expect(await opcoesDo(user, seletores()[1]!)).toEqual(['Todas as prioridades', 'Baixa', 'Média', 'Alta']);
    await user.keyboard('{Escape}');
    expect(await opcoesDo(user, seletores()[2]!)).toEqual(['Todos os status', 'Pendente', 'Concluído', 'Em Atraso']);
  });

  it('a busca e o "Limpar" funcionam como antes', async () => {
    const user = userEvent.setup();
    const onFiltersChange = vi.fn();
    render(
      <FollowupFilters filters={{ ...VAZIOS, contactId: ANA.id, status: 'pending' }} onFiltersChange={onFiltersChange} />,
    );
    expect(screen.getByText('Ativos')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Buscar'), 'x');
    expect(onFiltersChange).toHaveBeenLastCalledWith({ ...VAZIOS, contactId: ANA.id, status: 'pending', search: 'x' });
    await user.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(onFiltersChange).toHaveBeenLastCalledWith(VAZIOS);
  });
});
