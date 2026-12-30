/**
 * Versão nova do site só na próxima mudança de tela, nunca enquanto alguém
 * digita (checkup, frente C4).
 *
 * Antes, o `registerSW` do vite-plugin-pwa com `autoUpdate` recarregava TODAS
 * as abas assim que o service worker novo assumia: a resposta que a pessoa
 * digitava nas Conversas sumia (provado: 23,7 s depois de voltar à aba; e
 * também quando quem voltava era outra aba). Agora a troca fica marcada e
 * acontece quando a pessoa muda de tela.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { recarregarPagina } = vi.hoisted(() => ({ recarregarPagina: vi.fn() }));
vi.mock('@/lib/pagina/recarregar', () => ({ recarregarPagina, abrirPaginaDoZero: vi.fn() }));

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

type Ouvinte = (e?: unknown) => void;
let ouvintesSW: Record<string, Ouvinte[]>;
let registro: { update: ReturnType<typeof vi.fn> };
let register: ReturnType<typeof vi.fn>;

function fingirServiceWorker(comControle: boolean) {
  ouvintesSW = {};
  registro = { update: vi.fn().mockResolvedValue(undefined) };
  register = vi.fn().mockResolvedValue(registro);
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      controller: comControle ? {} : null,
      register,
      addEventListener: (tipo: string, fn: Ouvinte) => {
        (ouvintesSW[tipo] ??= []).push(fn);
      },
    },
  });
}
const trocouOControle = () => ouvintesSW.controllerchange?.forEach((fn) => fn());

/** O ouvinte de vite:preloadError desta carga do módulo (outras cargas deixam os delas na window). */
function capturarPreloadError(): () => Ouvinte | undefined {
  const espiao = vi.spyOn(window, 'addEventListener');
  return () => espiao.mock.calls.filter(([tipo]) => tipo === 'vite:preloadError').at(-1)?.[1] as Ouvinte | undefined;
}

async function carregar() {
  vi.resetModules();
  return import('./atualizacao');
}

beforeEach(() => {
  recarregarPagina.mockReset();
  // O registro só liga no site publicado (build de produção).
  vi.stubEnv('PROD', true);
});

afterEach(() => {
  // @ts-expect-error limpa o falso
  delete navigator.serviceWorker;
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('atualizacao: fora do build de produção', () => {
  it('no npm run dev não registra nada (lá não existe /sw.js)', async () => {
    vi.stubEnv('PROD', false);
    fingirServiceWorker(true);
    const { ligarAtualizacaoAutomatica } = await carregar();
    ligarAtualizacaoAutomatica();
    expect(register).not.toHaveBeenCalled();
  });
});

describe('atualizacao: registro próprio do service worker', () => {
  it('registra /sw.js no escopo do site', async () => {
    fingirServiceWorker(true);
    const { ligarAtualizacaoAutomatica } = await carregar();
    ligarAtualizacaoAutomatica();
    expect(register).toHaveBeenCalledWith('/sw.js', { scope: '/' });
  });

  it('volta à tela procura versão nova', async () => {
    fingirServiceWorker(true);
    const { ligarAtualizacaoAutomatica } = await carregar();
    ligarAtualizacaoAutomatica();
    await Promise.resolve();
    await Promise.resolve();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(registro.update).toHaveBeenCalled();
  });
});

describe('atualizacao: a troca espera a mudança de tela', () => {
  it('versão nova assumiu: NÃO recarrega na hora; recarrega na próxima mudança de tela', async () => {
    fingirServiceWorker(true);
    const { ligarAtualizacaoAutomatica, trocarDeVersaoNaMudancaDeTela } = await carregar();
    ligarAtualizacaoAutomatica();
    trocouOControle();
    expect(recarregarPagina).not.toHaveBeenCalled();
    trocarDeVersaoNaMudancaDeTela();
    expect(recarregarPagina).toHaveBeenCalledTimes(1);
  });

  it('sem versão nova, mudar de tela não recarrega', async () => {
    fingirServiceWorker(true);
    const { ligarAtualizacaoAutomatica, trocarDeVersaoNaMudancaDeTela } = await carregar();
    ligarAtualizacaoAutomatica();
    trocarDeVersaoNaMudancaDeTela();
    expect(recarregarPagina).not.toHaveBeenCalled();
  });

  it('primeira visita (o service worker assume pela primeira vez): não é versão nova', async () => {
    fingirServiceWorker(false);
    const { ligarAtualizacaoAutomatica, trocarDeVersaoNaMudancaDeTela } = await carregar();
    ligarAtualizacaoAutomatica();
    trocouOControle();
    trocarDeVersaoNaMudancaDeTela();
    expect(recarregarPagina).not.toHaveBeenCalled();
  });
});

describe('atualizacao: pedaço do site que a publicação apagou', () => {
  it('vite:preloadError recarrega', async () => {
    fingirServiceWorker(true);
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type: 'navigate' }] as unknown as PerformanceEntryList);
    const ouvinte = capturarPreloadError();
    const { ligarAtualizacaoAutomatica } = await carregar();
    ligarAtualizacaoAutomatica();
    expect(ouvinte()).toBeTypeOf('function');
    ouvinte()!(new Event('vite:preloadError'));
    expect(recarregarPagina).toHaveBeenCalledTimes(1);
  });

  it('a página acabou de vir de uma recarga: não recarrega de novo (sem laço, sem guardar nada)', async () => {
    fingirServiceWorker(true);
    vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type: 'reload' }] as unknown as PerformanceEntryList);
    vi.spyOn(performance, 'now').mockReturnValue(3_000);
    const ouvinte = capturarPreloadError();
    const { ligarAtualizacaoAutomatica } = await carregar();
    ligarAtualizacaoAutomatica();
    expect(ouvinte()).toBeTypeOf('function');
    ouvinte()!(new Event('vite:preloadError'));
    expect(recarregarPagina).not.toHaveBeenCalled();
  });
});

describe('atualizacao: configuração', () => {
  const cfg = fs.readFileSync(path.join(RAIZ, 'vite.config.ts'), 'utf8');

  it('o plugin não injeta o registro dele (o nosso é o único)', () => {
    expect(cfg).toMatch(/injectRegister:\s*false/);
  });

  it('o service worker novo continua assumindo sozinho (sem esperar fechar as abas)', () => {
    expect(cfg).toMatch(/skipWaiting:\s*true/);
    expect(cfg).toMatch(/clientsClaim:\s*true/);
  });

  it('ninguém em src/ usa o registro do plugin, que recarrega no meio da digitação', () => {
    const achados: string[] = [];
    const varrer = (dir: string) => {
      for (const nome of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, nome.name);
        if (nome.isDirectory()) varrer(p);
        else if (/\.(ts|tsx)$/.test(nome.name) && !/\.test\.tsx?$/.test(nome.name)) {
          if (/from ['"]virtual:pwa-register/.test(fs.readFileSync(p, 'utf8'))) achados.push(p);
        }
      }
    };
    varrer(path.join(RAIZ, 'src'));
    expect(achados).toEqual([]);
  });
});
