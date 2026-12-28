import { describe, it, expect } from 'vitest';
import {
  agregarExecucoes,
  JANELA_DE_ESTATISTICAS_DIAS,
  JANELA_DE_ERROS_DIAS,
} from './useAutomationStats';

const agora = new Date('2026-12-26T12:00:00Z');
const diasAtras = (d: number) => new Date(agora.getTime() - d * 86400000).toISOString();

describe('agregarExecucoes', () => {
  it('janelas: 30 dias de números e 7 dias de falha', () => {
    expect(JANELA_DE_ESTATISTICAS_DIAS).toBe(30);
    expect(JANELA_DE_ERROS_DIAS).toBe(7);
  });

  it('falha antiga não põe "Com erros": só conta a dos últimos 7 dias', () => {
    const mapa = agregarExecucoes(
      [
        { flow_id: 'a', status: 'failed', started_at: diasAtras(20) },
        { flow_id: 'a', status: 'completed', started_at: diasAtras(1) },
        { flow_id: 'b', status: 'failed', started_at: diasAtras(2) },
      ],
      agora,
    );
    expect(mapa.get('a')!.failed).toBe(1);
    expect(mapa.get('a')!.failedRecent).toBe(0);
    expect(mapa.get('b')!.failedRecent).toBe(1);
  });

  it('conta execuções, sucesso e última execução', () => {
    const mapa = agregarExecucoes(
      [
        { flow_id: 'a', status: 'completed', started_at: diasAtras(3) },
        { flow_id: 'a', status: 'completed', started_at: diasAtras(1) },
        { flow_id: 'a', status: 'failed', started_at: diasAtras(2) },
      ],
      agora,
    );
    const a = mapa.get('a')!;
    expect(a.executions).toBe(3);
    expect(a.successRate).toBe(67);
    expect(a.lastRun).toBe(diasAtras(1));
  });
});
