import { describe, it, expect } from 'vitest';
import { validateFlowForPublish } from '@/lib/chatbot/flowEngine';

/**
 * Bloco solto nunca impede publicar (checkup 2026-12, item 5, pedido de 26/12).
 *
 * A estrutura abaixo imita a de um bot real em produção: 47 blocos, dos quais
 * só 8 são alcançados a partir do Início, e 39 soltos (entre eles 26 Condições,
 * 14 delas sobre uma variável que nenhum bloco grava). Os ids, as variáveis e os
 * textos são inventados; só a forma do desenho (tipos e ligações) é a mesma.
 * Tupla do bloco: [id, tipo, variável da Condição, variável que o bloco grava].
 */
type Tupla = [string, string, string | null, string | null];
const BLOCOS: Tupla[] = [
  ["n1", "send_text", null, null],
  ["n2", "send_text", null, null],
  ["n3", "ask_question", null, "var1"],
  ["n4", "condition", "var2", null],
  ["n5", "condition", "var2", null],
  ["n6", "condition", "var2", null],
  ["n7", "ask_question", null, "var2"],
  ["n8", "start", null, null],
  ["n9", "condition", "var2", null],
  ["n10", "condition", "var2", null],
  ["n11", "send_text", null, null],
  ["n12", "transfer_agent", null, null],
  ["n13", "condition", "var2", null],
  ["n14", "update_contact", null, null],
  ["n15", "condition", "var2", null],
  ["n16", "transfer_agent", null, null],
  ["n17", "condition", "var2", null],
  ["n18", "transfer_agent", null, null],
  ["n19", "condition", "var2", null],
  ["n20", "condition", "var2", null],
  ["n21", "ask_question", null, "var3"],
  ["n22", "condition", "var2", null],
  ["n23", "update_contact", null, null],
  ["n24", "condition", "var2", null],
  ["n25", "condition", "primeiro_contato", null],
  ["n26", "condition", "var4", null],
  ["n27", "ask_question", null, "var4"],
  ["n28", "condition", "var5", null],
  ["n29", "update_contact", null, null],
  ["n30", "condition", "var5", null],
  ["n31", "condition", "var5", null],
  ["n32", "condition", "var5", null],
  ["n33", "condition", "var5", null],
  ["n34", "condition", "var5", null],
  ["n35", "update_contact", null, null],
  ["n36", "condition", "var5", null],
  ["n37", "condition", "var5", null],
  ["n38", "condition", "var5", null],
  ["n39", "condition", "var5", null],
  ["n40", "condition", "var5", null],
  ["n41", "send_text", null, null],
  ["n42", "condition", "var5", null],
  ["n43", "condition", "var5", null],
  ["n44", "condition", "var5", null],
  ["n45", "send_text", null, null],
  ["n46", "send_text", null, null],
  ["n47", "end_flow", null, null],
];
const LIGACOES: Array<[string, string, string | null]> = [
  ["n25", "n27", "true"],
  ["n27", "n26", "default"],
  ["n1", "n12", "default"],
  ["n14", "n2", "default"],
  ["n2", "n18", "default"],
  ["n32", "n36", "false"],
  ["n36", "n35", "true"],
  ["n36", "n39", "false"],
  ["n39", "n35", "true"],
  ["n39", "n43", "false"],
  ["n43", "n35", "true"],
  ["n41", "n25", "default"],
  ["n28", "n35", "true"],
  ["n28", "n37", "false"],
  ["n37", "n35", "true"],
  ["n37", "n33", "false"],
  ["n11", "n16", "default"],
  ["n8", "n41", "default"],
  ["n30", "n3", "false"],
  ["n35", "n3", "default"],
  ["n26", "n46", "false"],
  ["n25", "n46", "false"],
  ["n33", "n29", "true"],
  ["n33", "n42", "false"],
  ["n42", "n29", "true"],
  ["n42", "n34", "false"],
  ["n34", "n29", "true"],
  ["n5", "n4", "false"],
  ["n45", "n47", "default"],
  ["n46", "n47", "default"],
  ["n3", "n7", "default"],
  ["n7", "n24", "default"],
  ["n24", "n21", "true"],
  ["n24", "n22", "false"],
  ["n22", "n21", "true"],
  ["n22", "n6", "false"],
  ["n34", "n40", "false"],
  ["n40", "n29", "true"],
  ["n40", "n31", "false"],
  ["n31", "n38", "false"],
  ["n38", "n35", "true"],
  ["n38", "n32", "false"],
  ["n32", "n35", "true"],
  ["n43", "n44", "false"],
  ["n44", "n35", "true"],
  ["n44", "n30", "false"],
  ["n30", "n29", "true"],
  ["n31", "n29", "true"],
  ["n17", "n14", "true"],
  ["n17", "n10", "false"],
  ["n10", "n14", "true"],
  ["n10", "n9", "false"],
  ["n9", "n14", "true"],
  ["n9", "n20", "false"],
  ["n6", "n21", "true"],
  ["n26", "n45", "true"],
  ["n6", "n15", "false"],
  ["n15", "n21", "true"],
  ["n15", "n13", "false"],
  ["n13", "n21", "true"],
  ["n13", "n19", "false"],
  ["n19", "n14", "true"],
  ["n19", "n17", "false"],
  ["n29", "n3", "default"],
  ["n23", "n1", "default"],
  ["n20", "n14", "true"],
  ["n20", "n5", "false"],
  ["n5", "n14", "true"],
  ["n4", "n14", "true"],
  ["n4", "n11", "false"],
  ["n21", "n23", "default"],
];

const INICIO = BLOCOS.find((b) => b[1] === 'start')![0];

const montar = (blocos: Tupla[] = BLOCOS, ligacoes = LIGACOES) => ({
  nodes: blocos.map(([id, tipo, variavel, grava]) => ({
    id,
    node_type: tipo as never,
    data: {
      ...(tipo === 'condition' ? { variable: variavel ?? '', operator: 'equals', value: 'sim' } : {}),
      ...(tipo === 'ask_question' ? { message: 'Pergunta inventada?', save_to_variable: grava ?? '' } : {}),
      ...(tipo === 'update_contact' ? { field: 'name', variable_name: grava ?? '' } : {}),
      ...(tipo === 'send_text' ? { message: 'Texto inventado.' } : {}),
    },
  })),
  edges: ligacoes.map(([s, t, h]) => ({ source_node_id: s, target_node_id: t, source_handle: h ?? 'default' })),
});

describe('publicar com blocos soltos', () => {
  it('a estrutura como está publica, e os blocos soltos viram aviso', () => {
    const { nodes, edges } = montar();
    const r = validateFlowForPublish(nodes, edges);
    expect(r.valid).toBe(true);
    expect(Object.keys(r.blockErrors)).toHaveLength(0);
    expect(Object.keys(r.avisos)).toHaveLength(39);
  });

  it('uma edição normal (trocar o texto de boas vindas) continua publicando', () => {
    const { nodes, edges } = montar();
    const boasVindas = nodes.find((n) => n.node_type === 'send_text' && edges.some((e) => e.target_node_id === n.id && e.source_node_id === INICIO))
      ?? nodes.find((n) => n.node_type === 'send_text')!;
    (boasVindas.data as { message: string }).message = 'Olá! Texto novo inventado.';
    expect(validateFlowForPublish(nodes, edges).valid).toBe(true);
  });

  it('bloco solto sem nenhuma saída ligada não impede publicar', () => {
    const blocos: Tupla[] = [...BLOCOS, ['solto-1', 'send_text', null, null], ['solto-2', 'condition', 'variavel_fantasma', null]];
    const { nodes, edges } = montar(blocos);
    const r = validateFlowForPublish(nodes, edges);
    expect(r.valid).toBe(true);
    expect(r.nodeErrors['solto-1']).toBeUndefined();
    expect(r.avisos['solto-1']).toMatch(/nunca roda/);
    expect(r.avisos['solto-2']).toMatch(/nunca roda/);
  });

  it('bloco alcançável sem saída continua impedindo (o cliente ficaria parado)', () => {
    const { nodes, edges } = montar();
    const alvo = edges.find((e) => e.source_node_id === INICIO)!.target_node_id;
    const semSaida = edges.filter((e) => e.source_node_id !== alvo);
    const r = validateFlowForPublish(nodes, semSaida);
    expect(r.valid).toBe(false);
    expect(r.nodeErrors[alvo]).toBeTruthy();
  });

  it('Condição alcançável sempre falsa continua impedindo; a solta não', () => {
    const { nodes, edges } = montar();
    const reach = nodes.filter((n) => n.node_type === 'condition' && !validateFlowForPublish(nodes, edges).avisos[n.id]);
    expect(reach.length).toBeGreaterThan(0);
    const alvo = reach[0]!;
    (alvo.data as { variable: string }).variable = 'variavel_fantasma';
    const r = validateFlowForPublish(nodes, edges);
    expect(r.valid).toBe(false);
    expect(r.blockErrors[alvo.id]).toContain('{variavel_fantasma}');
  });
});
