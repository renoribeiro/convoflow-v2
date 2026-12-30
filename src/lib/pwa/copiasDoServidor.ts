/**
 * Cópias de respostas do servidor que o navegador guarda (service worker).
 *
 * A regra `supabase-cache` de vite.config.ts guarda as respostas do REST e do
 * Storage (contatos, conversas, mensagens, notificações) para mostrar algo
 * quando a rede falha. A chave dessa cópia é só o endereço do pedido, sem a
 * pessoa: num computador compartilhado, quem entra depois e fica sem rede via
 * a cópia de quem saiu (provado no checkup de 12/2026, frente C).
 *
 * Por isso a cópia sai quando a pessoa sai, troca de pessoa, a sessão vence,
 * o site abre sem sessão e antes de entrar (AuthContext). Junto sai o banco
 * em que o Workbox anota o endereço e a hora de cada cópia
 * (`workbox-expiration`): os endereços levam ids e filtros da pessoa. Enquanto
 * o service worker estiver com ele aberto, o navegador só termina de apagar
 * quando o service worker para (alguns segundos sem uso).
 *
 * O nome tem de ser o mesmo da regra em vite.config.ts (teste de paridade em
 * copiasDoServidor.test.ts).
 */
export const CACHE_DAS_RESPOSTAS = 'supabase-cache';
export const BANCO_DO_PRAZO_DAS_COPIAS = 'workbox-expiration';

export async function apagarCopiasDoServidor(): Promise<void> {
  try {
    if (typeof indexedDB !== 'undefined' && indexedDB) {
      indexedDB.deleteDatabase(BANCO_DO_PRAZO_DAS_COPIAS);
    }
  } catch {
    // Sem IndexedDB (modo privado de alguns navegadores): não há o que apagar.
  }
  try {
    if (typeof caches !== 'undefined' && caches) {
      await caches.delete(CACHE_DAS_RESPOSTAS);
    }
  } catch {
    // Sem Cache Storage (navegador antigo, página sem https): não há cópia.
  }
}
