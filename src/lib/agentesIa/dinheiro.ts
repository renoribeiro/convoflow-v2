/** Campos de dinheiro do Admin › Ajustes de IA: a pessoa digita reais, o banco guarda centavos. */

/** "1.234,50" → 123450. Vazio → null (ainda não decidido). undefined = não é um valor em reais. */
export function centavosDe(texto: string): number | null | undefined {
  const t = texto.trim().replace(/^r\$\s*/i, '');
  if (!t) return null;
  if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(t) && !/^\d+\.\d{1,2}$/.test(t)) return undefined;
  // "12.50" é doze e cinquenta; "1.250" e "1.250,00" são mil duzentos e cinquenta.
  const numero = /^\d+\.\d{1,2}$/.test(t) ? Number(t) : Number(t.replace(/\./g, '').replace(',', '.'));
  const centavos = Math.round(numero * 100);
  return centavos > 0 && centavos <= 100_000_00 ? centavos : undefined;
}

/** 123450 → "1234,50"; null → "". */
export const textoDosCentavos = (centavos: number | null | undefined): string =>
  centavos === null || centavos === undefined ? '' : (centavos / 100).toFixed(2).replace('.', ',');

/** "6,05" → 6.05, entre 1 e 50. null = não vale. */
export function cotacaoDe(texto: string): number | null {
  const n = Number(texto.trim().replace(',', '.'));
  return texto.trim() && Number.isFinite(n) && n >= 1 && n <= 50 ? Math.round(n * 10_000) / 10_000 : null;
}

/** Os últimos meses, do atual para trás: [{ valor: "2026-12-01", rotulo: "dezembro de 2026" }]. */
export function ultimosMeses(hoje: Date, quantos = 6): Array<{ valor: string; rotulo: string }> {
  const [ano = 0, mes = 1] = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' })
    .format(hoje)
    .split('-')
    .map(Number);
  return Array.from({ length: quantos }, (_, i) => {
    const d = new Date(Date.UTC(ano, mes - 1 - i, 1));
    return {
      valor: d.toISOString().slice(0, 10),
      rotulo: new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(d),
    };
  });
}
