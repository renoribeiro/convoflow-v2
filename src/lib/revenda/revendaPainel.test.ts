/**
 * As decisões da função revenda-painel (F6): quem pode, a ordem criar Conta e
 * convidar o Gerente (convite que falha desfaz a Conta), e o que vai no
 * convite (o banco cria o perfil por isto).
 */
import { describe, expect, it, vi } from 'vitest';
import {
  RecusaDoPainel,
  convidarLoginDaRevenda,
  criarContaDoCliente,
  dadosFiscaisDoPedido,
  metadataDaRevenda,
  metadataDoGerente,
  pessoaDoPedido,
  recusaDoBanco,
  recusaDoConvite,
  revendaDoPedido,
  type DependenciasDoPainel,
} from '../../../supabase/functions/_shared/revenda-painel';

const ALFA = 'acacacac-0000-4000-8000-000000000001';
const BETA = 'acacacac-0000-4000-8000-000000000002';
const CONTA = 'aaaaaaaa-0000-4000-8000-000000000901';
const USUARIO = 'bbbbbbbb-0000-4000-8000-000000000031';

const FISCAIS = {
  person_type: 'cpf', tax_id: '123.456.789-09', legal_name: 'Cliente Inventado', cep: '01001-000',
  street: 'Rua Inventada', number: '10', district: 'Centro', city: 'São Paulo', state: 'SP',
  invoice_email: 'nota@cliente.example',
};
const PEDIDO = {
  acao: 'criar_conta',
  nome: '  Cliente   Novo ',
  dados_fiscais: FISCAIS,
  gerente: { email: 'Gerente@Cliente.example', nome: 'Gabi', sobrenome: 'Gerente' },
};

function deps(over: Partial<DependenciasDoPainel> = {}): DependenciasDoPainel & {
  criarConta: ReturnType<typeof vi.fn>; desfazerConta: ReturnType<typeof vi.fn>; convidar: ReturnType<typeof vi.fn>;
} {
  return {
    usuarioId: USUARIO,
    quemChama: async () => ({ superadmin: false, revendaId: ALFA }),
    criarConta: vi.fn(async () => ({ id: CONTA, erro: null })),
    desfazerConta: vi.fn(async () => true),
    convidar: vi.fn(async () => ({ ok: true })),
    sufixo: () => 'a1b2c3d4',
    ...over,
  } as never;
}

describe('quem pode', () => {
  it('Revenda age só na própria; pedir outra é recusado', () => {
    expect(revendaDoPedido({ superadmin: false, revendaId: ALFA }, undefined)).toBe(ALFA);
    expect(revendaDoPedido({ superadmin: false, revendaId: ALFA }, ALFA)).toBe(ALFA);
    expect(() => revendaDoPedido({ superadmin: false, revendaId: ALFA }, BETA)).toThrow(RecusaDoPainel);
  });
  it('login suspenso (sem Revenda) e Gerente: recusados', () => {
    expect(() => revendaDoPedido({ superadmin: false, revendaId: null }, ALFA)).toThrow(/própria Revenda/);
    expect(() => revendaDoPedido({ superadmin: false, revendaId: null }, undefined)).toThrow(/própria Revenda/);
  });
  it('Superadmin escolhe a Revenda (obrigatório)', () => {
    expect(revendaDoPedido({ superadmin: true, revendaId: null }, BETA)).toBe(BETA);
    expect(() => revendaDoPedido({ superadmin: true, revendaId: null }, undefined)).toThrow(/Escolha a Revenda/);
  });
});

describe('criar a Conta do cliente', () => {
  it('cria pela porta do banco com quem pediu e convida o Gerente da Conta nova', async () => {
    const d = deps();
    const r = await criarContaDoCliente(d, PEDIDO);
    expect(r).toEqual({ ok: true, conta_id: CONTA, gerente_email: 'gerente@cliente.example' });
    expect(d.criarConta).toHaveBeenCalledWith(expect.objectContaining({
      revenda: ALFA, por: USUARIO, nome: 'Cliente Novo', slug: 'cliente-novo-a1b2c3d4',
    }));
    const dados = d.criarConta.mock.calls[0]?.[0].dados;
    expect(dados).toMatchObject({ tax_id: '12345678909', cep: '01001000', person_type: 'cpf' });
    expect(d.convidar).toHaveBeenCalledWith('gerente@cliente.example', {
      first_name: 'Gabi', last_name: 'Gerente', role: 'gerente', tenant_id: CONTA, parent_id: null,
      status: 'pending', invite_intent_active: true,
    });
    expect(d.desfazerConta).not.toHaveBeenCalled();
  });

  it('convite que falha desfaz a Conta (nada de Conta sem dono)', async () => {
    const d = deps({ convidar: vi.fn(async () => ({ ok: false, erro: { message: 'A user with this email address has already been registered' } })) } as never);
    await expect(criarContaDoCliente(d, PEDIDO)).rejects.toMatchObject({ status: 409, codigo: 'email_em_uso' });
    expect(d.desfazerConta).toHaveBeenCalledWith(CONTA);
  });

  it('endereço interno repetido: tenta de novo com outro sufixo', async () => {
    const criar = vi.fn()
      .mockResolvedValueOnce({ id: null, erro: { code: '23505' } })
      .mockResolvedValueOnce({ id: CONTA, erro: null });
    const d = deps({ criarConta: criar } as never);
    await criarContaDoCliente(d, PEDIDO);
    expect(criar).toHaveBeenCalledTimes(2);
  });

  it('o banco recusa (Revenda de outro, documento errado): frase do banco, sem convite', async () => {
    const d = deps({ criarConta: vi.fn(async () => ({ id: null, erro: { code: '42501', message: 'Só a própria Revenda, com login ativo, cria Contas para ela.' } })) } as never);
    await expect(criarContaDoCliente(d, PEDIDO)).rejects.toMatchObject({ status: 403 });
    expect(d.convidar).not.toHaveBeenCalled();
    const d2 = deps({ criarConta: vi.fn(async () => ({ id: null, erro: { code: '22023', message: 'CPF inválido: confira os números.' } })) } as never);
    await expect(criarContaDoCliente(d2, PEDIDO)).rejects.toMatchObject({ status: 400, message: 'CPF inválido: confira os números.' });
  });

  it('faltou dado: recusa antes de criar qualquer coisa', async () => {
    const d = deps();
    await expect(criarContaDoCliente(d, { ...PEDIDO, nome: 'x' })).rejects.toMatchObject({ codigo: 'nome_da_conta' });
    await expect(criarContaDoCliente(d, { ...PEDIDO, gerente: { email: 'sem arroba', nome: 'Gabi' } })).rejects.toMatchObject({ codigo: 'email' });
    await expect(criarContaDoCliente(d, { ...PEDIDO, dados_fiscais: { ...FISCAIS, street: '' } })).rejects.toMatchObject({ codigo: 'dados_fiscais' });
    expect(d.criarConta).not.toHaveBeenCalled();
  });

  it('login suspenso: recusado antes do banco', async () => {
    const d = deps({ quemChama: async () => ({ superadmin: false, revendaId: null }) });
    await expect(criarContaDoCliente(d, PEDIDO)).rejects.toMatchObject({ status: 403 });
    expect(d.criarConta).not.toHaveBeenCalled();
  });
});

describe('convidar login da Revenda', () => {
  it('o convite leva a Revenda e nenhuma Conta', async () => {
    const d = deps();
    await convidarLoginDaRevenda(d, { email: 'nova@alfa.example', nome: 'Nina', sobrenome: 'Nova' });
    expect(d.convidar).toHaveBeenCalledWith('nova@alfa.example', {
      first_name: 'Nina', last_name: 'Nova', role: 'revenda', revenda_id: ALFA, status: 'pending', invite_intent_active: true,
    });
    expect(metadataDaRevenda(ALFA, pessoaDoPedido({ email: 'a@b.example', nome: 'Ana' }))).not.toHaveProperty('tenant_id');
  });
  it('Revenda não convida login para outra Revenda', async () => {
    await expect(convidarLoginDaRevenda(deps(), { revenda_id: BETA, email: 'x@y.example', nome: 'Xis' })).rejects.toMatchObject({ status: 403 });
  });
});

describe('leituras e frases', () => {
  it('dados fiscais só com os campos conhecidos', () => {
    const d = dadosFiscaisDoPedido({ ...FISCAIS, tenant_id: 'outra', extra: 'x' }) as Record<string, unknown>;
    expect(d).not.toHaveProperty('tenant_id');
    expect(d).not.toHaveProperty('extra');
  });
  it('metadata do Gerente: sempre Gerente da Conta nova, sem superior', () => {
    expect(metadataDoGerente(CONTA, { email: 'a@b.example', nome: 'Ana', sobrenome: '' })).toMatchObject({ role: 'gerente', tenant_id: CONTA, parent_id: null });
  });
  it('erros desconhecidos não vazam texto do banco', () => {
    expect(recusaDoBanco({ code: 'XX000', message: 'detalhe interno' }).message).toBe('Não deu certo agora. Tente de novo em alguns minutos.');
    expect(recusaDoConvite({ message: 'smtp down' }).status).toBe(502);
  });
  it('frases sem hífen nem travessão', () => {
    for (const m of [
      recusaDoBanco(null).message,
      recusaDoConvite({ message: 'exists' }).message,
      recusaDoConvite(null).message,
    ]) expect(m).not.toMatch(/[-–—]/);
  });
});
