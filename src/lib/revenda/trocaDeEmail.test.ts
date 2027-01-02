/**
 * F7, sobras da F6: reenviar o convite do Gerente e trocar o email dele pelo
 * painel da Revenda (função revenda-painel). Convite pendente: o email muda e
 * o convite vai para o novo. Gerente que já entrou: duas confirmações (email
 * novo e Gerente de hoje), emails com a marca da Revenda, nada da outra marca
 * nem do ConvoFlow. Valores inventados; nada toca a rede.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  CODIGO_DA_TROCA,
  RecusaDoPainel,
  confirmarTrocaDeEmail,
  reenviarConvite,
  trocarEmailDoGerente,
  type DependenciasDaConfirmacao,
  type DependenciasDaConta,
  type GerenteDaConta,
} from '../../../supabase/functions/_shared/revenda-painel';
import {
  emailDaTrocaParaOAtual,
  emailDaTrocaParaONovo,
  type EmailMontado,
} from '../../../supabase/functions/_shared/emails-de-acesso';
import { marcaNaMensagem } from '../../../supabase/functions/_shared/marca-nas-mensagens';

const ALFA = 'acacacac-0000-4000-8000-000000000001';
const BETA = 'acacacac-0000-4000-8000-000000000002';
const CONTA = 'aaaaaaaa-0000-4000-8000-000000000901';
const CONTA_BETA = 'aaaaaaaa-0000-4000-8000-000000000902';
const USUARIO = 'bbbbbbbb-0000-4000-8000-000000000031';
const CTX = { supabaseUrl: 'https://projeto-teste.supabase.co', siteConvoFlow: 'https://site-teste.example' };
const MARCA_ALFA = marcaNaMensagem({
  nome: 'Alfa Atende', logo_path: `${ALFA}/logo.png`, cor_primaria: '#1d4ed8', cor_secundaria: '#f59e0b',
  email_suporte: 'suporte@alfa.revenda-teste.example', dominio: 'app.alfa.revenda-teste.example',
}, CTX);

const gerente = (extra: Partial<GerenteDaConta> = {}): GerenteDaConta => ({
  perfilId: 'abababab-0000-4000-8000-000000000012', userId: 'bbbbbbbb-0000-4000-8000-000000000012',
  status: 'active', email: 'gerente.alfa@revenda-teste.example', nome: 'Gabi', sobrenome: 'Gerente', revendaId: ALFA,
  ...extra,
});

function deps(over: Partial<DependenciasDaConta> = {}) {
  let n = 0;
  const d = {
    usuarioId: USUARIO,
    quemChama: async () => ({ superadmin: false, revendaId: ALFA }),
    criarConta: vi.fn(),
    desfazerConta: vi.fn(),
    convidar: vi.fn(async () => ({ ok: true })),
    sufixo: () => 'a1b2c3d4',
    conferirConta: vi.fn(async (c: string) => {
      if (c !== CONTA) throw new RecusaDoPainel(403, 'sem_permissao', 'Esta Conta não é de um cliente da sua Revenda.');
    }),
    gerenteDaConta: vi.fn(async () => gerente()),
    emailEmUso: vi.fn(async () => false),
    trocarEmailDoLogin: vi.fn(async () => ({ ok: true })),
    registrar: vi.fn(async () => {}),
    pedirTroca: vi.fn(async () => 'cccccccc-0000-4000-8000-000000000001'),
    cancelarTroca: vi.fn(async () => {}),
    marcaDaConta: vi.fn(async () => MARCA_ALFA),
    enviarEmail: vi.fn(async () => {}),
    gerarCodigo: () => `codigo${++n}`.padEnd(43, 'x'),
    hashDoCodigo: async (c: string) => `hash-de-${c}`,
    ...over,
  };
  return d as typeof d & DependenciasDaConta;
}

const recusa = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e instanceof RecusaDoPainel ? `${e.status}:${e.codigo}` : String(e);
  }
  return 'passou';
};

describe('reenviar o convite do Gerente', () => {
  it('convite pendente: o mesmo email recebe o convite de novo, com o perfil certo, e fica registrado', async () => {
    const d = deps({ gerenteDaConta: vi.fn(async () => gerente({ status: 'pending' })) });
    const r = await reenviarConvite(d, { conta_id: CONTA });
    expect(r).toEqual({ ok: true, situacao: 'convite_reenviado', email: 'gerente.alfa@revenda-teste.example' });
    expect(d.convidar).toHaveBeenCalledWith('gerente.alfa@revenda-teste.example',
      expect.objectContaining({ role: 'gerente', tenant_id: CONTA, status: 'pending' }));
    expect(d.registrar).toHaveBeenCalledWith(ALFA, CONTA, 'convite_reenviado');
  });

  it('Gerente que já entrou: não há convite para reenviar', async () => {
    const d = deps();
    expect(await recusa(reenviarConvite(d, { conta_id: CONTA }))).toBe('409:ja_entrou');
    expect(d.convidar).not.toHaveBeenCalled();
  });

  it('Conta de outra Revenda: recusada antes de olhar o Gerente', async () => {
    const d = deps();
    expect(await recusa(reenviarConvite(d, { conta_id: CONTA_BETA }))).toBe('403:sem_permissao');
    expect(d.gerenteDaConta).not.toHaveBeenCalled();
  });

  it('Gerente de Conta e login sem Revenda: recusados', async () => {
    const d = deps({ quemChama: async () => ({ superadmin: false, revendaId: null }) });
    expect(await recusa(reenviarConvite(d, { conta_id: CONTA }))).toBe('403:so_revenda');
    expect(await recusa(reenviarConvite(deps(), { conta_id: CONTA, revenda_id: BETA }))).toBe('403:so_revenda');
  });
});

describe('trocar o email do Gerente', () => {
  it('convite pendente: o email muda e o convite vai para o novo (sem confirmar no Auth)', async () => {
    const d = deps({ gerenteDaConta: vi.fn(async () => gerente({ status: 'pending' })) });
    const r = await trocarEmailDoGerente(d, { conta_id: CONTA, email: '  Novo.Gerente@Cliente.example ' });
    expect(r).toEqual({ ok: true, situacao: 'convite_enviado', email: 'novo.gerente@cliente.example' });
    expect(d.trocarEmailDoLogin).toHaveBeenCalledWith(gerente().userId, 'novo.gerente@cliente.example', false);
    expect(d.convidar).toHaveBeenCalledWith('novo.gerente@cliente.example', expect.objectContaining({ tenant_id: CONTA }));
    expect(d.registrar).toHaveBeenCalledWith(ALFA, CONTA, 'email_trocado');
    expect(d.pedirTroca).not.toHaveBeenCalled();
  });

  it('convite pendente que não sai: o email volta a ser o de antes', async () => {
    const d = deps({
      gerenteDaConta: vi.fn(async () => gerente({ status: 'pending' })),
      convidar: vi.fn(async () => ({ ok: false, erro: { message: 'falhou' } })),
    });
    expect(await recusa(trocarEmailDoGerente(d, { conta_id: CONTA, email: 'novo@cliente.example' }))).toBe('502:convite');
    expect(d.trocarEmailDoLogin).toHaveBeenLastCalledWith(gerente().userId, 'gerente.alfa@revenda-teste.example', false);
    expect(d.registrar).not.toHaveBeenCalled();
  });

  it('Gerente que já entrou: nada muda no Auth; dois emails com a marca, um para cada lado', async () => {
    const d = deps();
    const r = await trocarEmailDoGerente(d, { conta_id: CONTA, email: 'novo@cliente.example' });
    expect(r).toEqual({ ok: true, situacao: 'aguardando_confirmacao', email: 'novo@cliente.example' });
    expect(d.trocarEmailDoLogin).not.toHaveBeenCalled();
    expect(d.pedirTroca).toHaveBeenCalledWith({
      contaId: CONTA, emailNovo: 'novo@cliente.example',
      hashNovo: `hash-de-${'codigo1'.padEnd(43, 'x')}`, hashAtual: `hash-de-${'codigo2'.padEnd(43, 'x')}`,
    });
    const chamadas = vi.mocked(d.enviarEmail).mock.calls;
    const paraNovo = chamadas[0]![0] as EmailMontado;
    const paraAtual = chamadas[1]![0] as EmailMontado;
    expect(paraNovo.para).toBe('novo@cliente.example');
    expect(paraAtual.para).toBe('gerente.alfa@revenda-teste.example');
    // Cada email leva só o código do lado dele, no domínio da marca.
    expect(paraNovo.html).toContain(`https://app.alfa.revenda-teste.example/confirmar-email?codigo=${'codigo1'.padEnd(43, 'x')}`);
    expect(paraNovo.html).not.toContain('codigo2');
    expect(paraAtual.html).toContain(`codigo=${'codigo2'.padEnd(43, 'x')}`);
    expect(paraAtual.texto).toContain('novo@cliente.example');
    for (const e of [paraNovo, paraAtual]) {
      expect(e.html).toContain('Alfa Atende');
      expect(`${e.assunto} ${e.html} ${e.texto}`).not.toMatch(/ConvoFlow|Beta/);
    }
  });

  it('email que falha: o pedido é cancelado e nada muda', async () => {
    const d = deps({ enviarEmail: vi.fn(async () => { throw new Error('sem envio'); }) });
    expect(await recusa(trocarEmailDoGerente(d, { conta_id: CONTA, email: 'novo@cliente.example' }))).toBe('502:email');
    expect(d.cancelarTroca).toHaveBeenCalledWith('cccccccc-0000-4000-8000-000000000001');
  });

  it('recusas: email inválido, o mesmo de hoje, já em uso, Conta de outra Revenda', async () => {
    expect(await recusa(trocarEmailDoGerente(deps(), { conta_id: CONTA, email: 'sem-arroba' }))).toBe('400:email');
    expect(await recusa(trocarEmailDoGerente(deps(), { conta_id: CONTA, email: 'GERENTE.alfa@revenda-teste.example' }))).toBe('400:mesmo_email');
    expect(await recusa(trocarEmailDoGerente(deps({ emailEmUso: vi.fn(async () => true) }), { conta_id: CONTA, email: 'x@cliente.example' })))
      .toBe('409:email_em_uso');
    const d = deps();
    expect(await recusa(trocarEmailDoGerente(d, { conta_id: CONTA_BETA, email: 'x@cliente.example' }))).toBe('403:sem_permissao');
    expect(d.pedirTroca).not.toHaveBeenCalled();
    expect(await recusa(trocarEmailDoGerente(d, { conta_id: 'nao-e-uuid', email: 'x@cliente.example' }))).toBe('400:conta');
  });
});

describe('confirmar a troca (sem login)', () => {
  const CODIGO = 'A'.repeat(43);
  function conf(r: Awaited<ReturnType<DependenciasDaConfirmacao['confirmar']>>, over: Partial<DependenciasDaConfirmacao> = {}) {
    return {
      hashDoCodigo: async (c: string) => `h-${c}`,
      confirmar: vi.fn(async () => r),
      trocarEmailDoLogin: vi.fn(async () => ({ ok: true })),
      encerrarSessoes: vi.fn(async () => {}),
      trocaAplicada: vi.fn(async () => {}),
      ...over,
    };
  }

  it('o código tem a forma certa (32 bytes em base64url)', () => {
    expect(CODIGO_DA_TROCA.test(CODIGO)).toBe(true);
    expect(CODIGO_DA_TROCA.test('curto')).toBe(false);
    expect(CODIGO_DA_TROCA.test(`${'A'.repeat(42)}=`)).toBe(false);
  });

  it('primeiro lado: confirmado, falta o outro; nada muda no Auth', async () => {
    const d = conf({ situacao: 'falta_outro', lado: 'novo' });
    expect(await confirmarTrocaDeEmail(d, { codigo: CODIGO })).toEqual({ ok: true, situacao: 'falta_outro', lado: 'novo' });
    expect(d.confirmar).toHaveBeenCalledWith(`h-${CODIGO}`);
    expect(d.trocarEmailDoLogin).not.toHaveBeenCalled();
  });

  it('segundo lado: troca no Auth (confirmado), derruba as sessões e fecha o pedido', async () => {
    const d = conf({ situacao: 'pronta', troca_id: 't1', user_id: 'u1', email_novo: 'novo@cliente.example' });
    expect(await confirmarTrocaDeEmail(d, { codigo: CODIGO })).toEqual({ ok: true, situacao: 'trocado' });
    expect(d.trocarEmailDoLogin).toHaveBeenCalledWith('u1', 'novo@cliente.example', true);
    expect(d.encerrarSessoes).toHaveBeenCalledWith('u1');
    expect(d.trocaAplicada).toHaveBeenCalledWith('t1');
  });

  it('Auth recusa (email passou a ter login): não fecha o pedido', async () => {
    const d = conf({ situacao: 'pronta', troca_id: 't1', user_id: 'u1', email_novo: 'novo@cliente.example' },
      { trocarEmailDoLogin: vi.fn(async () => ({ ok: false, erro: { message: 'A user with this email address has already been registered' } })) });
    expect(await recusa(confirmarTrocaDeEmail(d, { codigo: CODIGO }))).toBe('409:email_em_uso');
    expect(d.trocaAplicada).not.toHaveBeenCalled();
    expect(d.encerrarSessoes).not.toHaveBeenCalled();
  });

  it('link vencido, usado, cancelado ou estranho: a mesma recusa', async () => {
    expect(await recusa(confirmarTrocaDeEmail(conf({ situacao: 'invalido' }), { codigo: CODIGO }))).toBe('400:link_invalido');
    const d = conf({ situacao: 'pronta' });
    expect(await recusa(confirmarTrocaDeEmail(d, { codigo: "x' OR 1=1" }))).toBe('400:link_invalido');
    expect(d.confirmar).not.toHaveBeenCalled();
  });
});

describe('os emails da troca', () => {
  it('sem hífen nem travessão no texto que a pessoa lê', () => {
    for (const e of [emailDaTrocaParaONovo(MARCA_ALFA, 'n@x.example', 'c'.repeat(43)),
      emailDaTrocaParaOAtual(MARCA_ALFA, 'a@x.example', 'c'.repeat(43), 'n@x.example')]) {
      expect(`${e.assunto}\n${e.texto.replace(/https?:\/\/\S+/g, '')}`.replace(/\S+@\S+/g, '')).not.toMatch(/[-–—]/);
    }
  });
});
