/**
 * O Agente de IA na conversa: a sugestão com um clique, por que ele passou a
 * conversa, e pausar e retomar. Também a marca "Agente de IA" na bolha.
 */
import type { ComponentProps } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TooltipProvider } from '@/components/ui/tooltip';
import { FaixaDoAgenteIa } from './FaixaDoAgenteIa';
import { MessageBubble, type RenderableMessage } from './MessageBubble';

type Props = ComponentProps<typeof FaixaDoAgenteIa>;
const montar = (mudar: Partial<Props> = {}) => {
  const p: Props = {
    estado: null,
    sugestao: null,
    ocupado: false,
    semEnvio: null,
    onEnviar: vi.fn(),
    onEditar: vi.fn(),
    onDescartar: vi.fn(),
    onPausar: vi.fn(),
    ...mudar,
  };
  render(<FaixaDoAgenteIa {...p} />);
  return p;
};
const SUGESTAO = { id: 's1', texto: 'Abrimos sábado das 9h às 13h.', tipo: 'resposta' };
const estado = (m: Partial<NonNullable<Props['estado']>>) => ({ estado: 'agente', motivo: null, resumo: null, pausado: false, ...m });

describe('faixa do Agente de IA na conversa', () => {
  it('atendendo: só o botão de pausar', () => {
    const p = montar();
    expect(screen.getByText('Agente de IA atendendo')).toBeInTheDocument();
    expect(screen.queryByTestId('sugestao-do-agente')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pausar agente nesta conversa' }));
    expect(p.onPausar).toHaveBeenCalledWith(true);
  });

  it('pausado: retomar', () => {
    const p = montar({ estado: estado({ pausado: true }) });
    fireEvent.click(screen.getByRole('button', { name: 'Retomar agente' }));
    expect(p.onPausar).toHaveBeenCalledWith(false);
  });

  it('sugestão: enviar, editar e descartar', () => {
    const p = montar({ sugestao: SUGESTAO });
    expect(screen.getByText(SUGESTAO.texto)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Editar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(p.onEnviar).toHaveBeenCalledTimes(1);
    expect(p.onEditar).toHaveBeenCalledTimes(1);
    expect(p.onDescartar).toHaveBeenCalledTimes(1);
  });

  it('sem poder enviar (24 horas, número desconectado): diz por quê e trava o envio', () => {
    montar({ sugestao: SUGESTAO, semEnvio: 'Passaram 24 horas da última mensagem do cliente.' });
    expect(screen.getByText(/Passaram 24 horas/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Descartar' })).toBeEnabled();
  });

  it('passou a conversa: o motivo e o resumo para a equipe', () => {
    montar({ estado: estado({ estado: 'com_pessoa', motivo: 'reclamacao', resumo: 'Cliente recebeu a peça errada.' }) });
    const bloco = screen.getByTestId('passagem-do-agente');
    expect(bloco).toHaveTextContent('O cliente reclamou');
    expect(bloco).toHaveTextContent('Cliente recebeu a peça errada.');
    expect(screen.getByRole('button', { name: 'Retomar agente' })).toBeInTheDocument();
  });

  it('uma pessoa escreveu: o agente parou, sem bloco de passagem', () => {
    montar({ estado: estado({ estado: 'com_pessoa', motivo: 'pessoa_escreveu' }) });
    expect(screen.getByText('A equipe está atendendo. O Agente de IA parou')).toBeInTheDocument();
    expect(screen.queryByTestId('passagem-do-agente')).toBeNull();
  });
});

describe('a bolha diz quem escreveu', () => {
  const bolha = (extra: Partial<RenderableMessage>) =>
    render(
      <TooltipProvider>
        <MessageBubble
          message={{
            id: 'aaaaaaaa-0000-4000-8000-0000000000b1',
            content: 'Abrimos sim!',
            created_at: '2026-12-09T12:00:00Z',
            direction: 'outbound',
            status: 'sent',
            message_type: 'text',
            ...extra,
          }}
        />
      </TooltipProvider>,
    );

  it('resposta do agente: "Agente de IA", e não "Chatbot"', () => {
    bolha({ source: 'agente_ia', is_from_bot: true });
    expect(screen.getByText('Agente de IA')).toBeInTheDocument();
    expect(screen.queryByText('Chatbot')).toBeNull();
  });

  it('sugestão que uma pessoa enviou', () => {
    bolha({ sugestao_ia: true });
    expect(screen.getByText('Sugestão do Agente de IA')).toBeInTheDocument();
  });

  it('mensagem do cliente nunca leva a marca', () => {
    bolha({ source: 'agente_ia', direction: 'inbound' });
    expect(screen.queryByText('Agente de IA')).toBeNull();
  });
});
