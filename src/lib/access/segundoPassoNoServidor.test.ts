/**
 * Código do celular exigido do Superadmin nas edge functions (checkup 2026-12,
 * item 3, S02). PRONTO E DESLIGADO: só vale com o secret
 * SUPERADMIN_EXIGE_AAL2=true (docs/RUNBOOK_segundo_passo_superadmin.md).
 *
 * Provas:
 *   1. a regra: desligada não muda nada; ligada, só o Superadmin sem `aal2`
 *      é recusado;
 *   2. decidirAcessoDoChamador recusa esse Superadmin, e toda função que a
 *      chama manda o cabeçalho Authorization (sem ele, ligada, o Superadmin
 *      seria recusado sempre);
 *   3. toda função que decide "é Superadmin?" por conta própria está na lista
 *      e confere o código. Função nova que faz isso sem conferir deixa isto
 *      vermelho.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  CHAVE_SEGUNDO_PASSO,
  SEGUNDO_PASSO_CODE,
  exigeSegundoPasso,
  nivelDoToken,
  superadminSemSegundoPasso,
} from '../../../supabase/functions/_shared/segundo-passo.ts';
import { decidirAcessoDoChamador } from '../../../supabase/functions/_shared/conta-acesso.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FUNCOES = path.resolve(HERE, '..', '..', '..', 'supabase', 'functions');

const token = (aal: string) => `Bearer h.${Buffer.from(JSON.stringify({ aal })).toString('base64url')}.s`;
const ligada = (n: string) => (n === CHAVE_SEGUNDO_PASSO ? 'true' : undefined);
const desligada = () => undefined;

/** As funções que decidem "é Superadmin?" sozinhas, e conferem o código ali. */
const SO_DO_SUPERADMIN = [
  'agentes-ia-admin',
  'nfse-admin',
  'stripe-admin',
  'usage-limits',
  'dados-fiscais-receita',
  // Revenda: o Superadmin age sem Conta, então não passa por decidirAcessoDoChamador.
  'agentes-ia-complemento',
  'dominio-da-marca',
  'revenda-cobranca',
  'revenda-painel',
];

/**
 * As que também olham o cargo Superadmin, mas o poder dele passa por
 * decidirAcessoDoChamador ou por outra função (e por isso estão cobertas lá).
 */
const COBERTAS_EM_OUTRO_LUGAR: Record<string, string> = {
  'manage-user': 'chama decidirAcessoDoChamador logo depois de ler quem chama, em toda ação',
  'admin-create-user': 'repassa o pedido ao manage-user com o mesmo Authorization',
};

const funcoes = () =>
  fs
    .readdirSync(FUNCOES, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('_') && fs.existsSync(path.join(FUNCOES, d.name, 'index.ts')))
    .map((d) => d.name);
const fonte = (nome: string) => fs.readFileSync(path.join(FUNCOES, nome, 'index.ts'), 'utf8');

describe('a regra', () => {
  it('desligada (sem o secret, ou outro valor que não "true"): ninguém é recusado', () => {
    expect(exigeSegundoPasso(desligada)).toBe(false);
    expect(exigeSegundoPasso(() => 'TRUE ')).toBe(false);
    expect(exigeSegundoPasso(() => '1')).toBe(false);
    expect(superadminSemSegundoPasso('superadmin', token('aal1'), desligada)).toBe(false);
    expect(superadminSemSegundoPasso('superadmin', null, desligada)).toBe(false);
  });

  it('ligada: Superadmin com aal1, sem token ou token ilegível é recusado; com aal2 passa', () => {
    expect(superadminSemSegundoPasso('superadmin', token('aal1'), ligada)).toBe(true);
    expect(superadminSemSegundoPasso('superadmin', null, ligada)).toBe(true);
    expect(superadminSemSegundoPasso('superadmin', 'Bearer quebrado', ligada)).toBe(true);
    expect(superadminSemSegundoPasso('superadmin', token('aal2'), ligada)).toBe(false);
  });

  it('ligada: os outros cargos nunca são recusados por isso', () => {
    for (const papel of ['gerente', 'gestor', 'atendente', null]) {
      expect(superadminSemSegundoPasso(papel, token('aal1'), ligada)).toBe(false);
    }
  });

  it('lê o nível do token com ou sem "Bearer"', () => {
    expect(nivelDoToken(token('aal2'))).toBe('aal2');
    expect(nivelDoToken(token('aal1').replace('Bearer ', ''))).toBe('aal1');
    expect(nivelDoToken(undefined)).toBeNull();
  });
});

describe('decidirAcessoDoChamador', () => {
  const admin = { rpc: vi.fn().mockResolvedValue({ data: [{ unlocked: true }], error: null }) };
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('desligada: o Superadmin passa como sempre, com ou sem código', async () => {
    expect(await decidirAcessoDoChamador(admin, { role: 'superadmin' }, token('aal1'))).toEqual({ ok: true });
  });

  it('ligada: Superadmin sem código é recusado com a frase e o código próprios; com código passa', async () => {
    vi.stubGlobal('Deno', { env: { get: ligada } });
    const recusa = await decidirAcessoDoChamador(admin, { role: 'superadmin' }, token('aal1'));
    expect(recusa).toMatchObject({ ok: false, status: 403, code: SEGUNDO_PASSO_CODE });
    expect(await decidirAcessoDoChamador(admin, { role: 'superadmin' }, token('aal2'))).toEqual({ ok: true });
  });

  it('ligada: o Gerente segue a regra de sempre (Conta com acesso)', async () => {
    vi.stubGlobal('Deno', { env: { get: ligada } });
    expect(await decidirAcessoDoChamador(admin, { role: 'gerente', tenant_id: 'aaaaaaaa-0000-4000-8000-000000000c01' }, token('aal1'))).toEqual({ ok: true });
  });
});

describe('as funções', () => {
  it('toda função que chama decidirAcessoDoChamador manda o Authorization', () => {
    const semCabecalho = funcoes().filter((nome) => {
      const s = fonte(nome);
      const chamadas = s.match(/decidirAcessoDoChamador\([^)]*\)/g) ?? [];
      return chamadas.some((c) => !c.includes("req.headers.get('Authorization')"));
    });
    expect(semCabecalho).toEqual([]);
  });

  it('toda função que decide "é Superadmin?" sozinha confere o código, ou está coberta em outro lugar', () => {
    // `superadmin === true`: o jeito da Revenda, que pergunta ao banco (revenda_quem_chama).
    const decide = funcoes().filter((nome) => /[!=]==\s*'superadmin'|superadmin\s*===\s*true/.test(fonte(nome)));
    const faltando = decide.filter(
      (nome) => !SO_DO_SUPERADMIN.includes(nome) && !(nome in COBERTAS_EM_OUTRO_LUGAR),
    );
    expect(faltando).toEqual([]);
    for (const nome of SO_DO_SUPERADMIN) {
      expect(fonte(nome), nome).toMatch(/superadminSemSegundoPasso\(/);
    }
  });

  it('a lista não guarda função que não existe mais', () => {
    const existentes = new Set(funcoes());
    for (const nome of [...SO_DO_SUPERADMIN, ...Object.keys(COBERTAS_EM_OUTRO_LUGAR)]) {
      expect(existentes.has(nome), nome).toBe(true);
    }
  });
});
