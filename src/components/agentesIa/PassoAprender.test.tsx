/**
 * Passo 3, "Aprender com a equipe": o que trava o botão de estudar, a revisão
 * (editar, remover, conferir) e o que vai para o servidor ao aprovar.
 */
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AgenteIa } from '@/hooks/useAgentesIa';
import { AVISO_AO_ATENDENTE } from '@/lib/agentesIa/aprender';

const servidor = vi.hoisted(() => ({
  bloqueios: [] as string[],
  aprovado: null as unknown,
  estudo: {} as unknown,
  erroAoAprovar: null as unknown,
  rpc: vi.fn(),
  invoke: vi.fn(),
}));
vi.mock('@/integrations/supabase/client', () => {
  const consulta = { select: () => consulta, eq: () => consulta, maybeSingle: async () => ({ data: servidor.aprovado, error: null }) };
  return { supabase: { rpc: servidor.rpc, functions: { invoke: servidor.invoke }, from: () => consulta } };
});
const avisos = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast: avisos }));
// O Select do Radix não abre no jsdom: aqui vira um <select> de verdade.
vi.mock('@/components/ui/select', async () => {
  const React = await import('react');
  const Id = React.createContext<{ value: string; onValueChange: (v: string) => void; disabled?: boolean }>({ value: '', onValueChange: () => undefined });
  return {
    Select: ({ children, ...p }: { children: React.ReactNode; value: string; onValueChange: (v: string) => void; disabled?: boolean }) => <Id.Provider value={p}>{children}</Id.Provider>,
    SelectTrigger: () => null,
    SelectValue: () => null,
    SelectContent: ({ children }: { children: React.ReactNode }) => {
      const c = React.useContext(Id);
      return (
        <select data-testid="lista" value={c.value} disabled={c.disabled} onChange={(e) => c.onValueChange(e.target.value)}>
          <option value="" />
          {children}
        </select>
      );
    },
    SelectItem: ({ children, value }: { children: React.ReactNode; value: string }) => <option value={value}>{children}</option>,
  };
});

import { PassoAprender, type RascunhoDoEstudo } from './PassoAprender';

const AGENTE = { id: 'aaaaaaaa-0000-4000-8000-000000000301', tenant_id: 'aaaaaaaa-0000-4000-8000-000000000302', nome: 'Bia' } as unknown as AgenteIa;
const BASTANTE = 'aaaaaaaa-0000-4000-8000-000000000311';
const POUCO = 'aaaaaaaa-0000-4000-8000-000000000312';
const ESTUDO = 'aaaaaaaa-0000-4000-8000-000000000321';
const RESULTADO = {
  cumprimento: 'Oi!',
  tom: 'Leve.',
  tamanho: 'Curto.',
  emojis: 'Poucos.',
  perguntas: [
    { pergunta: 'Abre sábado?', resposta: 'Abre sim!' },
    { pergunta: 'Tem vaga?', resposta: 'Tem sim!' },
  ],
};

/** Faz o papel do PainelDoAgente: é ele quem guarda o rascunho. */
function Painel({ podeEditar, inicial = null }: { podeEditar: boolean; inicial?: RascunhoDoEstudo | null }) {
  const [rascunho, setRascunho] = useState<RascunhoDoEstudo | null>(inicial);
  return <PassoAprender agente={AGENTE} podeEditar={podeEditar} rascunho={rascunho} onRascunho={setRascunho} />;
}
const montar = (podeEditar = true, inicial: RascunhoDoEstudo | null = null) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Painel podeEditar={podeEditar} inicial={inicial} />
    </QueryClientProvider>,
  );
const botao = () => screen.getByTestId('botao-estudar');
const escolher = async (id: string) => {
  await screen.findByText(id === BASTANTE ? 'Fulana Exemplo' : 'Beltrano Exemplo');
  fireEvent.change(screen.getAllByTestId('lista')[0]!, { target: { value: id } });
};
const avisei = () => fireEvent.click(screen.getByRole('checkbox', { name: AVISO_AO_ATENDENTE }));

beforeEach(() => {
  vi.clearAllMocks();
  servidor.bloqueios = [];
  servidor.aprovado = null;
  servidor.erroAoAprovar = null;
  servidor.estudo = { ok: true, estudo_id: ESTUDO, resultado: RESULTADO, de_fora: 1 };
  servidor.rpc.mockImplementation(async (nome: string) => {
    if (nome === 'agente_ia_situacao') return { data: { ligado: false, bloqueios: servidor.bloqueios }, error: null };
    if (nome === 'agente_ia_equipe') {
      return {
        data: [
          { id: BASTANTE, nome: 'Fulana Exemplo', cargo: 'atendente', conversas: 10, mensagens: 50 },
          { id: POUCO, nome: 'Beltrano Exemplo', cargo: 'gestor', conversas: 9, mensagens: 300 },
        ],
        error: null,
      };
    }
    if (nome === 'agente_ia_aprovar_estudo') return { data: null, error: servidor.erroAoAprovar };
    return { data: null, error: null };
  });
  servidor.invoke.mockImplementation(async () => ({ data: servidor.estudo, error: null }));
});

describe('escolher e estudar', () => {
  it('mostra quanta conversa existe antes de estudar, e só abre com a caixa do aviso', async () => {
    montar();
    await escolher(BASTANTE);
    expect(screen.getByTestId('material-da-pessoa')).toHaveTextContent('10 conversas e 50 mensagens escritas');
    expect(screen.getByTestId('material-da-pessoa')).toHaveTextContent('21/09/2026');
    expect(botao()).toBeDisabled();
    avisei();
    await waitFor(() => expect(botao()).toBeEnabled());
    fireEvent.click(botao());
    await screen.findByTestId('revisao-do-estudo');
    expect(servidor.invoke).toHaveBeenCalledWith('agente-ia-estudo', { body: { agente_id: AGENTE.id, atendente_id: BASTANTE, meses: 3, avisei: true } });
  });

  it('pouco material bloqueia, mesmo com a caixa marcada', async () => {
    montar();
    await escolher(POUCO);
    avisei();
    expect(screen.getByTestId('pouco-material')).toBeInTheDocument();
    expect(botao()).toBeDisabled();
  });

  it('trocar de pessoa desmarca o aviso', async () => {
    montar();
    await escolher(BASTANTE);
    avisei();
    await escolher(POUCO);
    expect(screen.getByRole('checkbox', { name: AVISO_AO_ATENDENTE })).not.toBeChecked();
  });

  it.each(['ia_nao_configurada', 'teto_atingido', 'sem_teto'])('bloqueio %s: não estuda', async (b) => {
    servidor.bloqueios = [b];
    montar();
    await escolher(BASTANTE);
    avisei();
    await screen.findByTestId(b === 'ia_nao_configurada' ? 'ia-nao-configurada' : 'falta-para-estudar');
    expect(botao()).toBeDisabled();
  });

  it('sem número e sem conhecimento não impedem o estudo', async () => {
    servidor.bloqueios = ['sem_numero', 'sem_conhecimento'];
    montar();
    await escolher(BASTANTE);
    avisei();
    await waitFor(() => expect(botao()).toBeEnabled());
  });

  it('o servidor recusou: a frase dele aparece e nada muda', async () => {
    servidor.estudo = { ok: false, error: 'Ainda há pouca conversa.' };
    montar();
    await escolher(BASTANTE);
    avisei();
    await waitFor(() => expect(botao()).toBeEnabled());
    fireEvent.click(botao());
    await waitFor(() => expect(avisos.error).toHaveBeenCalledWith('O estudo não funcionou', { description: 'Ainda há pouca conversa.' }));
    expect(screen.queryByTestId('revisao-do-estudo')).toBeNull();
  });

  it('Atendente não vê a equipe nem o que o agente aprendeu', () => {
    montar(false);
    expect(screen.getByText(/Só o Gerente e o Gestor da Loja ensinam/)).toBeInTheDocument();
    expect(servidor.rpc).not.toHaveBeenCalled();
  });
});

describe('revisar e aprovar', () => {
  const rascunho: RascunhoDoEstudo = { estudoId: ESTUDO, aprendizado: RESULTADO, deFora: 1 };
  const aprovacoes = () => servidor.rpc.mock.calls.filter((c) => c[0] === 'agente_ia_aprovar_estudo').map((c) => c[1]);

  it('nada é gravado até aprovar; o que vai é o que o Gestor deixou', async () => {
    montar(true, rascunho);
    expect(screen.getByTestId('revisao-do-estudo')).toHaveTextContent('1 pergunta ficou de fora');
    fireEvent.change(screen.getByLabelText('Tom da conversa'), { target: { value: 'Sério.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Remover a pergunta 1' }));
    expect(aprovacoes()).toEqual([]);
    servidor.aprovado = { id: ESTUDO, resultado: { ...RESULTADO, tom: 'Sério.' } };
    fireEvent.click(screen.getByRole('button', { name: 'Aprovar e ensinar ao agente' }));
    expect(await screen.findByTestId('o-que-aprendeu')).toHaveTextContent('Sério.');
    expect(aprovacoes()).toEqual([{ p_estudo: ESTUDO, p_resultado: { ...RESULTADO, tom: 'Sério.', perguntas: [RESULTADO.perguntas[1]] } }]);
  });

  it('pergunta sem resposta não passa', () => {
    montar(true, rascunho);
    fireEvent.change(screen.getByLabelText('Resposta 1'), { target: { value: '  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aprovar e ensinar ao agente' }));
    expect(screen.getByText(/Toda pergunta precisa de uma resposta/)).toBeInTheDocument();
    expect(aprovacoes()).toEqual([]);
  });

  it('descartar não grava nada', async () => {
    montar(true, rascunho);
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect(await screen.findByTestId('botao-estudar')).toBeInTheDocument();
    expect(aprovacoes()).toEqual([]);
  });

  it('o banco recusou: continua na revisão, com tudo o que foi escrito', async () => {
    servidor.erroAoAprovar = { code: 'CF422', message: 'Este estudo não vale mais.' };
    montar(true, rascunho);
    fireEvent.click(screen.getByRole('button', { name: 'Aprovar e ensinar ao agente' }));
    await waitFor(() => expect(avisos.error).toHaveBeenCalled());
    expect(screen.getByLabelText('Tom da conversa')).toHaveValue('Leve.');
  });

  it('já aprendeu: corrige ou apaga', async () => {
    servidor.aprovado = { id: ESTUDO, resultado: RESULTADO };
    montar();
    expect(await screen.findByTestId('o-que-aprendeu')).toHaveTextContent('Abre sábado?');
    fireEvent.click(screen.getByRole('button', { name: 'Corrigir' }));
    expect(screen.getByRole('button', { name: 'Salvar a correção' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Apagar o que aprendeu' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Apagar' }));
    await waitFor(() => expect(aprovacoes()).toEqual([{ p_estudo: ESTUDO, p_resultado: null }]));
  });
});
