/**
 * Recarregar e abrir uma página do zero, num lugar só, para os testes poderem
 * trocar por um falso (o jsdom não deixa trocar window.location).
 */
export const recarregarPagina = (): void => window.location.reload();

/** Abre o endereço do zero, sem deixar a página atual no histórico. */
export const abrirPaginaDoZero = (url: string): void => window.location.replace(url);
