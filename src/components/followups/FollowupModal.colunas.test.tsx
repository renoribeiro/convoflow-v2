import React from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

/**
 * "Agendar Follow up" do cartão do Funil (defeito A, 2026-12-03).
 *
 * A janela gravava title, description e scheduled_date, colunas que a tabela
 * individual_followups não tem, e deixava de mandar task, due_date e
 * priority, que ela exige: o banco recusava e a janela dizia "agendado" do
 * mesmo jeito. Agora grava pelo mesmo caminho da tela de Follow ups (modo
 * manual): o título vira a tarefa (task), a descrição vira as notas (notes),
 * a data e a hora viram o prazo (due_date) e a prioridade é a mesma que a
 * tela de Follow ups já começa marcada (média).
 */

const { state } = vi.hoisted(() => ({
  state: { createFollowup: undefined as unknown as ReturnType<typeof vi.fn> },
}));

vi.mock('@/hooks/useFollowups', () => ({
  useFollowupMutations: () => ({ createFollowup: state.createFollowup }),
}));
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import { toast } from 'sonner';
import { FollowupModal } from './FollowupModal';

/** As colunas que a tabela aceita num INSERT, lidas dos tipos gerados do banco. */
function colunasDoInsert(): { todas: Set<string>; obrigatorias: Set<string> } {
  const tipos = readFileSync(resolve(process.cwd(), 'src/integrations/supabase/types.ts'), 'utf8');
  const tabela = tipos.indexOf('      individual_followups: {');
  const inicio = tipos.indexOf('Insert: {', tabela);
  const fim = tipos.indexOf('}', inicio);
  const todas = new Set<string>();
  const obrigatorias = new Set<string>();
  for (const linha of tipos.slice(inicio + 'Insert: {'.length, fim).split('\n')) {
    const m = linha.trim().match(/^(\w+)(\?)?:/);
    if (!m) continue;
    todas.add(m[1]!);
    if (!m[2]) obrigatorias.add(m[1]!);
  }
  return { todas, obrigatorias };
}

beforeAll(() => {
  const proto = window.HTMLElement.prototype as unknown as Record<string, unknown>;
  proto.hasPointerCapture ??= () => false;
  proto.releasePointerCapture ??= () => {};
  proto.setPointerCapture ??= () => {};
  proto.scrollIntoView ??= () => {};
});

beforeEach(() => {
  vi.mocked(toast.error).mockClear();
  vi.mocked(toast.success).mockClear();
  state.createFollowup = vi.fn(async (dados: Record<string, unknown>) => ({ id: 'aaaaaaaa-0000-4000-8000-000000000001', ...dados }));
});

const DIA = '2030-05-20';
const HORA = '14:30';

async function preencher(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Título *'), '  Ligar sobre a proposta  ');
  await user.click(screen.getByRole('combobox'));
  await user.click(await screen.findByRole('option', { name: 'Visita' }));
  fireEvent.change(screen.getByLabelText('Data *'), { target: { value: DIA } });
  fireEvent.change(screen.getByLabelText('Horário *'), { target: { value: HORA } });
  await user.type(screen.getByLabelText('Descrição'), '  Levar o catálogo novo  ');
}

function abrir(onClose = vi.fn()) {
  render(<FollowupModal isOpen onClose={onClose} contactId="aaaaaaaa-0000-4000-8000-000000000002" contactName="Ana Beatriz Nogueira" />);
  return onClose;
}

describe('Agendar Follow up do Funil grava nas colunas que a tabela tem', () => {
  it('manda só colunas que existem, com todas as obrigatórias, e guarda o que a pessoa digitou', async () => {
    const user = userEvent.setup();
    const onClose = abrir();
    await preencher(user);
    await user.click(screen.getByRole('button', { name: 'Agendar Follow up' }));

    await waitFor(() => expect(state.createFollowup).toHaveBeenCalledTimes(1));
    const enviado = state.createFollowup.mock.calls[0]![0] as Record<string, unknown>;

    const { todas, obrigatorias } = colunasDoInsert();
    expect(todas.size).toBeGreaterThan(10);
    const inexistentes = Object.keys(enviado).filter((c) => !todas.has(c));
    expect(inexistentes).toEqual([]);
    // tenant_id é o hook que põe (useFollowupMutations), como na tela de Follow ups.
    const faltando = [...obrigatorias].filter((c) => c !== 'tenant_id' && !(c in enviado));
    expect(faltando).toEqual([]);

    expect(enviado).toEqual({
      contact_id: 'aaaaaaaa-0000-4000-8000-000000000002',
      task: 'Ligar sobre a proposta',
      notes: 'Levar o catálogo novo',
      // 14h30 de Brasília (UTC-3), em qualquer fuso do computador.
      due_date: '2030-05-20T17:30:00.000Z',
      type: 'visit',
      priority: 'medium',
      mode: 'manual',
      status: 'pending',
    });

    expect(toast.success).toHaveBeenCalledWith('Follow up agendado com sucesso!');
    expect(onClose).toHaveBeenCalled();
  });

  it('sem descrição, as notas vão vazias (null), como antes', async () => {
    const user = userEvent.setup();
    abrir();
    await user.type(screen.getByLabelText('Título *'), 'Retornar');
    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: 'Ligação' }));
    fireEvent.change(screen.getByLabelText('Data *'), { target: { value: DIA } });
    fireEvent.change(screen.getByLabelText('Horário *'), { target: { value: HORA } });
    await user.click(screen.getByRole('button', { name: 'Agendar Follow up' }));

    await waitFor(() => expect(state.createFollowup).toHaveBeenCalledTimes(1));
    const enviado = state.createFollowup.mock.calls[0]![0] as Record<string, unknown>;
    expect(enviado.notes).toBeNull();
    expect(enviado.type).toBe('call');
  });

  it('se o banco recusar, não diz "agendado" e a janela fica aberta com o que foi digitado', async () => {
    // useFollowupMutations avisa o erro e devolve null (não lança).
    state.createFollowup = vi.fn(async () => null);
    const user = userEvent.setup();
    const onClose = abrir();
    await preencher(user);
    await user.click(screen.getByRole('button', { name: 'Agendar Follow up' }));

    await waitFor(() => expect(state.createFollowup).toHaveBeenCalledTimes(1));
    expect(toast.success).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Título *')).toHaveValue('  Ligar sobre a proposta  ');
    expect(screen.getByRole('button', { name: 'Agendar Follow up' })).toBeEnabled();
  });
});

describe('Agendar Follow up do Funil: o resto da janela segue igual', () => {
  it('mostra o nome do contato e os mesmos campos', () => {
    abrir();
    expect(screen.getByText('Ana Beatriz Nogueira')).toBeInTheDocument();
    for (const rotulo of ['Título *', 'Data *', 'Horário *', 'Descrição']) {
      expect(screen.getByLabelText(rotulo)).toBeInTheDocument();
    }
    expect(screen.getByText('Tipo *')).toBeInTheDocument();
  });

  it('oferece os mesmos tipos', async () => {
    const user = userEvent.setup();
    abrir();
    await user.click(screen.getByRole('combobox'));
    const opcoes = (await screen.findAllByRole('option')).map((o) => o.textContent);
    expect(opcoes).toEqual(['Ligação', 'Email', 'Reunião', 'WhatsApp', 'Visita', 'Outro']);
  });

  it('sem os campos obrigatórios, avisa e não grava', async () => {
    abrir();
    fireEvent.submit(screen.getByRole('button', { name: 'Agendar Follow up' }).closest('form')!);
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith('Por favor, preencha todos os campos obrigatórios'),
    );
    expect(state.createFollowup).not.toHaveBeenCalled();
  });

  it('Cancelar fecha sem gravar', async () => {
    const user = userEvent.setup();
    const onClose = abrir();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalled();
    expect(state.createFollowup).not.toHaveBeenCalled();
  });
});
