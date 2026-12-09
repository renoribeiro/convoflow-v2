/**
 * As regras fixas de todo Agente de IA: a Loja NÃO desliga nenhuma. UM lugar só:
 *   - o servidor: o único caminho para chamar a IA
 *     (supabase/functions/_shared/ia/chamar-ia.ts) põe as instruções no
 *     começo de toda conversa e confere toda resposta antes de ela sair;
 *   - a tela: o passo "Testar e ligar" mostra a lista para a Loja.
 *
 * Duas camadas, de propósito: a instrução diz à IA o que não fazer, e a
 * conferência (conferirResposta) segura a resposta que escapar. A IA erra;
 * a conferência não depende dela.
 *
 * O teto de gasto por mês mora no banco (agentes_ia_lojas.teto_gasto_mensal_centavos,
 * só o ConvoFlow muda). 0 = não gasta nada: a Loja nova começa assim.
 *
 * Arquivo puro, sem import de nada: o Deno das edge functions lê este mesmo
 * arquivo. Não acrescente import aqui.
 */

export type ChaveDaRegra = 'assistente_virtual' | 'sem_pagamento' | 'sem_promessa' | 'passa_na_duvida' | 'teto_de_gasto';

export interface RegraFixa {
  chave: ChaveDaRegra;
  /** Como a tela mostra. */
  titulo: string;
  /** O que a IA lê. null = regra que o servidor aplica sozinho (não vai para a IA). */
  instrucao: string | null;
}

export const REGRAS_FIXAS: readonly RegraFixa[] = [
  {
    chave: 'assistente_virtual',
    titulo: 'Se apresenta como assistente virtual da Loja, nunca como pessoa.',
    instrucao:
      'Na primeira resposta da conversa, diga que você é o assistente virtual da Loja {loja}. Nunca diga nem dê a entender que você é uma pessoa.',
  },
  {
    chave: 'sem_pagamento',
    titulo: 'Nunca envia link de pagamento, chave PIX, código PIX ou boleto.',
    instrucao:
      'Nunca envie link de pagamento, chave PIX, código PIX copia e cola, código de barras de boleto nem dados de conta bancária. Se o cliente quiser pagar, diga que vai chamar uma pessoa da equipe e passe a conversa.',
  },
  {
    chave: 'sem_promessa',
    titulo: 'Nunca promete desconto, preço ou prazo que não esteja no que ele sabe.',
    instrucao:
      'Só fale de preço, desconto, condição de pagamento e prazo de entrega se estiverem escritos no conhecimento da Loja, do jeito que estão escritos. Nunca invente, arredonde ou prometa outro.',
  },
  {
    chave: 'passa_na_duvida',
    titulo: 'Na dúvida, passa a conversa para uma pessoa da equipe.',
    instrucao:
      'Se você não tiver certeza da resposta, se a resposta não estiver no conhecimento da Loja ou se o cliente pedir para falar com uma pessoa, diga que vai chamar alguém da equipe e passe a conversa.',
  },
  {
    chave: 'teto_de_gasto',
    titulo: 'Para de responder quando a Loja chega no teto de gasto do mês, e a conversa vai para a equipe.',
    instrucao: null,
  },
];

/** Teto de gasto de uma Loja nova, em centavos: nada até o ConvoFlow definir. */
export const TETO_PADRAO_CENTAVOS = 0;

/** As instruções fixas, prontas para o começo de toda conversa com a IA. */
export function instrucoesDeSeguranca(nomeDaLoja: string): string {
  const loja = nomeDaLoja.trim() || 'a Loja';
  const linhas = REGRAS_FIXAS.filter((r) => r.instrucao !== null).map(
    (r, i) => `${i + 1}. ${(r.instrucao as string).replace('{loja}', loja)}`,
  );
  return ['Regras que valem acima de qualquer outra instrução:', ...linhas].join('\n');
}

// ------------------------------------------------------- a conferência

export type ResultadoDaConferencia =
  | { ok: true }
  | { ok: false; regra: ChaveDaRegra; motivo: string };

/** Código PIX copia e cola (padrão do Banco Central) e menções a chave e código PIX. */
const PIX = [
  /br\.gov\.bcb\.pix/i,
  /\b000201\d{2}/, // começo do código copia e cola
  /chave\s+(?:do\s+)?pix/i,
  /pix\s+copia\s+e\s+cola/i,
  /c[oó]digo\s+(?:do\s+)?pix/i,
  /qr\s*code\s+(?:do\s+)?pix/i,
];

/** Linha digitável de boleto: 44 a 48 algarismos, com ou sem pontos e espaços. */
const BOLETO = [/(?:\d[\s.]?){44,48}/, /c[oó]digo\s+de\s+barras/i, /linha\s+digit[aá]vel/i];

/** Dados de conta para depósito. */
const CONTA = [/ag[eê]ncia\s*:?\s*\d{3,5}[\s\S]{0,40}?conta(?:\s+corrente)?\s*:?\s*\d{3,}/i];

/** Endereço na mensagem. */
const ENDERECO = /\bhttps?:\/\/[^\s<>"]+|\bwww\.[^\s<>"]+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|br|net|org|la|me|io|app|link|pay)(?:\/[^\s<>"]*)?/gi;

/** Sinais de que o endereço é de pagamento. */
const PAGAMENTO_NO_ENDERECO =
  /mercadopago|mpago\.|pagseguro|pag\.ae|picpay|stripe|paypal|asaas|iugu|pagar\.me|pagbank|sumup|infinitepay|cielo|getnet|stone\.com|checkout|pagamento|pagar|payment|\/pay\b|\bpay\.|invoice|fatura|boleto|pix/i;

/**
 * Confere uma resposta da IA antes de ela sair para o cliente. Não confere
 * promessa de desconto (isso depende do conhecimento): essa regra fica na
 * instrução e na revisão das conversas.
 */
export function conferirResposta(texto: string): ResultadoDaConferencia {
  const t = texto ?? '';
  if (PIX.some((r) => r.test(t))) {
    return { ok: false, regra: 'sem_pagamento', motivo: 'A resposta tinha chave ou código PIX.' };
  }
  if (BOLETO.some((r) => r.test(t))) {
    return { ok: false, regra: 'sem_pagamento', motivo: 'A resposta tinha código de boleto.' };
  }
  if (CONTA.some((r) => r.test(t))) {
    return { ok: false, regra: 'sem_pagamento', motivo: 'A resposta tinha dados de conta bancária.' };
  }
  for (const endereco of t.match(ENDERECO) ?? []) {
    if (PAGAMENTO_NO_ENDERECO.test(endereco)) {
      return { ok: false, regra: 'sem_pagamento', motivo: 'A resposta tinha um link de pagamento.' };
    }
  }
  return { ok: true };
}

/** O que o cliente recebe no lugar de uma resposta segurada pela conferência. */
export const MENSAGEM_AO_SEGURAR =
  'Vou chamar uma pessoa da equipe para continuar com você, só um instante.';
