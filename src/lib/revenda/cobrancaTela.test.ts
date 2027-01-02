/**
 * As regras de tela da cobrança da Revenda (F4): leitura defensiva do resumo,
 * a frase do plano, o que falta para criar a assinatura e o preço digitado.
 */
import { describe, expect, it } from 'vitest';
import { centavosDigitados, etapaDaCobranca, fraseDaMarca, fraseDoPlano, lerPrecoPadrao, lerResumo, reais, type ResumoDaCobranca } from './cobranca';

const ALFA = 'acacacac-0000-4000-8000-000000000001';

const base = (extra: Partial<ResumoDaCobranca> = {}): ResumoDaCobranca => ({
  revendaId: ALFA,
  configurado: true,
  marcaCentavos: 29_900,
  atacadoCentavos: 4_990,
  atacadoOrigem: null,
  padraoCentavos: null,
  contasAtivas: 3,
  contasCobradas: 3,
  dadosFiscais: true,
  temCliente: true,
  cartao: { marca: 'visa', final: '4242' },
  assinatura: null,
  proximaFatura: null,
  faturas: [],
  pendente: { sincronizar: false, erro: null },
  historicoDoPreco: [],
  ...extra,
});

describe('lerResumo: o que não tem a forma certa some', () => {
  it('resumo bom', () => {
    const r = lerResumo({
      revendaId: ALFA, configurado: true, marcaCentavos: 29900, atacadoCentavos: 4990, contasAtivas: 3, contasCobradas: 3,
      dadosFiscais: true, temCliente: true, cartao: { marca: 'visa', final: '4242' },
      assinatura: { situacao: 'active', periodoFim: '2026-12-30T10:00:00Z', cancelaNoFim: false },
      proximaFatura: { centavos: 44870, em: '2026-12-30T11:00:00Z', contas: 3 },
      faturas: [{ id: 'in_FAKE', situacao: 'paid', valorCentavos: 39880, pagoCentavos: 39880, link: 'https://invoice.stripe.com/i/FAKE', contas: 2 }],
      pendente: { sincronizar: false, erro: null },
    });
    expect(r).toMatchObject({ contasAtivas: 3, proximaFatura: { centavos: 44870 }, cartao: { final: '4242' } });
    expect(r?.faturas[0]).toMatchObject({ id: 'in_FAKE', situacao: 'paid', valorCentavos: 39880, contas: 2 });
  });
  it('sem Revenda válida: null', () => {
    expect(lerResumo(null)).toBeNull();
    expect(lerResumo({ revendaId: 'x' })).toBeNull();
  });
  it('fatura com situação estranha ou rascunho some; link que não é https some', () => {
    const r = lerResumo({
      revendaId: ALFA,
      faturas: [
        { id: 'in_1', situacao: 'draft', valorCentavos: 1 },
        { id: 'in_2', situacao: 'open', valorCentavos: 2, link: 'javascript:alert(1)' },
      ],
    });
    expect(r?.faturas).toHaveLength(1);
    expect(r?.faturas[0]).toMatchObject({ id: 'in_2', link: null });
  });
  it('sem o preço da marca vindo do servidor: nenhum valor inventado', () => {
    expect(lerResumo({ revendaId: ALFA })?.marcaCentavos).toBeNull();
  });
  it('origem do preço: só proprio ou padrao; histórico aceita a volta ao padrão (depois vazio)', () => {
    const r = lerResumo({
      revendaId: ALFA, atacadoCentavos: 4990, atacadoOrigem: 'padrao', padraoCentavos: 4990,
      historicoDoPreco: [{ antes: 5990, depois: null, em: '2026-12-18T10:00:00Z', nota: null }, { antes: null, depois: 5990, em: '2026-12-01T10:00:00Z' }],
    });
    expect(r).toMatchObject({ atacadoOrigem: 'padrao', padraoCentavos: 4990 });
    expect(r?.historicoDoPreco).toEqual([
      { antes: 5990, depois: null, em: '2026-12-18T10:00:00Z', nota: null },
      { antes: null, depois: 5990, em: '2026-12-01T10:00:00Z', nota: null },
    ]);
    expect(lerResumo({ revendaId: ALFA, atacadoOrigem: 'outra' })?.atacadoOrigem).toBeNull();
  });
});

describe('preço padrão por Conta', () => {
  it('leitura defensiva', () => {
    expect(lerPrecoPadrao({ configurado: true, centavos: 4990, seguem: 2, comPrecoProprio: 1, historico: [{ antes: null, depois: 4990, em: '2026-12-18T10:00:00Z' }] }))
      .toEqual({ configurado: true, centavos: 4990, mudadoEm: null, seguem: 2, comPrecoProprio: 1, historico: [{ antes: null, depois: 4990, em: '2026-12-18T10:00:00Z', nota: null }] });
    expect(lerPrecoPadrao({ centavos: -1 })).toMatchObject({ centavos: null, seguem: 0, configurado: false });
    expect(lerPrecoPadrao(null)).toBeNull();
  });
});

describe('fraseDaMarca: o valor vem do Stripe, nunca escrito à mão', () => {
  it('com o valor', () => expect(fraseDaMarca(29_900)).toBe(`${reais(29_900)} por mês pela marca`));
  it('sem o valor, sem número', () => expect(fraseDaMarca(null)).toBe('A mensalidade da marca'));
});

describe('fraseDoPlano', () => {
  it('R$ 299 da marca + 3 Contas x R$ 49,90', () => {
    expect(fraseDoPlano(base())).toBe(`${reais(29900)} da marca + 3 Contas x ${reais(4990)} = ${reais(44870)} por mês`);
  });
  it('1 Conta no singular', () => {
    expect(fraseDoPlano(base({ contasAtivas: 1 }))).toContain('1 Conta x');
  });
  it('sem preço por Conta ainda', () => {
    expect(fraseDoPlano(base({ atacadoCentavos: null }))).toMatch(/ainda não definido/);
  });
  it('sem o preço da marca: sem total inventado', () => {
    expect(fraseDoPlano(base({ marcaCentavos: null }))).toBe(`A mensalidade da marca + 3 Contas x ${reais(4990)} por mês`);
    expect(fraseDoPlano(base({ marcaCentavos: null, atacadoCentavos: null }))).toMatch(/^A mensalidade da marca, mais o preço/);
  });
  it('sem hífen nem travessão', () => {
    expect(fraseDoPlano(base())).not.toMatch(/[-–—]/);
  });
});

describe('etapaDaCobranca: o que falta, na ordem', () => {
  it('servidor sem configuração', () => expect(etapaDaCobranca(base({ configurado: false }))).toBe('nao_configurado'));
  it('sem preço', () => expect(etapaDaCobranca(base({ atacadoCentavos: null }))).toBe('sem_preco'));
  it('sem dados da nota', () => expect(etapaDaCobranca(base({ dadosFiscais: false }))).toBe('sem_dados'));
  it('sem cartão', () => expect(etapaDaCobranca(base({ cartao: null }))).toBe('sem_cartao'));
  it('pronta', () => expect(etapaDaCobranca(base())).toBe('pronta_para_criar'));
  it('assinatura ativa', () => {
    expect(etapaDaCobranca(base({ assinatura: { situacao: 'active', periodoFim: null, cancelaNoFim: false } }))).toBe('ativa');
  });
  it('pagamento recusado', () => {
    expect(etapaDaCobranca(base({ assinatura: { situacao: 'past_due', periodoFim: null, cancelaNoFim: false } }))).toBe('em_atraso');
  });
  it('assinatura encerrada: pode criar outra (volta à lista do que falta)', () => {
    expect(etapaDaCobranca(base({ assinatura: { situacao: 'canceled', periodoFim: null, cancelaNoFim: false } }))).toBe('pronta_para_criar');
  });
});

describe('centavosDigitados', () => {
  it.each([
    ['49,90', 4990],
    ['49.90', 4990],
    ['R$ 49,9', 4990],
    ['1.000,00', 100000],
    ['100', 10000],
    ['', null],
    ['1,234', null],
  ])('%s', (entrada, esperado) => {
    expect(centavosDigitados(entrada)).toBe(esperado);
  });
});
