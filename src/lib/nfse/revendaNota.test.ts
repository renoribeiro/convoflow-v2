/**
 * Nota fiscal da Revenda (F4, segunda parte): a mesma fila da nota das Contas
 * (supabase/functions/_shared/nfse/worker-core.ts) lendo as faturas pagas das
 * Revendas, com banco, Sefin, arquivos e email simulados em memória.
 *
 * Prova: uma nota por fatura paga, com a Revenda como tomador, o total e o
 * texto com a taxa da marca e as Contas cobradas; rodar de novo (webhook
 * repetido, ciclo repetido) não gera outra nota; faltando dado fiscal a nota
 * ESPERA (sem número, sem erro, aviso uma vez) e sai quando o dado chega; na
 * restrita só as Revendas de teste; Conta de cliente de Revenda nunca recebe
 * nota; Conta sem Revenda segue igual; o projeto de teste nunca lê nem manda
 * nada para a produção. Dados inventados.
 */
import { describe, expect, it } from 'vitest';
import { processarCobranca, rodarCicloDaRevenda, rodarDiario } from '../../../supabase/functions/_shared/nfse/worker-core.ts';
import type { Cobranca, DadosFiscais } from '../../../supabase/functions/_shared/nfse/worker-core.ts';
import { faltasNosDadosDaNota, fraseDasFaltas, motivoDoErroDaNota } from '../../../supabase/functions/_shared/nfse/revenda-nota.ts';
import { enderecoDaProducao, projetoDeProducao, recusaDaHomologacao } from '../../../supabase/functions/_shared/nfse/homologacao.ts';
import { descricaoDaNotaDaRevenda, linhaDaFatura, notaDaFatura } from '../../../supabase/functions/_shared/revenda-cobranca.ts';
import { CERTIFICADO_OK, CHAVE, CONTA_TESTE, EMITIDA, cobranca, montar } from '@/test/nfseHarness';
import type { OpcoesDoMontar } from '@/test/nfseHarness';

const REVENDA = 'acacacac-0000-4000-8000-000000000001';
const OUTRA_REVENDA = 'acacacac-0000-4000-8000-000000000002';
const CONTA_DA_REVENDA = 'aaaaaaaa-0000-4000-8000-000000000201';

const DADOS_DA_REVENDA: DadosFiscais = {
  tenant_id: REVENDA,
  person_type: 'cnpj',
  tax_id: '11222333000181',
  legal_name: 'Revenda Alfa Inventada Ltda',
  cep: '60060170',
  street: 'Rua Inventada',
  number: '10',
  complement: null,
  district: 'Centro',
  city: 'Fortaleza',
  city_ibge_code: '2304400',
  state: 'CE',
  invoice_email: 'financeiro.alfa@revenda-teste.example',
};

const TEXTO =
  'Licença de uso do software ConvoFlow para revenda com marca própria, assinatura mensal com taxa da marca de R$ 299,00. Período de 16/10/2026 a 16/11/2026. Contas de cliente cobradas: 4, a R$ 50,00 cada.';

/** Uma fatura paga da Revenda como a fila a vê (id = a fatura no Stripe, tenant_id = a Revenda). */
function fatura(id: string, extra: Partial<Cobranca> = {}): Cobranca {
  return cobranca(id, { tenant_id: REVENDA, stripe_invoice_id: id, amount_paid_cents: 49990, descricao: TEXTO, ...extra });
}

function montarRevenda(o: { faturas?: Cobranca[]; dados?: () => DadosFiscais | null; revendasTeste?: string[]; ambiente?: 'restrita' | 'producao'; consultarCnpj?: OpcoesDoMontar['consultarCnpj'] } = {}) {
  let dados: (() => DadosFiscais | null) = o.dados ?? (() => DADOS_DA_REVENDA);
  const t = montar({
    origem: 'revenda',
    ambiente: o.ambiente,
    contasTeste: o.revendasTeste ?? [REVENDA],
    cobrancas: o.faturas ?? [fatura('in_FAKEalfa1')],
    dadosDe: (id) => (id === REVENDA || id === OUTRA_REVENDA ? dados() : null),
    config: o.ambiente === 'producao' ? { emissao_producao_liberada: true } : undefined,
    consultarCnpj: o.consultarCnpj,
    respostas: {
      certificado: [CERTIFICADO_OK],
      emitir: [EMITIDA, { ...EMITIDA, chaveAcesso: '1'.repeat(50) }, { ...EMITIDA, chaveAcesso: '2'.repeat(50) }],
    },
  });
  return { ...t, trocarDados: (f: () => DadosFiscais | null) => { dados = f; } };
}

describe('nota da Revenda: uma por fatura paga', () => {
  it('emite com a Revenda como tomador, o total pago e o texto com a taxa da marca e as Contas cobradas', async () => {
    const t = montarRevenda();
    expect(await processarCobranca(t.portas, 'in_FAKEalfa1')).toBe('emitida');
    const pedido = t.chamadas.find((c) => c.acao === 'emitir')!.dados as Record<string, Record<string, unknown>>;
    expect(pedido).toMatchObject({ numero: 1, valorCentavos: 49990, descricao: TEXTO, competencia: '2026-10-16' });
    expect(pedido.tomador).toMatchObject({ tipo: 'cnpj', documento: '11222333000181', nome: 'Revenda Alfa Inventada Ltda', email: 'financeiro.alfa@revenda-teste.example' });
    expect(t.cobrancas.get('in_FAKEalfa1')!.nota_status).toBe('emitida');
    const nota = [...t.notas.values()][0]!;
    expect(nota).toMatchObject({ charge_id: 'in_FAKEalfa1', status: 'emitida', chave_acesso: CHAVE });
    expect(t.arquivos.has(`restrita/${REVENDA}/${CHAVE}.pdf`)).toBe(true);
    // Na homologação o email vai só para o endereço de teste.
    expect(t.emails[0]!.para).toEqual(['teste@example.com']);
  });

  it('duas faturas pagas = duas notas, números diferentes da mesma sequência', async () => {
    const t = montarRevenda({ faturas: [fatura('in_FAKEalfa1'), fatura('in_FAKEalfa2', { paid_at: '2026-11-16T15:00:00Z' })] });
    const r = await rodarCicloDaRevenda(t.portas);
    expect(r.emissao).toEqual({ emitida: 2 });
    expect([...t.notas.values()].map((n) => [n.charge_id, n.numero_dps])).toEqual([['in_FAKEalfa1', 1], ['in_FAKEalfa2', 2]]);
  });

  it('webhook ou ciclo repetido não gera outra nota', async () => {
    const t = montarRevenda();
    await rodarCicloDaRevenda(t.portas);
    await rodarCicloDaRevenda(t.portas);
    expect(await processarCobranca(t.portas, 'in_FAKEalfa1')).toBe('ja_finalizada');
    expect(t.chamadas.filter((c) => c.acao === 'emitir')).toHaveLength(1);
    expect(t.notas.size).toBe(1);
  });

  it('fatura de R$ 0 não entra na fila', async () => {
    const t = montarRevenda({ faturas: [fatura('in_FAKEzero', { amount_paid_cents: 0 })] });
    expect((await rodarCicloDaRevenda(t.portas)).emissao).toEqual({});
    expect(t.notas.size).toBe(0);
  });

  it('em produção também passa pela chave do dono e pela confirmação da função', async () => {
    const t = montarRevenda({ ambiente: 'producao' });
    expect(await processarCobranca(t.portas, 'in_FAKEalfa1')).toBe('emitida');
    expect(t.chamadas.map((c) => c.acao)).toEqual(['certificado', 'emitir']);
    expect(t.emails[0]!.para).toEqual(['financeiro.alfa@revenda-teste.example']);
  });
});

describe('dados fiscais faltando: a nota espera', () => {
  it('sem dados: não reserva número, não chama a Sefin, fica aguardando_dados e avisa o Superadmin uma vez', async () => {
    const t = montarRevenda({ dados: () => null });
    expect(await processarCobranca(t.portas, 'in_FAKEalfa1')).toBe('aguardando_dados');
    expect(await processarCobranca(t.portas, 'in_FAKEalfa1')).toBe('aguardando_dados');
    expect(t.notas.size).toBe(0);
    expect(t.chamadas).toHaveLength(0);
    const c = t.cobrancas.get('in_FAKEalfa1') as Cobranca & { nota_faltas?: string[] };
    expect(c.nota_status).toBe('aguardando_dados');
    expect(c.nota_faltas).toEqual(['todos os dados fiscais']);
    expect(t.avisos).toEqual(['revenda-dados:in_FAKEalfa1']);
    expect(t.avisosDetalhe[0]!.mensagem).toContain('A Revenda ainda não preencheu os dados da nota fiscal.');
    expect(t.avisosDetalhe[0]!.mensagem).toContain('Nada falhou');
  });

  it('dado incompleto diz o que falta', async () => {
    const t = montarRevenda({ dados: () => ({ ...DADOS_DA_REVENDA, cep: '600', district: ' ' }) });
    await processarCobranca(t.portas, 'in_FAKEalfa1');
    expect((t.cobrancas.get('in_FAKEalfa1') as Cobranca & { nota_faltas?: string[] }).nota_faltas).toEqual(['CEP', 'bairro']);
    expect(t.avisosDetalhe[0]!.mensagem).toContain('Falta nos dados da nota fiscal: CEP e bairro.');
  });

  it('quando os dados chegam, a nota sai no ciclo seguinte, sem pagar de novo', async () => {
    const t = montarRevenda({ dados: () => null });
    expect((await rodarCicloDaRevenda(t.portas)).emissao).toEqual({ aguardando_dados: 1 });
    t.trocarDados(() => DADOS_DA_REVENDA);
    expect((await rodarCicloDaRevenda(t.portas)).emissao).toEqual({ emitida: 1 });
    expect(t.cobrancas.get('in_FAKEalfa1')!.nota_status).toBe('emitida');
    expect(t.notas.size).toBe(1);
  });

  it('faltasNosDadosDaNota: documento do tipo errado, UF e email inválidos', () => {
    expect(faltasNosDadosDaNota(DADOS_DA_REVENDA)).toEqual([]);
    expect(faltasNosDadosDaNota({ ...DADOS_DA_REVENDA, person_type: 'cpf', state: 'Ceará', invoice_email: 'sem-arroba' })).toEqual(['CPF ou CNPJ', 'UF', 'email da nota']);
    expect(fraseDasFaltas(['CEP'])).toBe('Falta nos dados da nota fiscal: CEP.');
  });
});

describe('quem recebe nota', () => {
  it('na restrita, só as Revendas de teste', async () => {
    const t = montarRevenda({ faturas: [fatura('in_FAKEbeta1', { tenant_id: OUTRA_REVENDA })] });
    expect((await rodarCicloDaRevenda(t.portas)).emissao).toEqual({});
    expect(await processarCobranca(t.portas, 'in_FAKEbeta1')).toBe('fora_do_escopo');
    expect(t.chamadas).toHaveLength(0);
  });

  it('Conta de cliente de uma Revenda nunca recebe nota do ConvoFlow', async () => {
    const t = montar({
      contasTeste: [CONTA_DA_REVENDA],
      contasDeRevenda: [CONTA_DA_REVENDA],
      cobrancas: [cobranca('c1', { tenant_id: CONTA_DA_REVENDA })],
      dadosDe: () => ({ ...DADOS_DA_REVENDA, tenant_id: CONTA_DA_REVENDA }),
      respostas: { emitir: [EMITIDA] },
    });
    expect(await processarCobranca(t.portas, 'c1')).toBe('sem_nota');
    expect(t.cobrancas.get('c1')!.nota_status).toBe('sem_nota');
    expect(t.notas.size).toBe(0);
    expect(t.chamadas).toHaveLength(0);
  });

  it('Conta sem Revenda: a nota de sempre, com o texto de sempre', async () => {
    const t = montar({ contasDeRevenda: [CONTA_DA_REVENDA], respostas: { emitir: [EMITIDA] } });
    expect(await processarCobranca(t.portas, 'c1')).toBe('emitida');
    const pedido = t.chamadas.find((c) => c.acao === 'emitir')!.dados as Record<string, unknown>;
    expect(pedido.descricao).toBe(
      'Licença de uso do software ConvoFlow, assinatura mensal do Plano Gerente com 5 Lojas incluídas. Período de 16/10/2026 a 16/11/2026. Lojas extras: 1.',
    );
    expect(t.cobrancas.get('c1')!.tenant_id).toBe(CONTA_TESTE);
  });

  it('o ciclo das Revendas só aceita portas da Revenda', async () => {
    const t = montar();
    await expect(rodarCicloDaRevenda(t.portas)).rejects.toThrow(/não são da Revenda/);
  });
});

describe('projeto de teste: só a homologação', () => {
  it('só o Supabase da produção pode usar a produção da NFS-e', () => {
    expect(projetoDeProducao('https://pqjkuwyshybxldzpfbbs.supabase.co')).toBe(true);
    expect(projetoDeProducao('https://gojzcsmvyujtthrsqqdr.supabase.co')).toBe(false);
    expect(projetoDeProducao(undefined)).toBe(false);
  });

  it('recusa NFSE_AMBIENTE=producao e endereço da produção; aceita a função do site de teste', () => {
    const teste = 'https://convoflow-revenda-teste.vercel.app/api/nfse';
    expect(recusaDaHomologacao({ ambiente: 'producao', funcaoUrl: teste })).toMatch(/restrita/);
    expect(recusaDaHomologacao({ ambiente: 'restrita', funcaoUrl: 'https://www.convoflow.com.br/api/nfse' })).toMatch(/produção/);
    expect(recusaDaHomologacao({ ambiente: 'restrita', funcaoUrl: 'https://convoflow.com.br/api/nfse' })).toMatch(/produção/);
    expect(recusaDaHomologacao({ ambiente: 'restrita', funcaoUrl: teste })).toBeNull();
    expect(enderecoDaProducao('https://sefin.nfse.gov.br/SefinNacional/nfse')).toBe(true);
    expect(enderecoDaProducao('https://adn.nfse.gov.br/parametrizacao')).toBe(true);
    expect(enderecoDaProducao('https://sefin.producaorestrita.nfse.gov.br/SefinNacional')).toBe(false);
    expect(enderecoDaProducao('não é endereço')).toBe(true);
  });

  it('a checagem diária do projeto de teste não lê nada da produção', async () => {
    const t = montar({ soHomologacao: true, respostas: { certificado: [CERTIFICADO_OK], parametros: [{ resultado: 'ok', aderenteEmissorNacional: true }] } });
    const out = await rodarDiario(t.portas, await t.portas.banco.config());
    expect(t.chamadas.map((c) => c.acao)).not.toContain('parametros_producao');
    expect(out.prefeituraProducao).toMatch(/só fala com a homologação/);
    expect(t.avisos.some((a) => a.startsWith('fortaleza:'))).toBe(false);
  });

  it('sem a marca (produção), a checagem diária lê Fortaleza em produção como sempre', async () => {
    const t = montar({
      respostas: { certificado: [CERTIFICADO_OK], parametros: [{ resultado: 'ok', aderenteEmissorNacional: true }], parametros_producao: [{ resultado: 'ok', aderenteEmissorNacional: false }] },
    });
    await rodarDiario(t.portas, await t.portas.banco.config());
    expect(t.chamadas.map((c) => c.acao)).toContain('parametros_producao');
  });
});

describe('a fatura e as telas', () => {
  const LINHAS = {
    data: [
      { amount: 29900, quantity: 1, proration: false, price: { id: 'price_marca', product: 'prod_marca' }, period: { start: 1792170000, end: 1794848400 } },
      { amount: 20000, quantity: 4, proration: false, price: { id: 'price_conta_alfa', product: 'prod_conta' }, period: { start: 1792170000, end: 1794848400 } },
    ],
  };
  const fat = (status: string) => ({
    id: 'in_FAKEalfa9', status, amount_paid: 49900, amount_due: 49900, lines: LINHAS, created: 1792170000,
    status_transitions: { paid_at: 1792170500 },
  });
  const opcoes = (notaLigada: boolean) => ({
    revendaId: REVENDA, produtoConta: 'prod_conta', precoMarca: 'price_marca', falhouAgora: false, agora: new Date('2026-10-16T15:00:00Z'), notaLigada,
    dados: DADOS_DA_REVENDA as never,
  });

  it('o texto do serviço diz a taxa da marca, o período e as Contas cobradas com o preço por Conta', () => {
    const l = linhaDaFatura(fat('paid'), opcoes(true))!;
    expect(l.nota_status).toBe('aguardando_emissao');
    expect(l.nota_descricao).toMatch(/^Licença de uso do software ConvoFlow para revenda com marca própria, assinatura mensal com taxa da marca de R\$ 299,00\. Período de .+\. Contas de cliente cobradas: 4, a R\$ 50,00 cada\.$/);
    expect(l.nota_descricao).not.toMatch(/[‐-―-]/);
    expect(l.nota_pedido?.descricao).toBe(l.nota_descricao);
    expect(l.nota_pedido?.valorCentavos).toBe(49900);
  });

  it('nota desligada continua desligada; fatura em aberto não tem nota', () => {
    expect(linhaDaFatura(fat('paid'), opcoes(false))!.nota_status).toBe('desligada');
    expect(linhaDaFatura(fat('open'), opcoes(true))!.nota_status).toBeNull();
  });

  it('valores grandes no texto, com ponto de milhar e sem preço quando não fecha por Conta', () => {
    expect(descricaoDaNotaDaRevenda({ inicio: null, fim: null, contas: 3, marcaCentavos: 129900, contaCentavos: null })).toBe(
      'Licença de uso do software ConvoFlow para revenda com marca própria, assinatura mensal com taxa da marca de R$ 1.299,00. Contas de cliente cobradas: 3.',
    );
  });

  it('o que as telas mostram de cada nota', () => {
    const nota = (status: string, extra = {}) => ({
      revenda_fatura_id: 'in_FAKEalfa1', ambiente: 'restrita', status, numero_nfse: null, emitida_em: null, pdf_path: null,
      ultimo_erro_codigo: null, ultimo_erro_mensagem: null, ...extra,
    });
    expect(notaDaFatura({ nota_status: 'aguardando_dados', nota_faltas: ['CEP'] }, null, 'restrita')).toMatchObject({ situacao: 'aguardando_dados', motivo: 'Falta nos dados da nota fiscal: CEP.' });
    expect(notaDaFatura({ nota_status: 'emitida' }, nota('emitida', { numero_nfse: '12', pdf_path: 'restrita/x.pdf' }), 'restrita')).toMatchObject({ situacao: 'emitida', numero: '12', temPdf: true, teste: true });
    expect(notaDaFatura({ nota_status: 'erro' }, nota('erro', { ultimo_erro_codigo: 'E0240', ultimo_erro_mensagem: 'E0240: CEP não pertence ao município' }), 'restrita')).toMatchObject({
      situacao: 'erro', motivo: 'Recusada pela Prefeitura: E0240: CEP não pertence ao município',
    });
    expect(notaDaFatura({ nota_status: 'emitindo' }, null, 'restrita')).toMatchObject({ situacao: 'aguardando' });
    expect(notaDaFatura({ nota_status: null }, null, 'restrita')).toBeNull();
    expect(motivoDoErroDaNota('INCERTA', 'sem resposta da função: TimeoutError')).toMatch(/tenta de novo sozinho/);
  });
});

describe('nota da Revenda: a cidade do cadastro na Receita (E0244 e E0245)', () => {
  const CAUCAIA = {
    ok: true as const,
    fonte: 'brasilapi' as const,
    cidadeIbge: '2303709',
    endereco: { cep: '61600000', street: 'Rua Inventada', number: '5', complement: null, district: 'Centro', city: 'Caucaia', state: 'CE', city_ibge_code: '2303709' },
  };

  it('CNPJ da Revenda em outra cidade: para antes do governo e marca a nota parada nos dados da Revenda', async () => {
    const t = montarRevenda({ consultarCnpj: async () => CAUCAIA });
    expect(await processarCobranca(t.portas, 'in_FAKEalfa1')).toBe('erro');
    expect(t.chamadas.filter((c) => c.acao === 'emitir')).toHaveLength(0);
    expect([...t.notas.values()][0]).toMatchObject({ status: 'erro', ultimo_erro_codigo: 'CIDADE_DIFERENTE' });
    expect(t.dados.nota_parada_pela_cidade).toMatchObject({ codigo: 'CIDADE_DIFERENTE', pagamento: '2026-10-16' });
    expect(t.avisos).toEqual(['cidade:n1:CIDADE_DIFERENTE']);
  });

  it('recusa E0244 na fatura da Revenda: para sem tentar de novo', async () => {
    const t = montarRevenda();
    t.portas.nfse = { chamar: async (acao) => (acao === 'emitir' ? { resultado: 'rejeitada', erros: [{ codigo: 'E0244', descricao: 'município' }] } : CERTIFICADO_OK) };
    expect(await processarCobranca(t.portas, 'in_FAKEalfa1')).toBe('erro');
    const nota = [...t.notas.values()][0]!;
    expect(nota.ultimo_erro_codigo).toBe('E0244');
    expect(new Date(nota.proxima_tentativa_em!).getFullYear()).toBeGreaterThan(2030);
  });

  it('o painel diz o que fazer, em palavras simples', () => {
    for (const c of ['CIDADE_DIFERENTE', 'E0244', 'E0245']) {
      const m = motivoDoErroDaNota(c, 'E0244: O código do município informado na DPS...');
      expect(m).toContain('cadastro do CPF ou do CNPJ na Receita');
      expect(m).toContain('"Dados da nota fiscal"');
      expect(m).not.toMatch(/[-–—]/);
    }
  });
});
