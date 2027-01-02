/**
 * A marca em uso: UMA fonte para nome, logo, cores e suporte.
 *
 * Fica num módulo (não só num contexto React) porque muitos textos nascem
 * fora de componente: toasts dos hooks, mensagens de erro, descrições de
 * cargo. Quem está em componente usa `useMarca()` (re-renderiza quando a
 * marca chega); quem está fora chama `nomeDaMarca()` na hora de montar o
 * texto, nunca no topo do módulo (o topo roda antes de a marca chegar).
 */
import { useSyncExternalStore } from 'react';
import { MARCA_PADRAO, NOME_CONVOFLOW, type Marca, type SuporteDaMarca } from './padrao';

let marca: Marca = MARCA_PADRAO;
const ouvintes = new Set<() => void>();

export function marcaAtual(): Marca {
  return marca;
}

export function definirMarca(nova: Marca): void {
  marca = nova;
  ouvintes.forEach((f) => f());
}

/** Troca só o suporte (chega depois do login, por outra função do banco). */
export function definirSuporte(suporte: SuporteDaMarca): void {
  if (marca.padrao) return;
  definirMarca({ ...marca, suporte });
}

function ouvir(f: () => void): () => void {
  ouvintes.add(f);
  return () => ouvintes.delete(f);
}

/** A marca em uso, para componentes. */
export function useMarca(): Marca {
  return useSyncExternalStore(ouvir, marcaAtual, marcaAtual);
}

/** O nome que a pessoa vê ("ConvoFlow" ou o nome da Revenda). */
export function nomeDaMarca(): string {
  return marca.nome;
}

/**
 * Email de suporte da marca. Na marca de Revenda ele chega depois do login;
 * até lá (ou se a busca falhar) fica nulo, e quem mostra o texto diz só
 * "fale com o suporte".
 */
export function emailDeSuporte(): string | null {
  return marca.suporte.email;
}

/** "fale com o suporte do ConvoFlow" / "fale com o suporte da Alfa Atende". */
export function suporteDaMarca(): string {
  return `o suporte do ${marca.nome}`;
}

/**
 * Texto com a marca. Escrito com "ConvoFlow", sai com o nome da marca em uso.
 * Duas exceções:
 * - `[[ConvoFlow]]` fica sempre "ConvoFlow": é o nome que OUTRO sistema mostra
 *   (o app na tela de permissão da Meta e do Instagram, o cabeçalho
 *   X-ConvoFlow-Signature) ou a própria plataforma nas telas do Superadmin.
 * - O email de suporte do ConvoFlow vira o da marca (ou some da frase, se a
 *   marca ainda não tem o email carregado).
 */
export function comMarca(texto: string, m?: Marca): string;
export function comMarca(texto: string | null | undefined, m?: Marca): string | null | undefined;
export function comMarca(texto: string | null | undefined, m: Marca = marca): string | null | undefined {
  // Texto que vem do banco pode faltar (aviso sem mensagem): a tela não pode cair.
  if (typeof texto !== 'string') return texto;
  if (!texto.includes('ConvoFlow') && !texto.includes('convoflow.com.br')) return texto;
  const FIXO = '\u0000';
  let t = texto.replace(/\[\[ConvoFlow\]\]/g, FIXO);
  if (!m.padrao) {
    const email = m.suporte.email;
    t = email
      ? t.replace(/contato@convoflow\.com\.br/g, email)
      : t
          .replace(/([Ee])screva para contato@convoflow\.com\.br/g, (_, e: string) => `${e === 'E' ? 'F' : 'f'}ale com o suporte`)
          .replace(/([Ff])ale com contato@convoflow\.com\.br/g, '$1ale com o suporte')
          .replace(/\s*:?\s*\(?contato@convoflow\.com\.br\)?/g, '');
    // Sem lookbehind: o site ainda atende Safari 14 (build.target do vite.config.ts).
    t = t.replace(/\bConvoFlow\b/g, m.nome);
  }
  return t.split(FIXO).join(NOME_CONVOFLOW);
}

/** `comMarca` em todo texto de um objeto (entrada de ajuda, tutorial). */
export function objetoComMarca<T>(valor: T, m: Marca = marca): T {
  if (typeof valor === 'string') return comMarca(valor, m) as T;
  if (Array.isArray(valor)) return valor.map((v) => objetoComMarca(v, m)) as T;
  if (valor && typeof valor === 'object') {
    const saida: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(valor)) saida[k] = objetoComMarca(v, m);
    return saida as T;
  }
  return valor;
}
