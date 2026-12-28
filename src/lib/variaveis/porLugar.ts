/**
 * Fonte única das variáveis que cada lugar do produto aceita em texto de
 * mensagem. Cada lugar troca uma lista diferente no servidor; o que não está
 * na lista chega ao cliente com as chaves, ex.: "Oi {email}".
 *
 * Listas conferidas no motor em 2026-12 (checkup, item C15):
 *  - chatbot: process-chatbot-message (+ as variáveis que o próprio bot grava)
 *  - automação: automation-processor (+ campos personalizados do contato e a
 *    variável capturada)
 *  - campanha: campaign worker
 *  - follow up e sequência: followup-worker (aceita {x} e {{x}})
 */

export type LugarDeVariavel = 'chatbot' | 'automacao' | 'campanha' | 'followup';

export interface VariavelDoLugar {
  token: string;
  label: string;
}

const NOME: VariavelDoLugar = { token: 'name', label: 'Nome do contato' };
const PRIMEIRO: VariavelDoLugar = { token: 'first_name', label: 'Primeiro nome' };
const TELEFONE: VariavelDoLugar = { token: 'phone', label: 'Telefone' };
const EMAIL: VariavelDoLugar = { token: 'email', label: 'Email' };
const DATA: VariavelDoLugar = { token: 'date', label: 'Data atual' };
const HORA: VariavelDoLugar = { token: 'time', label: 'Hora atual' };
const DATA_HORA: VariavelDoLugar = { token: 'datetime', label: 'Data e hora' };

export const VARIAVEIS_POR_LUGAR: Record<LugarDeVariavel, readonly VariavelDoLugar[]> = {
  chatbot: [NOME, PRIMEIRO, TELEFONE, DATA, HORA, DATA_HORA, { token: 'incoming_message', label: 'Última mensagem recebida' }],
  automacao: [NOME, PRIMEIRO, TELEFONE, EMAIL, DATA, HORA, DATA_HORA],
  campanha: [
    NOME,
    PRIMEIRO,
    TELEFONE,
    EMAIL,
    { token: 'nome', label: 'Nome do contato' },
    { token: 'primeiro_nome', label: 'Primeiro nome' },
    { token: 'telefone', label: 'Telefone' },
  ],
  followup: [
    { token: 'contact_name', label: 'Nome do contato' },
    PRIMEIRO,
    TELEFONE,
    EMAIL,
    { token: 'nome', label: 'Nome do contato' },
    { token: 'primeiro_nome', label: 'Primeiro nome' },
    { token: 'telefone', label: 'Telefone' },
  ],
};

/**
 * O que a tela faz ao salvar um texto com variável que o lugar não aceita.
 *  - bloquear: a lista do lugar é fechada e o texto chegaria errado ao cliente
 *    (campanha e follow up: ninguém cria variável própria ali).
 *  - avisar: a lista é aberta (variável que o bot grava, campo personalizado do
 *    contato) e a tela não consegue conferir todas; avisa e deixa salvar.
 */
export const REGRA_DO_LUGAR: Record<LugarDeVariavel, 'bloquear' | 'avisar'> = {
  chatbot: 'avisar',
  automacao: 'avisar',
  campanha: 'bloquear',
  followup: 'bloquear',
};

export function fichasDoLugar(lugar: LugarDeVariavel): readonly VariavelDoLugar[] {
  return VARIAVEIS_POR_LUGAR[lugar];
}

const FICHA = /\{\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}\}|\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}/g;

/**
 * As variáveis do texto que o lugar não troca, na forma como a pessoa digitou
 * (sem repetir). `extras` são as que o lugar aceita além da lista fixa (as que
 * o bot ou a automação gravam).
 */
export function variaveisQueNaoFuncionam(
  texto: string | null | undefined,
  lugar: LugarDeVariavel,
  extras: readonly string[] = [],
): string[] {
  if (!texto) return [];
  const aceitas = new Set<string>([...VARIAVEIS_POR_LUGAR[lugar].map((v) => v.token), ...extras]);
  const fora: string[] = [];
  for (const m of texto.matchAll(FICHA)) {
    const dupla = m[1] !== undefined;
    const token = (m[1] ?? m[2])!;
    const funciona = aceitas.has(token) && (!dupla || lugar === 'followup');
    const forma = dupla ? `{{${token}}}` : `{${token}}`;
    if (!funciona && !fora.includes(forma)) fora.push(forma);
  }
  return fora;
}

export function avisoDeVariaveis(fora: readonly string[], regra: 'bloquear' | 'avisar' = 'bloquear'): string {
  const lista = fora.join(', ');
  return regra === 'bloquear'
    ? `Estas variáveis não funcionam aqui e chegariam ao cliente com as chaves: ${lista}. Troque ou apague antes de salvar.`
    : `Estas variáveis podem não funcionar aqui e chegariam ao cliente com as chaves: ${lista}. Se não for de propósito, troque ou apague.`;
}

export interface ConferenciaDeVariaveis {
  fora: string[];
  regra: 'bloquear' | 'avisar';
  /** A frase pronta para a tela; nula quando está tudo certo. */
  mensagem: string | null;
}

/** Confere vários textos de uma vez (corpo e legenda, por exemplo). */
export function conferirTextos(
  textos: readonly (string | null | undefined)[],
  lugar: LugarDeVariavel,
  extras: readonly string[] = [],
): ConferenciaDeVariaveis {
  const fora: string[] = [];
  for (const t of textos) {
    for (const v of variaveisQueNaoFuncionam(t, lugar, extras)) if (!fora.includes(v)) fora.push(v);
  }
  const regra = REGRA_DO_LUGAR[lugar];
  return { fora, regra, mensagem: fora.length ? avisoDeVariaveis(fora, regra) : null };
}
