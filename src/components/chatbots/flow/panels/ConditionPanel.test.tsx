import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ConditionPanel from './ConditionPanel';
import ShowOptionsPanel from './ShowOptionsPanel';

const linha = (name: string) => ({ id: name, chatbot_id: '', tenant_id: '', name, default_value: null, created_at: '' });

describe('ConditionPanel', () => {
  it('avisa quando nenhum bloco grava a variável escolhida', () => {
    render(
      <ConditionPanel
        data={{ variable: 'fantasma', operator: 'equals', value: 'x' }}
        variables={[linha('cidade')]}
        onChange={vi.fn()}
      />
    );
    expect(
      screen.getByText('Nenhum bloco deste bot grava esta variável. Esta condição vai dar sempre Falso.')
    ).toBeTruthy();
  });

  it('não avisa para variável gravada por um bloco nem para a de sistema', () => {
    const { rerender } = render(
      <ConditionPanel data={{ variable: 'cidade', operator: 'equals', value: 'x' }} variables={[linha('cidade')]} onChange={vi.fn()} />
    );
    expect(screen.queryByText(/vai dar sempre Falso/)).toBeNull();
    rerender(
      <ConditionPanel data={{ variable: 'primeiro_contato', operator: 'equals', value: 'sim' }} variables={[]} onChange={vi.fn()} />
    );
    expect(screen.queryByText(/vai dar sempre Falso/)).toBeNull();
  });
});

describe('ShowOptionsPanel', () => {
  it('chama o campo de "Outra resposta aceita", sem prometer valor salvo', () => {
    render(
      <MemoryRouter>
        <ShowOptionsPanel
          data={{ message: 'Escolha', options: [{ id: 'a', label: 'Sim', value: 's' }] }}
          variables={[]}
          onChange={vi.fn()}
        />
      </MemoryRouter>
    );
    expect(screen.getByLabelText('Outra resposta aceita')).toBeTruthy();
    expect(screen.queryByPlaceholderText('Valor salvo na variável')).toBeNull();
  });
});
