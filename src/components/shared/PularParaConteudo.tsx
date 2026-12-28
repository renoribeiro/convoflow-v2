/**
 * "Pular para o conteúdo": o primeiro Tab da página. Sem ele, quem usa só o
 * teclado (ou leitor de tela) passava por todo o menu antes de chegar à tela
 * (checkup 2026-12, item 8). Fica escondido até receber o foco.
 *
 * O destino é o elemento com `id={ID_DO_CONTEUDO}` e `tabIndex={-1}` (o
 * <main> do painel e o da página inicial).
 */
export const ID_DO_CONTEUDO = 'conteudo';

export function PularParaConteudo() {
  return (
    <a
      href={`#${ID_DO_CONTEUDO}`}
      onClick={(evento) => {
        // O hash sozinho rola, mas nem todo navegador leva o foco junto.
        const alvo = document.getElementById(ID_DO_CONTEUDO);
        if (!alvo) return;
        evento.preventDefault();
        alvo.focus();
        alvo.scrollIntoView({ block: 'start' });
      }}
      className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:rounded-md focus:bg-background focus:px-4 focus:py-3 focus:text-sm focus:font-medium focus:text-foreground focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring"
    >
      Pular para o conteúdo
    </a>
  );
}
