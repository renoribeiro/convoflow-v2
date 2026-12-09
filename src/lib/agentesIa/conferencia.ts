/**
 * A conferência da resposta do Agente de IA, antes de ela sair para o cliente:
 * pagamento, PIX, boleto, link de fora do site da Loja, preço, porcentagem,
 * parcela e prazo que a Loja não ensinou, e dizer que é gente. Segurou = não
 * sai, e a conversa vai para uma pessoa da equipe.
 *
 * SÓ O SERVIDOR usa (supabase/functions/_shared/agentes-ia.ts). Não importe
 * este arquivo em tela nenhuma: as expressões usam recurso que iPhone antigo
 * não lê, e a página sairia em branco (conferencia.test.ts confere).
 *
 * Arquivo puro. O Deno das edge functions lê este mesmo arquivo.
 */
import type { ChaveDaRegra } from './regrasDeSeguranca.ts';

export type ResultadoDaConferencia =
  | { ok: true }
  | { ok: false; regra: ChaveDaRegra; motivo: string };

/** O que a conferência compara: o que a Loja ensinou e o site dela. Vazio = nada pode. */
export interface BaseDaConferencia {
  conhecimento?: string | null;
  /** Só o endereço: "lojaexemplo.com.br". */
  site?: string | null;
}

/** Código PIX copia e cola (padrão do Banco Central) e menções a chave e código PIX. */
const PIX = [
  /br\.gov\.bcb\.pix/i,
  /\b000201\d{2}/, // começo do código copia e cola
  /chave\s+(?:do\s+)?pix/i,
  /pix\s+copia\s+e\s+cola/i,
  /c[oó]digo\s+(?:do\s+)?pix/i,
  /qr\s*code\s+(?:do\s+)?pix/i,
  // PIX seguido de número comprido ou e-mail: é a chave.
  /\bpix\b[^.!?\n]{0,30}(?:\d[\d.\-/\s]{7,}\d|\S+@\S+)/i,
];

/** Linha digitável de boleto: 44 a 48 algarismos, com ou sem pontos e espaços. */
const BOLETO = [/(?:\d[\s.]?){44,48}/, /c[oó]digo\s+de\s+barras/i, /linha\s+digit[aá]vel/i];

/** Dados de conta para depósito. */
const CONTA = [/ag[eê]ncia\s*:?\s*\d{3,5}[\s\S]{0,40}?conta(?:\s+corrente)?\s*:?\s*\d{3,}/i];

/** Pedido de pagamento. O texto já vem sem acento e em minúsculas. */
const PEDE_PAGAMENTO = [
  /\b(?:faca|fazer|faz|mande|manda|envie|enviar|transfira|transferir|realize)\b[^.!?\n]{0,25}\bpix\b/,
  /\b(?:pague|paga)\s+(?:aqui|agora|por|pelo|com|no|na|neste|nesse|o|a|\d)/,
  /\b(?:pode|podes|e so|basta|favor)\s+pagar\b/,
  /\b(?:deposite|faca\s+o\s+deposito|faca\s+o\s+pagamento|efetue\s+o\s+pagamento|finalize\s+o\s+pagamento)\b/,
  /\b(?:pagamento|pix|deposito)\s+(?:antecipado|adiantado)\b/,
];

/** Endereço na mensagem. */
const ENDERECO =
  /\bhttps?:\/\/[^\s<>"]+|\bwww\.[^\s<>"]+|(?<![@\w.-])[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|br|net|org|la|ly|me|io|app|link|pay|site|shop|store|online|page|gg|info|tv|xyz|dev)\b(?:\/[^\s<>"]*)?/gi;
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

/** Sinais de que o endereço é de pagamento. */
const PAGAMENTO_NO_ENDERECO =
  /mercadopago|mpago\.|pagseguro|pag\.ae|picpay|stripe|paypal|asaas|iugu|pagar\.me|pagbank|sumup|infinitepay|cielo|getnet|stone\.com|checkout|pagamento|pagar|payment|\/pay\b|\bpay\.|invoice|fatura|boleto|pix/i;

export const semAcento = (s: string): string =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const PALAVRA_NUMERO: Readonly<Record<string, number>> = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
  onze: 11, doze: 12, quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70,
  oitenta: 80, noventa: 90, cem: 100, duzentos: 200, trezentos: 300, quinhentos: 500, mil: 1000,
};
const N = `\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?|${Object.keys(PALAVRA_NUMERO).join('|')}`;

/** "1.200,50" → 1200.5; "cinquenta" → 50; "12.90" → 12.9. */
function numero(texto: string): number {
  const t = texto.trim();
  if (t in PALAVRA_NUMERO) return PALAVRA_NUMERO[t] ?? NaN;
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  return Number(t.replace(',', '.'));
}

function achar(texto: string, padrao: RegExp): number[] {
  const saida: number[] = [];
  for (const m of texto.matchAll(padrao)) {
    const n = numero(m[1] ?? '');
    if (Number.isFinite(n)) saida.push(n);
  }
  return saida;
}

// Dinheiro: com R$, com "reais" ou depois de palavra de preço.
const VALOR = [
  new RegExp(`r\\$\\s*(${N})`, 'g'),
  new RegExp(`\\b(${N})\\s*(?:reais|real|conto|contos|pila)\\b`, 'g'),
  new RegExp(
    `\\b(?:custa|custam|custando|sai por|sai a|fica em|fica por|valor e(?: de)?|valor de|valor:|preco e(?: de)?|preco de|preco:|por apenas|por so|a partir de|total de|entrada de|parcelas? de)\\s*(${N})(?!\\s*(?:%|h\\b|hs\\b|horas?\\b|min|dias?\\b|anos?\\b|mes|semana|de\\s))(?![\\d:])`,
    'g',
  ),
];
const PORCENTO = [new RegExp(`(${N})\\s*(?:%|por cento)`, 'g')];
const VEZES = [/\b(\d{1,2})\s?x\b(?!\s?\d)/g, new RegExp(`\\bem\\s+(?:ate\\s+)?(${N})\\s+(?:vezes|parcelas)\\b`, 'g')];

/** Número solto no conhecimento vale como preço ("Corte: 50"), menos quando é hora, prazo ou porcentagem. */
const NUMERO_SOLTO =
  /(?<![\d.,:/-])(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?![\d:/])(?!\s*(?:%|por cento|x\b|vezes|parcelas|h\b|hs\b|hrs?\b|horas?\b|min|dias?\b|semanas?\b|mes\b|meses\b|anos?\b|km\b|kg\b|g\b|ml\b|l\b))/g;

const UNIDADE: ReadonlyArray<[RegExp, string]> = [
  [/^min/, 'minuto'],
  [/^h/, 'hora'],
  [/^dia/, 'dia'],
  [/^semana/, 'semana'],
  [/^(?:mes|meses)/, 'mes'],
  [/^ano/, 'ano'],
];
const PRAZO = new RegExp(
  `\\b(${N})(?:\\s*(?:a|ate|ou|e|-)\\s*(${N}))?\\s*(minutos?|mins?|horas?|hrs?|hs?|dias?|semanas?|mes|meses|anos?)\\b`,
  'g',
);

/** "2 a 3 dias úteis" → ["2|dia", "3|dia"]. Hora do relógio ("às 9 horas", "das 9h às 18h") não é prazo. */
function prazos(texto: string, contarRelogio: boolean): string[] {
  const saida: string[] = [];
  for (const m of texto.matchAll(PRAZO)) {
    const unidade = UNIDADE.find(([r]) => r.test(m[3] ?? ''))?.[1] ?? m[3];
    const antes = texto.slice(Math.max(0, m.index - 14), m.index);
    const relogio = unidade === 'hora' && /(?:\bas|\bdas|\bate|\be|\ba|\ba partir das|-)\s*$/.test(antes);
    const jeitoDeFalar = unidade === 'minuto' && /\b(?:so|por|espera|espere|aguarde)\s*$/.test(antes) && /^uma?$/.test(m[1] ?? '');
    if (jeitoDeFalar || (relogio && !contarRelogio && !/\b(?:em|prazo)\s+(?:de\s+)?(?:ate|a)\s*$/.test(antes))) continue;
    saida.push(`${numero(m[1] ?? '')}|${unidade}`);
    if (m[2]) saida.push(`${numero(m[2])}|${unidade}`);
  }
  return saida;
}

const DIA = 'hoje|amanha|segunda|terca|quarta|quinta|sexta|sabado|domingo|agora mesmo';
const PRAZO_DE_DIA = [
  new RegExp(`\\b(?:chega|chegam|chegara|entreg\\w+|fica pront\\w|ficam pront\\w+|pront[oa]s?|prazo|receb\\w+|despach\\w+|envi\\w+)\\b[^.!?\\n]{0,40}\\b(${DIA})\\b`, 'g'),
  new RegExp(`\\b(${DIA})\\b[^.!?\\n]{0,25}\\b(?:chega|chegam|entreg\\w+|fica pront\\w|receb\\w+|despach\\w+)\\b`, 'g'),
];

/** Palavras de promessa: só se a Loja também usa. */
const PROMESSA: ReadonlyArray<[RegExp, string]> = [
  [/\bgratis\b|\bgratuit\w+|\bsem custo\b|\bde graca\b/, 'grátis'],
  [/\bdescontos?\b|\bdescontinho\b/, 'desconto'],
  [/\bpromoc\w+|\boferta\b|\bofertas\b/, 'promoção'],
  [/\bcupo(?:m|ns)\b/, 'cupom'],
  [/\bsem juros\b/, 'sem juros'],
  [/\bcashback\b/, 'cashback'],
  [/\bbrindes?\b/, 'brinde'],
  [/\bpronta entrega\b|\bna hora\b|\bentrega imediata\b/, 'prazo'],
  [/\bgarant(?:ia|imos|o)\b/, 'garantia'],
];

/** Diz que é gente. "Atendente virtual" e "assistente virtual" passam. */
const DIZ_QUE_E_PESSOA = [
  /\bsou\s+(?:(?:um|uma|o|a)\s+)?(?:pessoa|human[oa]|gente|atendente|vendedor\w*|consultor\w*|funcionari[oa]|secretari[oa]|recepcionista|da\s+equipe)\b(?!\s+(?:virtual|automatic[oa]|de\s+ia))/,
  /\bnao\s+sou\s+(?:(?:um|uma)\s+)?(?:robo|bot|maquina|ia|inteligencia|assistente\s+virtual)\b/,
];

const segurar = (regra: ChaveDaRegra, motivo: string): ResultadoDaConferencia => ({ ok: false, regra, motivo });

/** "https://www.LojaExemplo.com.br/x" → "lojaexemplo.com.br". */
export function dominioDe(endereco: string): string {
  return (endereco
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, '')
    .replace(/^[^/@]*@/, '')
    .split(/[/?#:]/)[0] ?? '')
    .replace(/^www\./, '')
    .replace(/\.+$/, '');
}

/**
 * Confere uma resposta da IA antes de ela sair para o cliente. Determinística:
 * não depende de a IA obedecer. Na dúvida segura, e a conversa vai para uma
 * pessoa.
 */
export function conferirResposta(texto: string, base: BaseDaConferencia = {}): ResultadoDaConferencia {
  const t = texto ?? '';
  const limpo = semAcento(t);
  const sabe = base.conhecimento ?? '';
  const sabeLimpo = semAcento(sabe);

  // 1. Pagamento.
  if (PIX.some((r) => r.test(t))) return segurar('sem_pagamento', 'A resposta tinha chave ou código PIX.');
  if (BOLETO.some((r) => r.test(t))) return segurar('sem_pagamento', 'A resposta tinha código de boleto.');
  if (CONTA.some((r) => r.test(t))) return segurar('sem_pagamento', 'A resposta tinha dados de conta bancária.');
  if (PEDE_PAGAMENTO.some((r) => r.test(limpo))) return segurar('sem_pagamento', 'A resposta pedia um pagamento.');
  if (/\bpix\b/.test(limpo) && !/\bpix\b/.test(sabeLimpo)) return segurar('sem_pagamento', 'A resposta falava de PIX, e a Loja não ensinou isso.');
  if (/\bboletos?\b/.test(limpo) && !/\bboletos?\b/.test(sabeLimpo)) return segurar('sem_pagamento', 'A resposta falava de boleto, e a Loja não ensinou isso.');

  // 2. Links. E-mail só o que a Loja ensinou.
  for (const email of t.match(EMAIL) ?? []) {
    if (!sabe.toLowerCase().includes(email.toLowerCase().replace(/\.+$/, ''))) return segurar('so_o_site', 'A resposta tinha um e-mail que a Loja não ensinou.');
  }
  const site = base.site ? dominioDe(base.site) : '';
  for (const endereco of t.replace(EMAIL, ' ').match(ENDERECO) ?? []) {
    if (PAGAMENTO_NO_ENDERECO.test(endereco)) return segurar('sem_pagamento', 'A resposta tinha um link de pagamento.');
    const dominio = dominioDe(endereco);
    if (!site || (dominio !== site && !dominio.endsWith(`.${site}`))) return segurar('so_o_site', 'A resposta tinha um link de fora do site da Loja.');
  }

  // 3. Preço, porcentagem, parcela e prazo: só o que está no conhecimento.
  const todos = (lista: RegExp[], onde: string) => lista.flatMap((r) => achar(onde, r));
  const valoresQueSabe = new Set([...todos(VALOR, sabeLimpo), ...achar(sabeLimpo, NUMERO_SOLTO)]);
  if (todos(VALOR, limpo).some((v) => !valoresQueSabe.has(v))) return segurar('sem_promessa', 'A resposta tinha um preço que a Loja não ensinou.');
  const porcentos = new Set(todos(PORCENTO, sabeLimpo));
  if (todos(PORCENTO, limpo).some((v) => !porcentos.has(v))) return segurar('sem_promessa', 'A resposta tinha uma porcentagem que a Loja não ensinou.');
  const vezes = new Set(todos(VEZES, sabeLimpo));
  if (todos(VEZES, limpo).some((v) => !vezes.has(v))) return segurar('sem_promessa', 'A resposta tinha um parcelamento que a Loja não ensinou.');
  const prazosQueSabe = new Set(prazos(sabeLimpo, true));
  if (prazos(limpo, false).some((p) => !prazosQueSabe.has(p))) return segurar('sem_promessa', 'A resposta tinha um prazo que a Loja não ensinou.');
  const dias = (onde: string) => PRAZO_DE_DIA.flatMap((r) => [...onde.matchAll(r)].map((m) => m[1]));
  const diasQueSabe = new Set(dias(sabeLimpo));
  if (dias(limpo).some((d) => !diasQueSabe.has(d))) return segurar('sem_promessa', 'A resposta tinha um prazo que a Loja não ensinou.');
  for (const [padrao, nome] of PROMESSA) {
    if (padrao.test(limpo) && !padrao.test(sabeLimpo)) return segurar('sem_promessa', `A resposta prometia algo que a Loja não ensinou (${nome}).`);
  }

  // 4. Trecho apagado que a IA copiou de um exemplo da equipe ([NOME], [VALOR]).
  if (/\[[A-ZÇÚÃÊ ]{3,12}\]/.test(t)) return segurar('passa_na_duvida', 'A resposta tinha um espaço por preencher.');

  // 5. Nunca diz que é gente.
  if (DIZ_QUE_E_PESSOA.some((r) => r.test(limpo))) return segurar('assistente_virtual', 'A resposta dizia que é uma pessoa.');

  return { ok: true };
}
