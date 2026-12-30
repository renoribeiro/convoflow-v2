/**
 * Cadastro manual de número oficial: a Meta confere a chave ANTES de a função
 * dizer se o número já existe (S01, checkup 2026-12).
 * Fonte: supabase/functions/_shared/meta-cadastro-manual.ts.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  MSG_JA_EXISTE,
  MSG_META_RECUSOU,
  conferirCadastroManual,
  type PassosDoCadastro,
} from '../../../supabase/functions/_shared/meta-cadastro-manual';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FUNCAO = path.resolve(HERE, '..', '..', '..', 'supabase', 'functions', 'whatsapp-meta-setup', 'index.ts');

function passos(o: { metaAceita: boolean; existe: boolean; inscreve?: boolean }) {
  const ordem: string[] = [];
  const p: PassosDoCadastro = {
    validarNaMeta: vi.fn(async () => {
      ordem.push('meta');
      return o.metaAceita ? { ok: true, phoneNumberDisplay: '+55 11 99999-9999' } : { ok: false, detalhe: 'Meta API error (400): texto da Meta' };
    }),
    jaExiste: vi.fn(async () => {
      ordem.push('existe');
      return o.existe;
    }),
    inscreverApp: vi.fn(async () => {
      ordem.push('inscreve');
      return { ok: o.inscreve ?? true };
    }),
    log: vi.fn(),
  };
  return { p, ordem };
}

describe('conferirCadastroManual', () => {
  it('quem não provou acesso nem chega a perguntar se o número existe', async () => {
    const { p, ordem } = passos({ metaAceita: false, existe: true });
    const r = await conferirCadastroManual(p);
    expect(ordem).toEqual(['meta']);
    expect(r).toEqual({ ok: false, status: 400, reason: 'meta_rejected', error: MSG_META_RECUSOU });
  });

  it('número que existe e número que não existe: a mesma resposta para quem a Meta recusou', async () => {
    const existe = await conferirCadastroManual(passos({ metaAceita: false, existe: true }).p);
    const naoExiste = await conferirCadastroManual(passos({ metaAceita: false, existe: false }).p);
    expect(existe).toEqual(naoExiste);
  });

  it('o texto da Meta vai para o log, nunca para a resposta', async () => {
    const { p } = passos({ metaAceita: false, existe: false });
    const r = await conferirCadastroManual(p);
    expect(JSON.stringify(r)).not.toContain('texto da Meta');
    expect(p.log).toHaveBeenCalledWith('meta recusou a chave', 'Meta API error (400): texto da Meta');
  });

  it('com acesso provado, o número repetido é dito, e o app não é inscrito', async () => {
    const { p, ordem } = passos({ metaAceita: true, existe: true });
    const r = await conferirCadastroManual(p);
    expect(ordem).toEqual(['meta', 'existe']);
    expect(r).toEqual({ ok: false, status: 409, reason: 'already_exists', error: MSG_JA_EXISTE });
  });

  it('caminho bom: Meta, depois existe, depois inscrição', async () => {
    const { p, ordem } = passos({ metaAceita: true, existe: false });
    const r = await conferirCadastroManual(p);
    expect(ordem).toEqual(['meta', 'existe', 'inscreve']);
    expect(r.ok).toBe(true);
  });

  it('inscrição recusada não devolve o texto da Meta', async () => {
    const { p } = passos({ metaAceita: true, existe: false, inscreve: false });
    const r = await conferirCadastroManual(p);
    expect(r).toMatchObject({ ok: false, status: 400, reason: 'meta_rejected' });
  });

  it('whatsapp-meta-setup usa a regra no create_manual', () => {
    const codigo = fs.readFileSync(FUNCAO, 'utf8');
    const inicio = codigo.indexOf('async function createManual');
    expect(inicio).toBeGreaterThan(0);
    const trecho = codigo.slice(inicio);
    expect(trecho).toContain('conferirCadastroManual(');
    // Nenhuma checagem de "já existe" fora da regra, antes dela.
    const antes = trecho.slice(0, trecho.indexOf('conferirCadastroManual('));
    expect(antes).not.toMatch(/already_exists/);
    expect(antes).not.toMatch(/\.from\('whatsapp_instances'\)/);
  });
});
