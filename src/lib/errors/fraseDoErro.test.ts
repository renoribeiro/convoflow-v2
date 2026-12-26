import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fraseDoErro } from './mensagemDoErro';

/**
 * Checkup T19: telas de Relatórios, Números e Administração mostravam o texto
 * cru do servidor, muitas vezes em inglês. A frase em pt-BR que uma função
 * nossa já escreveu passa como está; o resto vira o motivoDoErro.
 */
describe('fraseDoErro', () => {
  it('texto do banco, da rede ou da biblioteca nunca aparece', () => {
    const casos = [
      { code: '42501', message: 'new row violates row-level security policy for table "profiles"' },
      { code: 'XX000', message: 'permission denied for function api_addon_liberar_manual' },
      new TypeError('Failed to fetch'),
      new Error('Edge Function returned a non-2xx status code'),
      new Error('Forbidden'),
      new Error('Instance not found'),
      new Error('[object Object]'),
      { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' },
    ];
    for (const erro of casos) {
      const frase = fraseDoErro(erro);
      expect(frase).not.toMatch(/violates|permission denied|Failed to fetch|non-2xx|Forbidden|not found|object Object|PGRST|profiles/i);
      expect(frase.length).toBeGreaterThan(10);
    }
  });

  it('frase em pt-BR de função nossa passa como está', () => {
    expect(fraseDoErro(new Error('Conta não encontrada.'))).toBe('Conta não encontrada.');
    expect(fraseDoErro({ code: '42501', message: 'Só o superadmin libera a API pelo ConvoFlow.' })).toBe(
      'Só o superadmin libera a API pelo ConvoFlow.',
    );
    expect(fraseDoErro(new Error('Informe um preço entre R$ 1,00 e R$ 1.000,00 por mês, no topo da tela.'))).toMatch(
      /^Informe um preço/,
    );
  });

  it('sem texto nenhum, diz o que fazer', () => {
    expect(fraseDoErro(new Error(''))).toMatch(/Tente de novo/);
    expect(fraseDoErro(null)).toMatch(/Tente de novo/);
  });

  it('as telas do achado não mostram mais o texto cru', () => {
    const ler = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');
    const arquivos = [
      'components/reports/ReportTemplates.tsx',
      'pages/WhatsAppNumbers.tsx',
      'pages/dashboard/AdminDashboard.tsx',
      'components/admin/billing/AttendantSeatsDialog.tsx',
      'components/admin/billing/StripeConnectionStatus.tsx',
    ];
    const cru = [
      /\{\s*error\.message\s*\}/,
      /\+\s*(error|usersError)\.message/,
      /\(error\.message\s*\|\|/,
      /description:\s*e\.message/,
      /toast\.error\(\s*e\.message\s*\)/,
      /toast\.error\(\s*error\.message/,
      /\$\{\s*e\.message\s*\}/,
      /\((status|consulta)\.error as Error\)\.message/,
      /e instanceof Error \? e\.message/,
    ];
    for (const arquivo of arquivos) {
      const fonte = ler(arquivo);
      for (const padrao of cru) expect({ arquivo, achou: padrao.test(fonte) }).toEqual({ arquivo, achou: false });
    }
  });
});
