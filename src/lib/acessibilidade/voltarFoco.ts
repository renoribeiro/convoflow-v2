/**
 * Quando uma janela fecha, o foco volta para onde estava antes dela abrir.
 *
 * O Radix só devolve o foco ao `Trigger` da janela. Quase toda janela daqui é
 * aberta por estado (um botão comum, um item de menu, outra janela), sem
 * Trigger, e o foco caía no começo da página: quem usa teclado ou leitor de
 * tela perdia o lugar (checkup 2026-12, item 8).
 *
 * Usado pelo DialogContent, AlertDialogContent e SheetContent compartilhados.
 * Ordem de tentativa, no fechamento:
 *  1. o elemento que tinha o foco quando a janela abriu;
 *  2. se era um item de menu (que some com o menu), o botão que abriu o menu;
 *  3. se era algo dentro de outra janela que já fechou, para onde aquela
 *     janela voltaria (janela que abre janela).
 * Se nenhum existe mais, fica o comportamento padrão do Radix.
 */
import { useCallback, useMemo, useRef, type MutableRefObject, type Ref } from 'react';

const SELETOR_DE_JANELA = '[role="dialog"],[role="alertdialog"]';

// Para cada janela aberta, a lista de para onde ela voltaria.
const destinosDaJanela = new WeakMap<Element, HTMLElement[]>();

// Janela que fecha porque outra abriu no lugar dela: se a nova abrir com o
// foco já perdido (a antiga sumiu antes), ela herda este destino.
let heranca: { destinos: HTMLElement[]; quando: number } | null = null;
const VALIDADE_DA_HERANCA_MS = 1000;

/** Para onde voltar, a partir do elemento que tinha o foco na abertura. */
export function destinosDoFoco(ativo: Element | null): HTMLElement[] {
  if (!ativo || ativo === document.body || !(ativo instanceof HTMLElement)) return [];
  const lista: HTMLElement[] = [ativo];
  const menu = ativo.closest('[role="menu"]');
  const idDoGatilho = menu?.getAttribute('aria-labelledby');
  const gatilho = idDoGatilho ? document.getElementById(idDoGatilho) : null;
  if (gatilho) lista.push(gatilho);
  const janela = ativo.closest(SELETOR_DE_JANELA);
  const daJanela = janela ? destinosDaJanela.get(janela) : undefined;
  if (daJanela) lista.push(...daJanela);
  return lista;
}

/** Foca o primeiro destino que ainda existe e aceita o foco. */
export function focarPrimeiroDisponivel(destinos: HTMLElement[]): boolean {
  for (const alvo of destinos) {
    if (!alvo.isConnected) continue;
    alvo.focus();
    if (document.activeElement === alvo) return true;
  }
  return false;
}

/**
 * Janela sem DialogDescription: o Radix aponta aria-describedby para um id que
 * não existe (o leitor de tela não tem o que ler e o console reclama, checkup
 * T39). Quando a janela abre e o id não está na página, tira o atributo.
 */
export function tirarDescricaoQueNaoExiste(el: HTMLElement | null) {
  if (!el) return;
  const id = el.getAttribute('aria-describedby');
  if (id && !id.split(/\s+/).some((parte) => document.getElementById(parte))) {
    el.removeAttribute('aria-describedby');
  }
}

function juntarRefs<T>(...refs: Array<Ref<T> | ((valor: T | null) => void) | undefined>) {
  return (valor: T | null) => {
    for (const r of refs) {
      if (!r) continue;
      if (typeof r === 'function') r(valor);
      else (r as MutableRefObject<T | null>).current = valor;
    }
  };
}

/**
 * Liga no Content da janela: `ref` (junta com o ref de quem usa),
 * `onOpenAutoFocus` e `onCloseAutoFocus` (chamam os de quem usa antes; se
 * ele impediu o padrão no fechamento, respeita).
 */
export function useVoltarFoco<T extends HTMLElement>(
  refDeFora: Ref<T> | undefined,
  onOpenAutoFocusDeFora?: (evento: Event) => void,
  onCloseAutoFocusDeFora?: (evento: Event) => void,
) {
  const conteudo = useRef<T | null>(null);
  const destinos = useRef<HTMLElement[]>([]);

  // O Content compartilhado fica montado com a janela fechada; o que conta é
  // o instante em que ela ABRE: o Radix avisa aqui antes de mover o foco
  // para dentro, então o foco ainda está onde a pessoa estava.
  const onOpenAutoFocus = useCallback(
    (evento: Event) => {
      let achados = destinosDoFoco(document.activeElement);
      if (achados.length === 0 && heranca && Date.now() - heranca.quando < VALIDADE_DA_HERANCA_MS) {
        achados = heranca.destinos;
      }
      heranca = null;
      destinos.current = achados;
      if (conteudo.current) destinosDaJanela.set(conteudo.current, destinos.current);
      onOpenAutoFocusDeFora?.(evento);
    },
    [onOpenAutoFocusDeFora],
  );

  const onCloseAutoFocus = useCallback(
    (evento: Event) => {
      onCloseAutoFocusDeFora?.(evento);
      if (evento.defaultPrevented) return;
      const vivos = destinos.current.filter((el) => el.isConnected);
      if (vivos.length === 0) return; // nada mais existe: fica o padrão do Radix
      // Outra janela abriu NO LUGAR desta (janela que troca por outra): o foco
      // é dela. Já se esta foi aberta de dentro de outra que continua aberta,
      // o foco volta para o botão de lá.
      const outrasAbertas = Array.from(document.querySelectorAll(SELETOR_DE_JANELA)).filter(
        (el) => el !== conteudo.current && el.getAttribute('data-state') === 'open',
      );
      evento.preventDefault();
      if (outrasAbertas.length > 0 && !outrasAbertas.some((j) => j.contains(vivos[0] ?? null))) {
        // A nova pode ter aberto antes (com o foco já perdido, sem destino):
        // ela passa a voltar para onde esta voltaria. Se ainda vai abrir, herda.
        for (const outra of outrasAbertas) {
          const daOutra = destinosDaJanela.get(outra);
          if (daOutra && daOutra.length === 0) daOutra.push(...vivos);
        }
        heranca = { destinos: vivos, quando: Date.now() };
        return;
      }
      focarPrimeiroDisponivel(vivos);
    },
    [onCloseAutoFocusDeFora],
  );

  const ref = useMemo(() => juntarRefs<T>(conteudo, refDeFora, tirarDescricaoQueNaoExiste), [refDeFora]);
  return { ref, onOpenAutoFocus, onCloseAutoFocus };
}
