/**
 * Painel da Revenda (F6): leitura defensiva das funções do banco, as frases do
 * pagamento, a porta do /revenda e a regra de que o login de Revenda não
 * alcança nenhuma tela das Contas nem capacidade nenhuma.
 */
import { describe, expect, it } from 'vitest';
import { dataCurta, fraseDoPagamento, lerContas, lerLogins, lerPainel, SITUACAO_DA_CONTA } from './painel';
import { decidirPainelDaRevenda } from './entrada';
import { decidirEntrada, type EstadoDaEntrada } from '@/lib/access/entrada';
import { TELAS, acessoATela } from '@/lib/access/telas';
import { ALL_CAPABILITIES, can, normalizeRole, resolveCapabilities, roleAtLeast, roleLabel } from '@/types/userHierarchy';

const REV = 'acacacac-0000-4000-8000-000000000001';
const CONTA = 'aaaaaaaa-0000-4000-8000-000000000201';

describe('leitura das respostas', () => {
  it('Contas: forma errada some; situação desconhecida vira ativa', () => {
    const contas = lerContas([
      { conta_id: CONTA, nome: 'Cliente Alfa', situacao: 'suspensa', lojas: 2, criada_em: '2026-11-28T10:00:00Z', gerente_email: 'g@a.example', gerente_status: 'pending' },
      { conta_id: 'nao-e-uuid', nome: 'X' },
      { conta_id: 'aaaaaaaa-0000-4000-8000-000000000202', situacao: 'qualquer', lojas: -1 },
      null,
    ]);
    expect(contas).toHaveLength(2);
    expect(contas[0]).toMatchObject({ nome: 'Cliente Alfa', situacao: 'suspensa', lojas: 2, gerenteStatus: 'pending' });
    expect(contas[1]).toMatchObject({ situacao: 'ativa', lojas: 0, nome: 'Conta sem nome' });
    expect(lerContas('erro')).toEqual([]);
  });

  it('painel: só lê a data do atraso quando em atraso', () => {
    const p = lerPainel([{ revenda_id: REV, nome: 'Alfa', pagamento_situacao: 'em_dia', em_atraso_desde: '2026-11-01', contas_total: 3, contas_ativas: 2, contas_suspensas: 1 }]);
    expect(p).toMatchObject({ emAtraso: false, emAtrasoDesde: null, contasAtivas: 2, contasSuspensas: 1 });
    expect(lerPainel([])).toBeNull();
    expect(lerPainel([{ revenda_id: 'x' }])).toBeNull();
  });

  it('logins: status desconhecido vira convite enviado', () => {
    const l = lerLogins([{ perfil_id: 'abababab-0000-4000-8000-000000000031', email: 'r@a.example', status: 'outro', sou_eu: true }]);
    expect(l[0]).toMatchObject({ status: 'pending', souEu: true });
  });
});

describe('frases', () => {
  const base = { revendaId: REV, nome: 'Alfa', emAtraso: true, emAtrasoDesde: '2026-11-25', diasDeAtraso: 3, bloqueiaEm: '2026-12-03', bloqueando: false, contasTotal: 1, contasAtivas: 1, contasSuspensas: 0 };
  it('em dia, em atraso na tolerância e bloqueando', () => {
    expect(fraseDoPagamento({ ...base, emAtraso: false })).toMatch(/em dia/);
    expect(fraseDoPagamento(base)).toContain('dia 3 de 7');
    expect(fraseDoPagamento(base)).toContain('03/12/2026');
    expect(fraseDoPagamento({ ...base, bloqueando: true })).toMatch(/bloqueadas/);
  });
  it('datas curtas', () => {
    expect(dataCurta('2026-11-28T10:00:00Z')).toBe('28/11/2026');
    expect(dataCurta(null)).toBe('');
  });
  it('sem hífen nem travessão nos textos da tela', () => {
    const textos = [
      ...Object.values(SITUACAO_DA_CONTA).flatMap((s) => [s.rotulo, s.explica]),
      fraseDoPagamento(base), fraseDoPagamento({ ...base, emAtraso: false }), fraseDoPagamento({ ...base, bloqueando: true }),
    ];
    for (const t of textos) expect(t).not.toMatch(/[-–—]/);
  });
});

describe('a porta do /revenda', () => {
  const e = { sessaoCarregando: false, temSessao: true, perfilCarregando: false, statusDoPerfil: 'active', papel: 'revenda', manutencaoLigada: false };
  it('login de Revenda ativo entra; os outros cargos voltam ao painel das Contas', () => {
    expect(decidirPainelDaRevenda(e)).toBe('painel');
    for (const papel of ['superadmin', 'gerente', 'gestor', 'atendente', null]) {
      expect(decidirPainelDaRevenda({ ...e, papel })).toBe('dashboard');
    }
  });
  it('suspenso sai, pendente vê o cadastro incompleto, sem sessão vai ao login, manutenção vale', () => {
    expect(decidirPainelDaRevenda({ ...e, statusDoPerfil: 'suspended' })).toBe('sair');
    expect(decidirPainelDaRevenda({ ...e, statusDoPerfil: 'pending' })).toBe('pendente');
    expect(decidirPainelDaRevenda({ ...e, temSessao: false })).toBe('login');
    expect(decidirPainelDaRevenda({ ...e, manutencaoLigada: true })).toBe('manutencao');
  });
  it('a porta do painel das Contas manda o login de Revenda para /revenda (e o suspenso sai antes)', () => {
    const base: EstadoDaEntrada = {
      sessaoCarregando: false, temSessao: true, perfilCarregando: false, statusDoPerfil: 'active', papel: 'revenda',
      manutencao: { carregando: false, esperaExpirou: false, ligada: false },
      acesso: { carregando: false, bloqueado: true }, modulosCarregando: false,
    };
    expect(decidirEntrada(base)).toBe('revenda');
    expect(decidirEntrada({ ...base, statusDoPerfil: 'suspended' })).toBe('sair');
  });
});

describe('o cargo revenda nas regras do site', () => {
  it('é um cargo conhecido, com rótulo, fora da ordem das Contas', () => {
    expect(normalizeRole('revenda')).toBe('revenda');
    expect(roleLabel('revenda')).toBe('Revenda');
    for (const cargo of ['atendente', 'gestor', 'gerente', 'superadmin'] as const) {
      expect(roleAtLeast('revenda', cargo)).toBe(false);
      expect(roleAtLeast(cargo, 'revenda')).toBe(false);
    }
    expect(roleAtLeast('revenda', 'revenda')).toBe(true);
    expect(normalizeRole('toString' as never)).toBeNull();
  });
  it('nenhuma capacidade dentro de Conta', () => {
    for (const c of ALL_CAPABILITIES) expect(can('revenda', c)).toBe(false);
    expect(Object.values(resolveCapabilities('revenda')).some(Boolean)).toBe(false);
  });
  it('nenhuma tela do painel das Contas, nem as que valem para todo cargo', () => {
    const capacidades = resolveCapabilities('superadmin');
    for (const t of TELAS) {
      expect(acessoATela(t, { papel: 'revenda', capacidades, moduloLigado: () => true })).toBe('sem_capacidade');
    }
  });
});
