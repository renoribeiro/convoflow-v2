import { recarregarPagina } from '@/lib/pagina/recarregar';

/**
 * Versão nova do site: chega sozinha, também no app instalado no celular, e
 * troca só quando a pessoa muda de tela, nunca no meio do que ela digita.
 *
 * O registro é nosso (vite.config.ts: `injectRegister: false`). Até 12/2026 ele
 * era o `registerSW` do vite-plugin-pwa com `autoUpdate`, que recarrega TODAS
 * as abas assim que o service worker novo assume: a resposta que a pessoa
 * estava escrevendo nas Conversas sumia (checkup de 12/2026, frente C4,
 * provado com builds reais: recarga 23,7 s depois de voltar à aba, e também
 * quando quem voltava era outra aba).
 *
 * Como fica:
 *  - procura versão nova sempre que a tela volta a aparecer (abrir o app,
 *    voltar para a aba), nunca por relógio. O app na tela inicial do iPhone
 *    quase nunca carrega do zero, ele volta de segundo plano;
 *  - o service worker novo instala e assume sozinho (`skipWaiting` e
 *    `clientsClaim` continuam: sem eles ele esperaria todas as abas fecharem);
 *  - quando ele assume, a página só marca "versão nova pronta". A troca é na
 *    próxima mudança de tela (`TrocaDeVersao`, no App), quando a tela de antes
 *    já ia sair de qualquer jeito;
 *  - se a página antiga pedir um pedaço do site que a publicação nova apagou
 *    (`vite:preloadError`), recarrega, menos se ela mesma acabou de vir de uma
 *    recarga (evita laço sem gravar nada no navegador).
 */
let versaoNovaPronta = false;

const ACABOU_DE_RECARREGAR_MS = 10_000;

function acabouDeRecarregar(): boolean {
  try {
    const [entrada] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    return entrada?.type === 'reload' && performance.now() < ACABOU_DE_RECARREGAR_MS;
  } catch {
    return false;
  }
}

export function ligarAtualizacaoAutomatica(): void {
  // Só no site publicado: no `npm run dev` não existe /sw.js (o plugin do PWA
  // só gera no build de produção), e o registro daria erro no console.
  if (!import.meta.env.PROD) return;
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !navigator.serviceWorker) return;
  const sw = navigator.serviceWorker;

  // Na primeira visita o service worker também "assume" (clientsClaim), e
  // isso não é versão nova: a página já é a do servidor.
  const tinhaControle = Boolean(sw.controller);
  sw.addEventListener('controllerchange', () => {
    if (tinhaControle) versaoNovaPronta = true;
  });

  window.addEventListener('vite:preloadError', () => {
    if (acabouDeRecarregar()) return;
    recarregarPagina();
  });

  sw.register('/sw.js', { scope: '/' })
    .then((registro) => {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible' || navigator.onLine === false) return;
        registro.update().catch(() => {
          // Sem rede ou servidor fora: tenta de novo na próxima volta.
        });
      });
    })
    .catch(() => {
      // Sem service worker (modo privado, navegador antigo): o site funciona
      // do mesmo jeito, só sem a cópia para abrir sem rede.
    });
}

/** Chamado pelo `TrocaDeVersao` a cada mudança de tela. */
export function trocarDeVersaoNaMudancaDeTela(): void {
  if (versaoNovaPronta) recarregarPagina();
}
