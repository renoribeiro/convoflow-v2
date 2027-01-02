/** As frases do quadro "Pagamento" da Revenda (F5), na tela do Superadmin. */
import { describe, expect, it } from 'vitest';
import { dataBr, resumoDoPagamento, type PagamentoDaRevendaLinha } from './PagamentoDaRevenda';

const base: PagamentoDaRevendaLinha = {
  revenda_id: 'aaaaaaaa-0000-4000-8000-0000000000c1',
  situacao: 'em_dia',
  em_atraso_desde: null,
  dias_de_atraso: null,
  bloqueia_em: null,
  bloqueando: false,
  contas_clientes: 3,
  contas_afetadas: 2,
  historico: [],
  avisos: [],
};

describe('resumo do pagamento', () => {
  it('em dia: quantas travariam no dia 8', () => {
    expect(resumoDoPagamento(base)).toEqual({
      selo: 'pagamento em dia',
      tom: 'success',
      frase: 'Em dia. Se atrasar, 2 Contas de cliente travam no dia 8 do atraso.',
    });
  });

  it('na tolerância: o dia, o último dia livre e o dia do bloqueio', () => {
    const r = resumoDoPagamento({
      ...base, situacao: 'em_atraso', em_atraso_desde: '2026-11-26', dias_de_atraso: 1, bloqueia_em: '2026-12-04', contas_afetadas: 1,
    });
    expect(r.tom).toBe('warning');
    expect(r.selo).toBe('em atraso: dia 1 de 7');
    expect(r.frase).toBe('Em atraso desde 26/11/2026 (dia 1). Os clientes funcionam até 03/12/2026; em 04/12/2026, 1 Conta de cliente trava.');
  });

  it('travando: quantas e desde quando', () => {
    const r = resumoDoPagamento({
      ...base, situacao: 'em_atraso', em_atraso_desde: '2026-11-01', dias_de_atraso: 26, bloqueia_em: '2026-11-09', bloqueando: true,
    });
    expect(r).toMatchObject({ tom: 'danger', selo: 'clientes bloqueados' });
    expect(r.frase).toBe('Em atraso desde 01/11/2026 (dia 26). 2 Contas de cliente travadas desde 09/11/2026.');
  });

  it('data brasileira; vazio sem data', () => {
    expect(dataBr('2026-12-04')).toBe('04/12/2026');
    expect(dataBr(null)).toBe('');
  });
});
