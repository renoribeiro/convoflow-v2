/**
 * "Nome do número" na API oficial (checkup 2026-12, C38.5): na conexão
 * automática com a Meta o nome é opcional (o código aceita vazio); só nos
 * campos de Avançado ele é obrigatório.
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';

const { estado } = vi.hoisted(() => ({ estado: { disponivel: true } }));

vi.mock('@/hooks/useMetaEmbeddedSignup', () => ({
  useMetaEmbeddedSignup: () => ({ isAvailable: estado.disponivel, startSignup: vi.fn(), loading: false }),
}));

import { OfficialApiForm, initialOfficialValues } from './OfficialApiForm';

function abrir(avancado: boolean) {
  return render(
    <TooltipProvider>
      <OfficialApiForm
        values={initialOfficialValues()}
        onChange={vi.fn()}
        loading={false}
        avancado={avancado}
        onAvancadoChange={vi.fn()}
      />
    </TooltipProvider>,
  );
}

describe('rótulo do nome do número na API oficial', () => {
  it('conexão automática: o nome é opcional', () => {
    estado.disponivel = true;
    abrir(false);
    expect(screen.getByText('Nome do número (opcional)')).toBeInTheDocument();
    expect(screen.queryByText('Nome do número *')).not.toBeInTheDocument();
  });

  it('campos de Avançado abertos: o nome é obrigatório', () => {
    estado.disponivel = true;
    abrir(true);
    expect(screen.getByText('Nome do número *')).toBeInTheDocument();
  });

  it('sem a conexão automática: o nome é obrigatório', () => {
    estado.disponivel = false;
    abrir(true);
    expect(screen.getByText('Nome do número *')).toBeInTheDocument();
  });
});
