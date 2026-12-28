import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import SendTextPanel from './SendTextPanel';
import { validateNodeData } from '@/lib/validations/chatbot-flow';

describe('Enviar Texto: atraso', () => {
  it('o motor limita o atraso a 10 segundos: a tela também', () => {
    render(
      <MemoryRouter>
        <SendTextPanel data={{ message: 'Oi', delay_seconds: 0 }} variables={[]} onChange={vi.fn()} />
      </MemoryRouter>,
    );
    const campo = screen.getByLabelText(/Atraso antes de enviar/) as HTMLInputElement;
    expect(campo.max).toBe('10');
  });

  it('digitar mais que 10 vira 10', () => {
    const onChange = vi.fn();
    render(
      <MemoryRouter>
        <SendTextPanel data={{ message: 'Oi', delay_seconds: 0 }} variables={[]} onChange={onChange} />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText(/Atraso antes de enviar/), { target: { value: '120' } });
    expect(onChange).toHaveBeenCalledWith({ delay_seconds: 10 });
  });

  it('a validação recusa mais de 10 segundos', () => {
    expect(validateNodeData('send_text', { message: 'Oi', delay_seconds: 11 }).success).toBe(false);
    expect(validateNodeData('send_text', { message: 'Oi', delay_seconds: 10 }).success).toBe(true);
  });
});
