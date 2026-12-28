/**
 * A busca por trechos (supabase/functions/_shared/ia/busca.ts) com a IA
 * simulada: o agente que sabe demais lê só o que fala do assunto. A busca do
 * banco, e o isolamento entre Lojas, estão em docs/teste_agentes_ia_fase4.sql.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  LETRAS_DO_TRECHO,
  TRECHOS_POR_PERGUNTA,
  buscarNoQueSabe,
  dividirEmTrechos,
  textoDaBusca,
  vetorParaOBanco,
  type DependenciasDaBusca,
  type ItemParaPreparar,
} from '../../../supabase/functions/_shared/ia/busca.ts';
import { ligarBusca } from '../../../supabase/functions/_shared/ia/busca-no-banco.ts';
import { criarGateway } from '../../../supabase/functions/_shared/ia/provedores/gateway.ts';
import { criarIASimulada } from '../../../supabase/functions/_shared/ia/provedores/simulada.ts';
import type { MensagemDaConversa, ProvedorDeIA } from '../../../supabase/functions/_shared/ia/chamar-ia.ts';

const cliente = (texto: string): MensagemDaConversa => ({ de: 'cliente', texto });

/** Um banco de mentira: guarda os trechos e acha os mais parecidos pelo vetor (ou pelas palavras). */
function banco(itens: Array<Pick<ItemParaPreparar, 'id' | 'conteudo'> & { titulo?: string | null }>, provedor: ProvedorDeIA | null = criarIASimulada()) {
  const trechos = new Map<string, Array<{ texto: string; vetor: string | null }>>();
  const passos: string[] = [];
  const deps: DependenciasDaBusca = {
    provedor,
    aPreparar: vi.fn(async () =>
      itens
        .filter((i) => !trechos.get(i.id)?.some((t) => t.vetor))
        .map((i) => ({ titulo: null, versao: 'v1', ...i, tem_trechos: trechos.has(i.id) })),
    ),
    gravar: vi.fn(async (id, _v, t) => {
      passos.push('gravou');
      trechos.set(id, t);
    }),
    registrarGasto: vi.fn(async () => void passos.push('gasto')),
    buscar: vi.fn(async (texto, vetor, limite) => {
      const v = vetor ? (JSON.parse(vetor) as number[]) : null;
      const nota = (t: { texto: string; vetor: string | null }) =>
        v && t.vetor
          ? (JSON.parse(t.vetor) as number[]).reduce((s, x, k) => s + x * (v[k] ?? 0), 0)
          : texto.toLowerCase().split(/\W+/).filter((p: string) => p.length > 3 && t.texto.toLowerCase().includes(p)).length;
      return [...trechos.entries()]
        .flatMap(([item, l]) => l.map((t, ordem) => ({ item, ordem, texto: t.texto, n: nota(t) })))
        .filter((t) => t.n > 0)
        .sort((a, b) => b.n - a.n)
        .slice(0, limite);
    }),
  };
  return { deps, trechos, passos };
}

const ITENS = [
  { id: 'entrega', conteudo: 'Entregamos no sábado até as treze horas, em toda a cidade.' },
  { id: 'estacionamento', conteudo: 'O estacionamento é coberto e gratuito para clientes.' },
  { id: 'corte', conteudo: 'O corte feminino custa R$ 80 e o masculino custa R$ 50.' },
];

describe('cortar em trechos', () => {
  it('texto pequeno é um trecho só, com o título na frente', () => {
    expect(dividirEmTrechos('Sim, entregamos.', 'Vocês entregam?')).toEqual(['Vocês entregam?\nSim, entregamos.']);
    expect(dividirEmTrechos('  ', 'x')).toEqual([]);
    expect(dividirEmTrechos('Sem título')).toEqual(['Sem título']);
  });

  it('texto grande: pedaços do tamanho certo, sem perder nada e com um pouco repetido', () => {
    const frases = Array.from({ length: 400 }, (_, i) => `Esta é a frase número ${i} do texto.`);
    const partes = dividirEmTrechos(frases.join(' '));
    expect(partes.length).toBeGreaterThan(8);
    for (const p of partes) expect(p.length).toBeLessThanOrEqual(LETRAS_DO_TRECHO);
    for (const f of frases) expect(partes.some((p) => p.includes(f))).toBe(true);
    for (const p of partes.slice(0, -1)) expect(p).toMatch(/[.]$/);
    expect(partes[1]?.startsWith(partes[0]?.slice(-120) ?? '')).toBe(false);
    expect(partes[0]).toContain(partes[1]?.slice(0, 60));
  });

  it('texto sem espaço nenhum (e com emoji) também acaba, sem partir o emoji', () => {
    const partes = dividirEmTrechos('😀'.repeat(5000));
    expect(partes.length).toBeGreaterThan(5);
    for (const p of partes) expect(p.length % 2).toBe(0);
  });
});

describe('o que procurar', () => {
  it('as três últimas do cliente e a última do agente', () => {
    const t = textoDaBusca([cliente('a1'), cliente('a2'), { de: 'agente', texto: 'Temos corte e escova.' }, cliente('a3'), cliente('a4')]);
    expect(t).toBe('Temos corte e escova.\na2\na3\na4');
    expect(textoDaBusca([])).toBe('');
    expect(textoDaBusca([cliente('x'.repeat(5000))]).length).toBe(1000);
  });

  it('vetor de tamanho errado não vai para o banco', () => {
    expect(vetorParaOBanco(undefined)).toBeNull();
    expect(vetorParaOBanco([1, 2])).toBeNull();
    expect(vetorParaOBanco([NaN, ...new Array<number>(767).fill(0)])).toBeNull();
    expect(vetorParaOBanco(new Array<number>(768).fill(0.5))).toMatch(/^\[0\.5,/);
  });
});

describe('buscar', () => {
  it('prepara o que falta e traz o trecho certo primeiro', async () => {
    const b = banco(ITENS);
    const r = await buscarNoQueSabe([cliente('vocês entregam no sábado?')], b.deps);
    expect(r.split('\n\n')[0]).toContain('Entregamos no sábado');
    expect(r).not.toContain('estacionamento');
    expect(b.trechos.size).toBe(3);
    expect((await buscarNoQueSabe([cliente('quanto custa o corte?')], b.deps)).split('\n\n')[0]).toContain('R$ 80');
    // Preparado uma vez: a segunda pergunta não refaz.
    expect(b.deps.gravar).toHaveBeenCalledTimes(3);
  });

  it('nunca manda mais que o combinado para a IA', async () => {
    const b = banco(Array.from({ length: 60 }, (_, i) => ({ id: `i${i}`, conteudo: `Vestido modelo ${i} disponível.` })));
    const r = await buscarNoQueSabe([cliente('tem vestido?')], b.deps);
    expect(r.split('\n\n')).toHaveLength(TRECHOS_POR_PERGUNTA);
  });

  it('o gasto é gravado antes de o vetor ser usado', async () => {
    const b = banco([ITENS[0]!]);
    await buscarNoQueSabe([cliente('sábado')], b.deps);
    expect(b.passos).toEqual(['gasto', 'gravou', 'gasto']);
    expect(b.deps.registrarGasto).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), 'tabela');
  });

  it('gasto que não grava: nenhum vetor é usado, e a busca segue pelas palavras', async () => {
    const b = banco(ITENS);
    b.deps.registrarGasto = vi.fn(async () => Promise.reject(new Error('banco')));
    const r = await buscarNoQueSabe([cliente('entregamos sábado')], b.deps);
    expect(r).toContain('Entregamos no sábado');
    expect([...b.trechos.values()].flat().every((t) => t.vetor === null)).toBe(true);
    expect(b.deps.buscar).toHaveBeenCalledWith(expect.any(String), null, TRECHOS_POR_PERGUNTA);
  });

  it('a IA de busca falhou, ou não existe: só palavras, e na próxima tenta de novo', async () => {
    const ia = criarIASimulada();
    const b = banco(ITENS, { ...ia, embutir: () => Promise.reject(new Error('fora do ar')) });
    expect(await buscarNoQueSabe([cliente('estacionamento')], b.deps)).toContain('coberto');
    b.deps.provedor = ia;
    expect(await buscarNoQueSabe([cliente('estacionamento')], b.deps)).toContain('coberto');
    expect([...b.trechos.values()].flat().every((t) => t.vetor !== null)).toBe(true);
    const sem = banco(ITENS, null);
    expect(await buscarNoQueSabe([cliente('corte feminino')], sem.deps)).toContain('R$ 80');
  });

  it('vetor de tamanho errado: falha, não grava pela metade', async () => {
    const b = banco(ITENS, { ...criarIASimulada(), embutir: async (t) => ({ vetores: t.map(() => [1, 2, 3]), tokensEntrada: 1, custoUsd: 0, custoFonte: 'tabela' }) });
    await buscarNoQueSabe([cliente('corte')], b.deps);
    expect([...b.trechos.values()].flat().every((t) => t.vetor === null)).toBe(true);
  });

  it('pergunta sem nada parecido: nada (e o agente passa para uma pessoa)', async () => {
    const b = banco(ITENS);
    expect(await buscarNoQueSabe([cliente('xyzw')], b.deps)).toBe('');
    expect(await buscarNoQueSabe([], b.deps)).toBe('');
  });

  it('agente enorme: para de preparar no tempo e responde com o que tem', async () => {
    const b = banco(Array.from({ length: 50 }, (_, i) => ({ id: `i${i}`, conteudo: `Vestido ${i}` })));
    let t = 0;
    b.deps.agora = () => (t += 2_000);
    await buscarNoQueSabe([cliente('vestido')], b.deps);
    expect(b.trechos.size).toBeGreaterThan(0);
    expect(b.trechos.size).toBeLessThan(50);
    expect(b.deps.buscar).toHaveBeenCalled();
  });

  it('banco fora do ar: lança (o motor passa para uma pessoa)', async () => {
    const b = banco(ITENS);
    b.deps.buscar = () => Promise.reject(new Error('banco'));
    await expect(buscarNoQueSabe([cliente('corte')], b.deps)).rejects.toThrow('banco');
  });
});

describe('os fios do banco', () => {
  it('toda leitura leva a Loja e o agente; o gasto é do tipo busca', async () => {
    const chamadas: Array<[string, Record<string, unknown>]> = [];
    const rpc = async <T,>(nome: string, args: Record<string, unknown>): Promise<T> => {
      chamadas.push([nome, args]);
      return null as T;
    };
    const d = ligarBusca(rpc, { loja: 'L', agente: 'A', conversa: 'C', provedor: null });
    expect(await d.aPreparar(5)).toEqual([]);
    expect(await d.buscar('x', null, 8)).toEqual([]);
    await d.registrarGasto(100, 0.5, 'gateway');
    expect(chamadas).toEqual([
      ['agente_ia_a_indexar', { p_loja: 'L', p_agente: 'A', p_limite: 5 }],
      ['agente_ia_buscar', { p_loja: 'L', p_agente: 'A', p_texto: 'x', p_vetor: null, p_limite: 8 }],
      ['agente_ia_registrar_gasto', { p_loja: 'L', p_agente: 'A', p_conversa: 'C', p_tipo: 'busca', p_modelo: 'google/gemini-embedding-001', p_entrada: 100, p_saida: 0, p_usd: 0.5, p_modelo_pedido: 'google/gemini-embedding-001', p_fonte: 'gateway' }],
    ]);
  });
});

describe('o Gateway', () => {
  const dados = (n: number) => Response.json({ data: Array.from({ length: n }, (_, index) => ({ index, embedding: [index] })).reverse(), usage: { prompt_tokens: 1_000_000 } });

  it('pede o modelo e o tamanho certos, na ordem certa, sem guardar nada', async () => {
    const buscar = vi.fn(async () => dados(2));
    const r = await criarGateway('FAKE', buscar as never)!.embutir!(['a', 'b']);
    const [endereco, init] = buscar.mock.calls[0] as unknown as [string, RequestInit];
    expect(endereco).toBe('https://ai-gateway.vercel.sh/v1/embeddings');
    expect(JSON.parse(String(init.body))).toEqual({
      model: 'google/gemini-embedding-001', input: ['a', 'b'], dimensions: 768, providerOptions: { gateway: { zeroDataRetention: true, disallowPromptTraining: true } },
    });
    expect(r.vetores).toEqual([[0], [1]]);
    expect(r.custoUsd).toBeCloseTo(0.15);
  });

  it('servidor que só aceita um texto por vez: manda um por um; outro erro não insiste', async () => {
    const um = vi.fn(async (_u: string, init: RequestInit) => ((JSON.parse(String(init.body)) as { input: string[] }).input.length > 1 ? new Response('', { status: 400 }) : dados(1)));
    const r = await criarGateway('FAKE', um as never)!.embutir!(['a', 'b', 'c']);
    expect(r.vetores).toHaveLength(3);
    expect(um).toHaveBeenCalledTimes(4);
    const fora = vi.fn(async () => new Response('', { status: 503 }));
    await expect(criarGateway('FAKE', fora as never)!.embutir!(['a', 'b'])).rejects.toThrow('gateway 503');
    expect(fora).toHaveBeenCalledTimes(1);
  });
});
