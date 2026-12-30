/**
 * S11 passo 2 (checkup 2026-12): o logger manda error e warn para a função
 * erros-do-site. Só uma lista fechada de campos sai do navegador: o `context`
 * nunca (ele leva nome de contato, telefone, ids), o caminho sai limpo e o
 * texto livre sem email, telefone, id ou chave. Repetição não vira enxurrada.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EnhancedSecureLogger, logger as loggerDoSite, type RegistroDeErro } from './logger';

function novoLogger() {
  return new EnhancedSecureLogger({
    enableConsole: false,
    enableRemote: true,
    enablePerformanceTracking: false,
    enableUserTracking: false,
    maxLogLevel: 'debug',
    batchSize: 10,
    flushInterval: 30000,
  });
}

const lotes = (envio: ReturnType<typeof vi.fn>) => envio.mock.calls.map((c) => c[0] as RegistroDeErro[]);
const todos = (envio: ReturnType<typeof vi.fn>) => lotes(envio).flat();

describe('logger: envio dos erros do site', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/dashboard/contacts/aaaaaaaa-0000-4000-8000-000000000001?contact=1#access_token=abc');
  });
  afterEach(() => {
    vi.useRealTimers();
    window.history.pushState({}, '', '/');
  });

  it('manda só a lista fechada de campos, nunca o context, com caminho e texto limpos', async () => {
    const l = novoLogger();
    const envio = vi.fn().mockResolvedValue(undefined);
    l.definirEnvio(envio);

    l.error(
      'Falha ao excluir contato',
      { contactName: 'Fulano Exemplo', phone: '(11) 99999-9999' },
      new TypeError('não achou fulano@exemplo.com.br nem 5511999999999'),
      { component: 'ContactsTable', action: 'excluir' },
    );
    await l.flush();

    expect(todos(envio)).toEqual([
      {
        nivel: 'error',
        categoria: 'system',
        mensagem: 'Falha ao excluir contato',
        erro_nome: 'TypeError',
        erro_mensagem: 'não achou :email nem :numero',
        componente: 'ContactsTable',
        acao: 'excluir',
        caminho: '/dashboard/contacts/:id',
      },
    ]);
    const bruto = JSON.stringify(envio.mock.calls);
    expect(bruto).not.toContain('Fulano');
    expect(bruto).not.toContain('99999');
    expect(bruto).not.toContain('access_token');
    expect(bruto).not.toContain('aaaaaaaa-0000');
  });

  it('debug e info nunca saem do navegador', async () => {
    const l = novoLogger();
    const envio = vi.fn().mockResolvedValue(undefined);
    l.definirEnvio(envio);
    l.debug('detalhe');
    l.info('passou por aqui');
    await l.flush();
    expect(envio).not.toHaveBeenCalled();
  });

  it('aviso espera o lote; erro sai na hora junto com ele', async () => {
    const l = novoLogger();
    const envio = vi.fn().mockResolvedValue(undefined);
    l.definirEnvio(envio);
    l.warn('leitura lenta');
    expect(envio).not.toHaveBeenCalled();
    l.error('leitura falhou');
    await Promise.resolve();
    expect(todos(envio).map((r) => [r.nivel, r.mensagem])).toEqual([
      ['warn', 'leitura lenta'],
      ['error', 'leitura falhou'],
    ]);
  });

  it('a mesma mensagem na mesma página sai uma vez a cada 10 minutos', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-29T12:00:00Z'));
    const l = novoLogger();
    const envio = vi.fn().mockResolvedValue(undefined);
    l.definirEnvio(envio);

    l.error('Erro ao ler as mensagens recebidas por número');
    vi.setSystemTime(new Date('2026-12-29T12:00:30Z'));
    l.error('Erro ao ler as mensagens recebidas por número');
    vi.setSystemTime(new Date('2026-12-29T12:09:59Z'));
    l.error('Erro ao ler as mensagens recebidas por número');
    await l.flush();
    expect(todos(envio)).toHaveLength(1);

    vi.setSystemTime(new Date('2026-12-29T12:10:01Z'));
    l.error('Erro ao ler as mensagens recebidas por número');
    await l.flush();
    expect(todos(envio)).toHaveLength(2);
  });

  it('no máximo 20 registros por página', async () => {
    const l = novoLogger();
    const envio = vi.fn().mockResolvedValue(undefined);
    l.definirEnvio(envio);
    for (let i = 0; i < 25; i++) l.error(`erro ${i}`);
    await l.flush();
    expect(todos(envio)).toHaveLength(20);
  });

  it('envio que falha é descartado: não estoura e não reenvia', async () => {
    const l = novoLogger();
    const envio = vi.fn().mockRejectedValueOnce(new Error('rede')).mockResolvedValue(undefined);
    l.definirEnvio(envio);
    l.error('primeiro');
    await l.flush();
    l.error('segundo');
    await l.flush();
    expect(lotes(envio).map((lote) => lote.map((r) => r.mensagem))).toEqual([['primeiro'], ['segundo']]);
  });

  it('o que chega antes de o envio existir espera por ele', async () => {
    const l = novoLogger();
    l.error('antes do cliente');
    const envio = vi.fn().mockResolvedValue(undefined);
    l.definirEnvio(envio);
    await l.flush();
    expect(todos(envio).map((r) => r.mensagem)).toEqual(['antes do cliente']);
  });

  it('fora da produção (testes e npm run dev) o logger do site não manda nada', async () => {
    const envio = vi.fn().mockResolvedValue(undefined);
    loggerDoSite.definirEnvio(envio);
    loggerDoSite.error('erro no teste');
    await loggerDoSite.flush();
    expect(envio).not.toHaveBeenCalled();
  });
});
