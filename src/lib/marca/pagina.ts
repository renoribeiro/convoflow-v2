/**
 * Leva a marca para a página: título, ícone da aba, nome do app instalado,
 * cor da barra do navegador e as variáveis de cor do CSS.
 *
 * A marca padrão não mexe em nada: index.html, o manifesto do build e o
 * src/index.css já são do ConvoFlow. Na marca de Revenda, o manifesto passa a
 * ser o de /api/manifesto (servidor, pelo domínio).
 */
import { calcularCoresDaMarca, cssDaMarca } from './cores';
import { ENDERECO_DO_MANIFESTO } from './manifesto';
import type { Marca } from './padrao';

const ID_DO_ESTILO = 'cores-da-marca';

function metaPorNome(nome: string): HTMLMetaElement {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[name="${nome}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.name = nome;
    document.head.appendChild(el);
  }
  return el;
}

function linkPorRel(rel: string): HTMLLinkElement {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  if (!el) {
    el = document.createElement('link');
    el.rel = rel;
    document.head.appendChild(el);
  }
  return el;
}

/** Aplica a marca no documento. Sem efeito na marca padrão. */
export function aplicarMarcaNaPagina(marca: Marca): void {
  if (marca.padrao || typeof document === 'undefined') return;

  document.title = marca.nome;
  metaPorNome('application-name').content = marca.nome;
  metaPorNome('apple-mobile-web-app-title').content = marca.nome;
  metaPorNome('author').content = marca.nome;

  if (marca.icone) {
    const icone = linkPorRel('icon');
    icone.type = 'image/png';
    icone.href = marca.icone;
    linkPorRel('apple-touch-icon').href = marca.icone;
  }

  const cores =
    marca.corPrimaria && marca.corSecundaria ? calcularCoresDaMarca(marca.corPrimaria, marca.corSecundaria) : null;
  if (cores) {
    metaPorNome('theme-color').content = cores.corDoTema;
    let estilo = document.getElementById(ID_DO_ESTILO) as HTMLStyleElement | null;
    if (!estilo) {
      estilo = document.createElement('style');
      estilo.id = ID_DO_ESTILO;
      document.head.appendChild(estilo);
    }
    estilo.textContent = cssDaMarca(cores);
  }

  // O manifesto do app instalado vem do servidor, no próprio domínio, com a
  // marca do domínio (src/lib/marca/manifesto.ts, F7). O Android volta nesse
  // endereço para atualizar o nome e o ícone do app instalado.
  linkPorRel('manifest').href = ENDERECO_DO_MANIFESTO;
}
