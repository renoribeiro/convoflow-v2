/**
 * Checkup C17: nenhum passo do Agente de IA salva sozinho. O painel diz isso e
 * pergunta antes de trocar de passo ou fechar quando há mudança não salva.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AgenteIa } from '@/hooks/useAgentesIa';

vi.mock('@/integrations/supabase/client', () => {
  const q: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'or', 'in', 'is', 'neq']) q[m] = () => q;
  q.order = async () => ({ data: [], error: null });
  q.maybeSingle = async () => ({ data: null, error: null });
  return { supabase: { from: () => q, rpc: vi.fn(), functions: { invoke: vi.fn() } } };
});
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/components/shared/FeatureHelp', () => ({ FeatureHelp: () => null }));
// Os passos 2, 3 e 6 têm testes próprios; aqui só ocupam o lugar.
vi.mock('./PassoSabe', () => ({ PassoSabe: () => <p>passo sabe</p> }));
vi.mock('./PassoAprender', () => ({ PassoAprender: () => <p>passo aprender</p> }));
vi.mock('./PassoTestar', () => ({ PassoTestar: () => <p>passo testar</p> }));

import { PainelDoAgente } from './PainelDoAgente';
import { AVISO_SEM_HORARIO_DA_LOJA, SEM_HORARIO_DA_LOJA } from '@/lib/agentesIa/passos';
import { BOTAO_FICAR, BOTAO_SAIR, PERGUNTA_SEM_SALVAR, TEXTO_DO_PAINEL } from '@/lib/agentesIa/semSalvar';

const AGENTE = {
  id: 'aaaaaaaa-0000-4000-8000-000000000401',
  tenant_id: 'aaaaaaaa-0000-4000-8000-000000000402',
  nome: 'Bia',
  funcao: 'atendimento',
  tom: 'amigavel',
  instancias: [],
  horario: { modo: 'sempre' },
  passagem: {},
  contatos: 'todos',
  site: null,
  modo_sugestao: true,
  ligado: false,
  followup_ligado: false,
  followup_sequencia_id: null,
} as unknown as AgenteIa;

const montar = (onFechar = vi.fn(), podeEditar = true, horarioDaLojaSalvo = true, agente: AgenteIa = AGENTE) => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PainelDoAgente
        tenantId={AGENTE.tenant_id}
        nomeDaLoja="Loja Exemplo"
        horarioDaLojaSalvo={horarioDaLojaSalvo}
        agente={agente}
        podeEditar={podeEditar}
        onFechar={onFechar}
        onCriado={vi.fn()}
      />
    </QueryClientProvider>,
  );
  return onFechar;
};
const titulo = () => screen.getAllByRole('heading', { level: 3 })[0]!.textContent;
const proximo = () => fireEvent.click(screen.getByRole('button', { name: /Próximo/ }));

describe('o painel do agente não promete salvar sozinho (C17)', () => {
  it('diz que cada passo tem o botão Salvar', () => {
    montar();
    expect(screen.getByText(TEXTO_DO_PAINEL)).toBeInTheDocument();
    expect(screen.queryByText(/salva sozinho/)).toBeNull();
  });

  it('sem mudança, troca de passo sem perguntar', async () => {
    montar();
    proximo();
    await waitFor(() => expect(titulo()).toMatch(/^2\./));
    expect(screen.queryByText(PERGUNTA_SEM_SALVAR)).toBeNull();
  });

  it('com mudança no passo 1, pergunta; "Continuar aqui" fica e guarda o que foi digitado', async () => {
    montar();
    fireEvent.change(screen.getByLabelText('Nome do agente'), { target: { value: 'Bia Nova' } });
    proximo();
    expect(await screen.findByText(PERGUNTA_SEM_SALVAR)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: BOTAO_FICAR }));
    await waitFor(() => expect(screen.queryByText(PERGUNTA_SEM_SALVAR)).toBeNull());
    expect(titulo()).toMatch(/^1\./);
    expect(screen.getByLabelText('Nome do agente')).toHaveValue('Bia Nova');
  });

  it('"Sair sem salvar" troca de passo', async () => {
    montar();
    fireEvent.change(screen.getByLabelText('Nome do agente'), { target: { value: 'Bia Nova' } });
    proximo();
    fireEvent.click(await screen.findByRole('button', { name: BOTAO_SAIR }));
    await waitFor(() => expect(titulo()).toMatch(/^2\./));
  });

  it('fechar o painel com mudança também pergunta', async () => {
    const onFechar = montar();
    fireEvent.change(screen.getByLabelText('Nome do agente'), { target: { value: 'Bia Nova' } });
    fireEvent.click(screen.getByRole('button', { name: 'Fechar o painel do agente' }));
    expect(await screen.findByText(PERGUNTA_SEM_SALVAR)).toBeInTheDocument();
    expect(onFechar).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: BOTAO_SAIR }));
    expect(onFechar).toHaveBeenCalledTimes(1);
  });

  it('com mudança, recarregar ou fechar a aba pede confirmação ao navegador', async () => {
    montar();
    const antes = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(antes);
    expect(antes.defaultPrevented).toBe(false);
    fireEvent.change(screen.getByLabelText('Nome do agente'), { target: { value: 'Bia Nova' } });
    await waitFor(() => {
      const depois = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(depois);
      expect(depois.defaultPrevented).toBe(true);
    });
  });

  it('no passo "Onde e quando", mudar o modo sugestão e sair pergunta', async () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: /Onde e quando/ }));
    await waitFor(() => expect(titulo()).toMatch(/^4\./));
    fireEvent.click(screen.getByRole('switch', { name: /Modo sugestão/ }));
    proximo();
    expect(await screen.findByText(PERGUNTA_SEM_SALVAR)).toBeInTheDocument();
  });

  it('no passo "Follow up", ligar e sair pergunta', async () => {
    montar();
    fireEvent.click(screen.getByRole('button', { name: /Follow up/ }));
    await waitFor(() => expect(titulo()).toMatch(/^5\./));
    fireEvent.click(screen.getByRole('switch'));
    proximo();
    expect(await screen.findByText(PERGUNTA_SEM_SALVAR)).toBeInTheDocument();
  });

  it('quem só vê (Atendente) nunca recebe a pergunta', async () => {
    montar(vi.fn(), false);
    proximo();
    await waitFor(() => expect(titulo()).toMatch(/^2\./));
    expect(screen.queryByText(PERGUNTA_SEM_SALVAR)).toBeNull();
  });
});

describe('modos pelo horário da Loja sem horário salvo (item 12)', () => {
  const abrirOnde = async () => {
    fireEvent.click(screen.getByRole('button', { name: /Onde e quando/ }));
    await waitFor(() => expect(titulo()).toMatch(/^4\./));
  };

  it('sem horário salvo, "só fora" e "só dentro" ficam travados e a tela diz o que fazer', async () => {
    montar(vi.fn(), true, false);
    await abrirOnde();
    expect(screen.getByRole('radio', { name: /Só fora do horário/ })).toBeDisabled();
    expect(screen.getByRole('radio', { name: /Só dentro do horário/ })).toBeDisabled();
    expect(screen.getByRole('radio', { name: /A qualquer hora/ })).toBeEnabled();
    expect(screen.getAllByText(SEM_HORARIO_DA_LOJA)).toHaveLength(2);
    expect(screen.queryByTestId('aviso-sem-horario-da-loja')).toBeNull();
  });

  it('com horário salvo, nada fica travado', async () => {
    montar(vi.fn(), true, true);
    await abrirOnde();
    expect(screen.getByRole('radio', { name: /Só fora do horário/ })).toBeEnabled();
    expect(screen.queryByText(SEM_HORARIO_DA_LOJA)).toBeNull();
  });

  it('agente que já está em "só fora" sem horário salvo: avisa o que acontece e não muda nada sozinho', async () => {
    montar(vi.fn(), true, false, { ...AGENTE, horario: { modo: 'fora_do_horario' } } as AgenteIa);
    await abrirOnde();
    expect(screen.getByTestId('aviso-sem-horario-da-loja')).toHaveTextContent(AVISO_SEM_HORARIO_DA_LOJA);
    expect(screen.getByRole('radio', { name: /Só fora do horário/ })).toBeChecked();
    expect(screen.getByRole('radio', { name: /Só fora do horário/ })).toBeEnabled();
    expect(screen.getByRole('radio', { name: /Só dentro do horário/ })).toBeDisabled();
    // Abrir o passo não conta como mudança.
    proximo();
    await waitFor(() => expect(titulo()).toMatch(/^5\./));
  });
});
