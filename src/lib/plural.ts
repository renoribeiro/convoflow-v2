/**
 * Número com a palavra no singular ou no plural, nunca "passo(s)" (T36).
 * `plural(1, 'passo', 'passos')` → "1 passo"; `plural(2, ...)` → "2 passos".
 * O número sai no formato brasileiro (1.234).
 */
export function plural(n: number, um: string, varios: string): string {
  return `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;
}
