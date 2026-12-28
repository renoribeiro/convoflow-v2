/**
 * Quando a IA para por chave (401), crédito ou limite do Vercel (402) ou
 * permissão (403), os Superadmins recebem um aviso no sino, um por dia
 * (2026-12-27). Quem decide o "um por dia" é o banco
 * (public.agente_ia_avisar_falha, docs/teste_agente_ia_ajustes.sql grupo F);
 * aqui, que todo caminho que chama a IA avisa, e que o aviso nunca derruba nada.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { avisarSeForFalhaDaChave } from '../../../supabase/functions/_shared/ia/avisar-falha.ts';
import { codigoDaFalha } from '../../../supabase/functions/_shared/ia/chamar-ia.ts';
import { testarAgente } from '../../../supabase/functions/_shared/ia/testar.ts';
import { criarIASimulada } from '../../../supabase/functions/_shared/ia/provedores/simulada.ts';

const RAIZ = path.resolve(__dirname, '../../..');
const registro = { error: vi.fn() };

describe('codigoDaFalha', () => {
  it('só chave, crédito e permissão', () => {
    expect(codigoDaFalha('gateway 401')).toBe(401);
    expect(codigoDaFalha('gateway 402')).toBe(402);
    expect(codigoDaFalha('agente_ia_buscar: gateway 403')).toBe(403);
    for (const outro of ['gateway 400', 'gateway 429', 'gateway 503', 'resposta fora do formato', '', null, undefined]) {
      expect(codigoDaFalha(outro)).toBeNull();
    }
  });
});

describe('avisarSeForFalhaDaChave', () => {
  it('chama a função do banco com o código', async () => {
    const rpc = vi.fn(async () => ({ error: null }));
    expect(await avisarSeForFalhaDaChave({ rpc }, 'gateway 402', registro)).toBe(402);
    expect(rpc).toHaveBeenCalledWith('agente_ia_avisar_falha', { p_codigo: 402 });
  });

  it('outro erro não avisa', async () => {
    const rpc = vi.fn(async () => ({ error: null }));
    expect(await avisarSeForFalhaDaChave({ rpc }, 'gateway 503', registro)).toBeNull();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('o banco recusou ou caiu: registra e segue, sem lançar', async () => {
    await expect(avisarSeForFalhaDaChave({ rpc: async () => ({ error: { message: 'x' } }) }, 'gateway 401', registro)).resolves.toBe(401);
    await expect(avisarSeForFalhaDaChave({ rpc: async () => Promise.reject(new Error('rede')) }, 'gateway 401', registro)).resolves.toBe(401);
    expect(registro.error).toHaveBeenCalled();
  });
});

describe('todo caminho que chama a IA avisa', () => {
  it.each([
    'supabase/functions/agente-ia/index.ts',
    'supabase/functions/agente-ia-teste/index.ts',
    'supabase/functions/agente-ia-estudo/index.ts',
  ])('%s', (arquivo) => {
    expect(fs.readFileSync(path.join(RAIZ, arquivo), 'utf8')).toMatch(/avisarSeForFalhaDaChave\(/);
  });

  it('o teste da tela leva o erro técnico ao servidor, sem mostrar na tela, e mostra o porquê da passagem', async () => {
    const ctx = {
      agente: { nome: 'Bia', funcao: 'atendimento', tom: 'amigavel', site: null },
      nomeDaLoja: 'Centro',
      conhecimento: 'Abrimos de segunda a sábado.',
      conversa: [{ de: 'cliente' as const, texto: 'Abrem no feriado?' }],
      modelo: 'google/gemini-3.8-flash',
      bloqueios: [],
    };
    const gasto = async () => undefined;
    const falhou = await testarAgente(ctx, null, 'Vou chamar a equipe.', { provedor: criarIASimulada(new Error('gateway 402')), registrarGasto: gasto });
    expect(falhou).toMatchObject({ acao: 'passar', motivo: 'falha_da_ia', erro: 'gateway 402' });
    expect(falhou).not.toHaveProperty('detalhe');
    const inventou = await testarAgente(ctx, null, 'Vou chamar a equipe.', {
      provedor: criarIASimulada({ acao: 'responder', texto: 'Não abrimos em feriados.' }),
      registrarGasto: gasto,
    });
    expect(inventou).toMatchObject({ acao: 'passar', motivo: 'nao_sabe', detalhe: 'A resposta falava de feriado, e a Loja não escreveu sobre isso.' });
  });

  it('a resposta do teste ao navegador não leva o erro técnico', () => {
    const s = fs.readFileSync(path.join(RAIZ, 'supabase/functions/agente-ia-teste/index.ts'), 'utf8');
    expect(s).toContain('const { erro: _erro, ...semErro } = resultado;');
  });
});
