/**
 * Sessão que terminou sem a pessoa pedir (checkup 2026-12, item 3, S09).
 *
 * Desde 2026-12-30 o Supabase encerra a sessão depois de 7 dias sem uso ou 30
 * dias desde a entrada. Ela também termina quando a pessoa sai em outra aba,
 * troca a senha em outro aparelho, ou quando quem administra a equipe suspende
 * o acesso. Em todos esses casos a tela de entrar diz o porquê, e o que a
 * pessoa estava escrevendo não some calado: os textos da tela são guardados
 * NA MEMÓRIA desta aba (nunca no armazenamento do navegador, que sobrevive a
 * outra pessoa no mesmo computador) e mostrados na tela de entrar, com
 * "Copiar".
 *
 * Duas formas de chegar aqui:
 *   - a sessão termina com a tela aberta: o AuthContext recebe SIGNED_OUT sem
 *     ter pedido (não veio do "Sair") e chama `registrarSessaoTerminada`
 *     com os textos da tela;
 *   - a pessoa abre o site depois de dias e a sessão guardada já não vale: o
 *     AuthContext vê que havia uma sessão guardada ao abrir e que o Supabase
 *     não a aceitou.
 */
import { useSyncExternalStore } from 'react';

export const SESSAO_TERMINOU_TITULO = 'Sua sessão terminou';

export const SESSAO_TERMINOU_MOTIVO =
  'Entre de novo para continuar. Isso acontece quando você sai em outra aba ou aparelho, troca a senha, fica 7 dias sem usar o ConvoFlow, completa 30 dias desde a última entrada, ou quando quem administra a sua equipe suspende o seu acesso.';

export const SESSAO_TERMINOU_TEXTOS =
  'Você estava escrevendo isto quando a sessão terminou. Copie o que quiser guardar antes de continuar: ao fechar ou recarregar esta aba, some.';

export interface TextoGuardado {
  rotulo: string;
  texto: string;
}

interface Aviso {
  textos: TextoGuardado[];
}

/** No máximo isso de cada: o bastante para uma mensagem longa, sem pesar. */
const MAX_TEXTOS = 10;
const MAX_CARACTERES = 5000;

const TIPOS_DE_TEXTO = new Set(['', 'text', 'search', 'email', 'url', 'tel', 'number']);

function rotuloDoCampo(campo: HTMLInputElement | HTMLTextAreaElement, doc: Document): string {
  const aria = campo.getAttribute('aria-label')?.trim();
  if (aria) return aria;
  if (campo.id) {
    const label = doc.querySelector(`label[for="${CSS.escape(campo.id)}"]`)?.textContent?.trim();
    if (label) return label;
  }
  const envolvendo = campo.closest('label')?.textContent?.trim();
  if (envolvendo) return envolvendo;
  const dica = campo.getAttribute('placeholder')?.trim();
  return dica || 'Texto';
}

/**
 * Os textos que a pessoa digitou na tela: campos de texto e caixas de
 * mensagem com algo escrito. Senha nunca; campo só de leitura ou desligado
 * também não (não foi a pessoa que escreveu). Campo marcado com
 * `data-nao-guardar` fica de fora.
 */
export function textosDaTela(doc: Document = document): TextoGuardado[] {
  const campos = Array.from(doc.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('textarea, input'));
  const textos: TextoGuardado[] = [];
  for (const campo of campos) {
    if (textos.length >= MAX_TEXTOS) break;
    if (campo.readOnly || campo.disabled) continue;
    if (campo.closest('[data-nao-guardar]')) continue;
    if (campo instanceof HTMLInputElement && !TIPOS_DE_TEXTO.has(campo.type)) continue;
    const valor = campo.value?.trim() ?? '';
    if (!valor) continue;
    textos.push({ rotulo: rotuloDoCampo(campo, doc), texto: valor.slice(0, MAX_CARACTERES) });
  }
  return textos;
}

let aviso: Aviso | null = null;
const ouvintes = new Set<() => void>();

const avisar = () => ouvintes.forEach((o) => o());

export function registrarSessaoTerminada(textos: TextoGuardado[] = []): void {
  aviso = { textos };
  avisar();
}

export function descartarAvisoDeSessao(): void {
  if (!aviso) return;
  aviso = null;
  avisar();
}

/** Para o teste. */
export function lerAvisoDeSessao(): Aviso | null {
  return aviso;
}

export function useAvisoDeSessaoTerminada(): Aviso | null {
  return useSyncExternalStore(
    (ouvinte) => {
      ouvintes.add(ouvinte);
      return () => ouvintes.delete(ouvinte);
    },
    () => aviso,
    () => aviso,
  );
}

/**
 * Havia uma sessão guardada neste navegador quando o site abriu? Lido uma vez
 * só, antes de o supabase-js conferir a sessão com o servidor (ele apaga a
 * guardada quando o servidor não a aceita).
 */
export function haviaSessaoGuardada(chave: string, armazenamento?: Pick<Storage, 'getItem'> | null): boolean {
  try {
    const alvo = armazenamento === undefined ? window.localStorage : armazenamento;
    return !!alvo?.getItem(chave);
  } catch {
    return false;
  }
}
