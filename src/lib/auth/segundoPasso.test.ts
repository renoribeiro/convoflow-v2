import { describe, expect, it, vi } from 'vitest';
import type { Session } from '@supabase/supabase-js';
import {
  CODIGO_ERRADO,
  CODIGO_ERRO_GENERICO,
  CODIGO_INCOMPLETO,
  CODIGO_MUITAS_TENTATIVAS,
  celularesConfirmados,
  conferirEmAlgumCelular,
  esperaOCodigo,
  limparCodigo,
  mensagemDoErroDoCodigo,
  nivelDoToken,
} from './segundoPasso';

/** Token inventado: só o corpo importa (o site não confere a assinatura). */
const token = (corpo: Record<string, unknown>) =>
  `cabeca.${btoa(JSON.stringify(corpo)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.assinatura`;

const sessao = (aal: string, fatores: Array<{ status: string; factor_type?: string }>): Session =>
  ({
    access_token: token({ aal, sub: 'aaaaaaaa-0000-4000-8000-000000000001' }),
    user: {
      id: 'aaaaaaaa-0000-4000-8000-000000000001',
      factors: fatores.map((f, i) => ({
        id: `aaaaaaaa-0000-4000-8000-00000000f00${i}`,
        factor_type: f.factor_type ?? 'totp',
        status: f.status,
        created_at: '',
        updated_at: '',
      })),
    },
  }) as unknown as Session;

describe('nível da sessão, lido do token', () => {
  it('lê aal1 e aal2', () => {
    expect(nivelDoToken(token({ aal: 'aal1' }))).toBe('aal1');
    expect(nivelDoToken(token({ aal: 'aal2' }))).toBe('aal2');
  });
  it('token ilegível ou sem aal devolve null', () => {
    expect(nivelDoToken(undefined)).toBeNull();
    expect(nivelDoToken('sem-pontos')).toBeNull();
    expect(nivelDoToken('a.@@@.b')).toBeNull();
    expect(nivelDoToken(token({}))).toBeNull();
  });
});

describe('quando a entrada espera o código', () => {
  it('sem celular confirmado: nunca, mesmo no nível 1', () => {
    expect(esperaOCodigo(sessao('aal1', []))).toBe(false);
    expect(esperaOCodigo(sessao('aal1', [{ status: 'unverified' }]))).toBe(false);
  });
  it('com celular confirmado e nível 1: espera', () => {
    expect(esperaOCodigo(sessao('aal1', [{ status: 'verified' }]))).toBe(true);
  });
  it('com celular confirmado e nível 2: não espera mais', () => {
    expect(esperaOCodigo(sessao('aal2', [{ status: 'verified' }]))).toBe(false);
  });
  it('token ilegível com celular: na dúvida, pede o código', () => {
    const s = sessao('aal2', [{ status: 'verified' }]);
    expect(esperaOCodigo({ ...s, access_token: 'quebrado' })).toBe(true);
  });
  it('sem sessão: nada a esperar', () => {
    expect(esperaOCodigo(null)).toBe(false);
  });
  it('só conta aplicativo (totp) confirmado', () => {
    const s = sessao('aal1', [{ status: 'verified', factor_type: 'phone' }, { status: 'verified' }, { status: 'unverified' }]);
    expect(celularesConfirmados(s)).toHaveLength(1);
  });
});

describe('frases do código', () => {
  it('código errado ou vencido', () => {
    expect(mensagemDoErroDoCodigo({ code: 'mfa_verification_failed', message: 'Invalid TOTP code entered' })).toBe(CODIGO_ERRADO);
    expect(mensagemDoErroDoCodigo({ code: 'mfa_challenge_expired' })).toBe(CODIGO_ERRADO);
  });
  it('excesso de tentativas', () => {
    expect(mensagemDoErroDoCodigo({ status: 429, message: 'x' })).toBe(CODIGO_MUITAS_TENTATIVAS);
  });
  it('outro erro nunca aparece cru', () => {
    expect(mensagemDoErroDoCodigo({ message: 'Internal Server Error' })).toBe(CODIGO_ERRO_GENERICO);
  });
  it('limpa o que não é dígito e corta em 6', () => {
    expect(limparCodigo('12 34-56789')).toBe('123456');
  });
});

describe('conferir em algum celular', () => {
  it('código incompleto nem chega ao servidor', async () => {
    const mfa = { challengeAndVerify: vi.fn() };
    expect(await conferirEmAlgumCelular(mfa, [{ id: 'a' }], '123')).toBe(CODIGO_INCOMPLETO);
    expect(mfa.challengeAndVerify).not.toHaveBeenCalled();
  });
  it('tenta o segundo celular quando o primeiro recusa', async () => {
    const mfa = {
      challengeAndVerify: vi
        .fn()
        .mockResolvedValueOnce({ error: { code: 'mfa_verification_failed' } })
        .mockResolvedValueOnce({ error: null }),
    };
    expect(await conferirEmAlgumCelular(mfa, [{ id: 'a' }, { id: 'b' }], '123456')).toBeNull();
    expect(mfa.challengeAndVerify).toHaveBeenNthCalledWith(2, { factorId: 'b', code: '123456' });
  });
  it('todos recusam: frase do código errado', async () => {
    const mfa = { challengeAndVerify: vi.fn().mockResolvedValue({ error: { code: 'mfa_verification_failed' } }) };
    expect(await conferirEmAlgumCelular(mfa, [{ id: 'a' }, { id: 'b' }], '123456')).toBe(CODIGO_ERRADO);
  });
  it('excesso de tentativas para na hora', async () => {
    const mfa = { challengeAndVerify: vi.fn().mockResolvedValue({ error: { status: 429 } }) };
    expect(await conferirEmAlgumCelular(mfa, [{ id: 'a' }, { id: 'b' }], '123456')).toBe(CODIGO_MUITAS_TENTATIVAS);
    expect(mfa.challengeAndVerify).toHaveBeenCalledTimes(1);
  });
});
