import { describe, it, expect } from 'vitest';
import {
  getCatalogEntry,
  TIMINGS,
  TEXTO_DO_PASSO_EM_BREVE,
  avisoDoPasso,
  passosOferecidos,
  limparConfigDoGatilho,
} from './automationCatalog';

describe('Aguardar é "Em breve"', () => {
  it('não é oferecido para passo novo, mas continua no catálogo', () => {
    const delay = getCatalogEntry('delay')!;
    expect(delay.comingSoon).toBe(true);
    expect(TIMINGS.some((t) => t.key === 'delay')).toBe(true);
    const oferecidos = passosOferecidos('message_received');
    expect(oferecidos.find((i) => i.key === 'delay')?.selecionavel).toBe(false);
    expect(oferecidos.find((i) => i.key === 'send_message')?.selecionavel).toBe(true);
  });

  it('o passo antigo mostra o aviso com a frase combinada', () => {
    expect(TEXTO_DO_PASSO_EM_BREVE).toBe('Em breve. Hoje a automação não espera: o passo seguinte acontece na hora.');
    expect(avisoDoPasso(getCatalogEntry('delay'), 'message_received')).toBe(TEXTO_DO_PASSO_EM_BREVE);
  });
});

describe('Mensagem Contém só depois de Mensagem Recebida', () => {
  it('não é oferecida em outro gatilho', () => {
    expect(passosOferecidos('contact_created').some((i) => i.key === 'message_contains')).toBe(false);
    expect(passosOferecidos('message_received').some((i) => i.key === 'message_contains')).toBe(true);
  });
  it('a que já existe em outro gatilho mostra o aviso', () => {
    const entry = getCatalogEntry('message_contains');
    expect(avisoDoPasso(entry, 'contact_created')).toContain('só funciona depois do gatilho Mensagem Recebida');
    expect(avisoDoPasso(entry, 'message_received')).toBeNull();
  });
});

describe('Novo Contato não tem filtro de Fonte', () => {
  it('o gatilho não tem campo algum', () => {
    expect(getCatalogEntry('contact_created')!.fields).toEqual([]);
  });
  it('ao salvar, a chave source de uma automação antiga cai', () => {
    expect(limparConfigDoGatilho('contact_created', { source: 'whatsapp' })).toEqual({});
    expect(limparConfigDoGatilho('message_received', { keywords: ['oi'], source: 'x' })).toEqual({ keywords: ['oi'], source: 'x' });
  });
});
