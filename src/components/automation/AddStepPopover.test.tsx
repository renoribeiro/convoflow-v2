import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { AddStepPopover } from './AddStepPopover';
import { StepConfigPanel } from './StepConfigPanel';
import { getCatalogEntry } from './automationCatalog';
import { TooltipProvider } from '@/components/ui/tooltip';

class RO { observe() {} unobserve() {} disconnect() {} }

describe('AddStepPopover', () => {
  it('Aguardar aparece como "Em breve" e não dá para escolher', () => {
    (globalThis as any).ResizeObserver ??= RO;
    (Element.prototype as any).scrollIntoView ??= () => {};
    const onSelect = vi.fn();
    render(
      <AddStepPopover onSelect={onSelect} gatilho="message_received">
        <button type="button">abrir</button>
      </AddStepPopover>,
    );
    fireEvent.click(screen.getByText('abrir'));
    expect(screen.getByText('Em breve')).toBeTruthy();
    fireEvent.click(screen.getByText('Aguardar'));
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Enviar Mensagem'));
    expect(onSelect).toHaveBeenCalledWith('send_message');
  });

  it('Mensagem Contém some quando o gatilho é outro', () => {
    (globalThis as any).ResizeObserver ??= RO;
    (Element.prototype as any).scrollIntoView ??= () => {};
    render(
      <AddStepPopover onSelect={vi.fn()} gatilho="contact_created">
        <button type="button">abrir</button>
      </AddStepPopover>,
    );
    fireEvent.click(screen.getByText('abrir'));
    expect(screen.queryByText('Mensagem Contém')).toBeNull();
  });
});

describe('StepConfigPanel: avisos do passo', () => {
  const props = { config: {}, onChange: vi.fn(), funnelStages: [], quickReplies: [], customVariables: [] };
  it('passo Aguardar antigo abre e mostra o aviso', () => {
    render(
      <TooltipProvider>
        <StepConfigPanel entry={getCatalogEntry('delay')!} gatilho="message_received" {...props} />
      </TooltipProvider>,
    );
    expect(screen.getByText('Em breve. Hoje a automação não espera: o passo seguinte acontece na hora.')).toBeTruthy();
  });
});
