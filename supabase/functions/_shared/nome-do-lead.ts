// =============================================================================
// nome-do-lead.ts — o nome que a pessoa digita no chatbot, conferido, e quando
// ele pode virar o nome do contato (2026-11-18; regra estrita desde 2026-11-23)
// =============================================================================
// Usado pela automação pronta "Salvar o nome do lead" (aba Automação, chaves
// lead_name_enabled e lead_name_variable em tenants.settings, desde
// 2026-11-23) e pelo bloco "Atualizar contato" com o campo "Nome do lead"
// (lead_name), que continua valendo para os chatbots que ainda o têm:
//   - tira do começo a saudação ("oi", "olá", "bom dia"...) e depois "meu nome
//     é", "me chamo", "sou o/a", "aqui é";
//   - só aceita de 1 a 4 palavras de nome (mais "da", "de", "do", "das", "dos"
//     e "e" no meio), só letras (acento e apóstrofo valem), sem "?", sem
//     número, e NENHUMA palavra pode ser palavra comum que não é nome (verbo,
//     saudação, abreviação, procedimento, preço...). Correção de 2026-11-23:
//     "Qual preço da limpeza de pele?" virava o nome "Qual". Correção de
//     2026-12-17: só a primeira palavra era conferida, e "Pode enviar",
//     "Preço tbm" e "Na recepção" viraram nome;
//   - cada palavra sai com a primeira letra maiúscula;
//   - só troca o nome do contato quando ele está vazio, é só o telefone ou veio
//     do perfil do WhatsApp (contacts.name_source, migração 20261123000002).
//     Nome salvo à mão por alguém, ou já salvo pelo chatbot, nunca é trocado.
// E a condição "Primeiro contato" (primeiro_contato = sim/nao).
// Sem I/O: o Vitest testa sem Deno.
// =============================================================================

export const CAMPO_NOME_DO_LEAD = 'lead_name';

/** De onde veio o nome do contato (contacts.name_source). */
export const ORIGENS_DO_NOME = ['whatsapp', 'telefone', 'equipe', 'lead'] as const;
export type OrigemDoNome = (typeof ORIGENS_DO_NOME)[number];
/** A origem que o chatbot grava quando salva o nome que a pessoa digitou. */
export const ORIGEM_DO_NOME_DO_LEAD: OrigemDoNome = 'lead';

/** Variável do chatbot que guarda a resposta, como o banco aceita (CHECK da migração 20261123000002). */
export const VARIAVEL_VALIDA = /^[A-Za-z][A-Za-z0-9_]{0,49}$/;

/**
 * A variável que a automação pronta "Salvar o nome do lead" confere, ou null
 * quando o cartão está desligado (ou mal preenchido) na Loja.
 */
export function variavelDoNomeDoLead(settings: unknown): string | null {
  if (!settings || typeof settings !== 'object') return null;
  const s = settings as Record<string, unknown>;
  if (s.lead_name_enabled !== true) return null;
  const v = typeof s.lead_name_variable === 'string' ? s.lead_name_variable.trim() : '';
  return VARIAVEL_VALIDA.test(v) ? v : null;
}
export const VARIAVEL_PRIMEIRO_CONTATO = 'primeiro_contato';
/** Onde a resposta calculada fica guardada na sessão (prefixo reservado: não vai para o contato). */
export const CACHE_PRIMEIRO_CONTATO = '__primeiro_contato';
/** Mensagens mais novas que isso são a própria rajada que abriu o bot, não contato anterior. */
export const JANELA_DA_MENSAGEM_ATUAL_MS = 2 * 60 * 1000;

/** Palavras de nome no máximo (as partículas "da", "de", "do"... não contam). */
const MAX_PALAVRAS = 4;

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const comparavelPalavra = (s: string) => semAcento(s).toLowerCase();

/**
 * Ligam as partes de um nome ("Maria da Silva", "Ana e Pedro"): valem só no
 * meio, nunca na primeira nem na última palavra.
 */
export const PARTICULAS_DE_NOME: ReadonlySet<string> = new Set(['da', 'de', 'do', 'das', 'dos', 'e']);

/**
 * Palavras que nunca são nome, em qualquer posição (comparadas sem acento e em
 * minúsculas). De fora de propósito, porque são nome ou sobrenome de gente:
 * "dias", "sales", "vale", "massa", "rosa", "luz", "paz", "li", "vi",
 * "filho", "neto", "junior".
 */
export const PALAVRAS_QUE_NAO_SAO_NOME: ReadonlySet<string> = new Set([
  // Saudação, cortesia e resposta curta
  'oi', 'oie', 'oii', 'ola', 'opa', 'eai', 'eae', 'alo', 'hello', 'hi', 'hey', 'salve',
  'bom', 'boa', 'dia', 'tarde', 'noite', 'tudo', 'bem', 'beleza', 'blz',
  'obrigado', 'obrigada', 'obg', 'obgd', 'brigado', 'brigada', 'valeu', 'vlw', 'agradeco',
  'desculpa', 'desculpe', 'favor', 'pfv', 'pf', 'pls', 'bj', 'bjo', 'bjs', 'abraco', 'abracos', 'flw', 'tmj',
  'sim', 'nao', 'ok', 'okay', 'oks', 'certo', 'claro', 'pronto', 'perfeito', 'otimo', 'legal',
  'show', 'top', 'bacana', 'combinado', 'entendido', 'entendi', 'exato', 'verdade', 'talvez',
  'kk', 'kkk', 'kkkk', 'rs', 'rsrs', 'haha', 'hehe', 'hum', 'hmm', 'ah', 'eh', 'ue', 'ne',
  // Abreviação de conversa
  'tb', 'tbm', 'tambem', 'vc', 'vcs', 'voce', 'voces', 'pq', 'porq', 'porque', 'q', 'qto', 'qnto',
  'qdo', 'msg', 'info', 'infos', 'msm', 'mt', 'mto', 'mta', 'td', 'tds', 'cmg', 'ctg', 'dps', 'hj',
  'agr', 'ngm', 'nd', 'oq', 'oque', 'sla', 'tlg', 's', 'n',
  // Pergunta e palavra de ligação
  'qual', 'quais', 'quanto', 'quanta', 'quantos', 'quantas', 'como', 'onde', 'quando', 'quem', 'que',
  'para', 'pra', 'pro', 'pras', 'pros', 'com', 'sem', 'no', 'na', 'nos', 'nas', 'num', 'numa',
  'ao', 'aos', 'um', 'uma', 'uns', 'umas', 'o', 'a', 'os', 'as', 'em', 'por', 'pelo', 'pela',
  'eu', 'me', 'mim', 'meu', 'minha', 'meus', 'minhas', 'seu', 'sua', 'seus', 'suas', 'te', 'ti',
  'nosso', 'nossa', 'ele', 'ela', 'eles', 'elas', 'isso', 'isto', 'esse', 'essa', 'este', 'esta',
  'aquele', 'aquela', 'aqui', 'ai', 'ali', 'la', 'ja', 'so', 'mais', 'menos', 'muito', 'muita',
  'pouco', 'agora', 'hoje', 'amanha', 'ontem', 'depois', 'antes', 'ainda', 'entao', 'mas', 'ou',
  'se', 'ate', 'sobre', 'nada', 'nenhum', 'nenhuma', 'todos', 'todas', 'algum', 'alguma',
  'alguem', 'ninguem', 'gente', 'pessoa',
  // Verbo
  'pode', 'posso', 'podemos', 'poderia', 'podia', 'enviar', 'envia', 'envie', 'envio', 'enviou',
  'manda', 'mandar', 'mande', 'mandei', 'mandou', 'quero', 'queria', 'quer', 'querer', 'quiser',
  'gostaria', 'gosto', 'gostei', 'adorei', 'amei', 'preciso', 'precisa', 'precisava', 'tenho', 'tem',
  'temos', 'tinha', 'estou', 'estava', 'to', 'ta', 'fazer', 'faz', 'faco', 'fiz', 'feito', 'saber',
  'sei', 'sabe', 'ver', 'vou', 'vai', 'vamos', 'ir', 'sou', 'somos', 'ser', 'seria', 'era', 'foi',
  'marcar', 'agendar', 'remarcar', 'desmarcar', 'cancelar', 'falar', 'fala', 'falo', 'chamar',
  'chama', 'chamo', 'ligar', 'liga', 'atender', 'atende', 'conhecer', 'entender', 'explicar',
  'informar', 'informa', 'mostrar', 'mostra', 'aguardo', 'aguardando', 'aguarde', 'esperar', 'espero',
  'receber', 'recebi', 'achei', 'acho', 'pagar', 'comprar', 'compra', 'responder', 'responde',
  'perguntar', 'pergunta', 'interesse', 'interessa', 'interessada', 'interessado',
  // Procedimento, serviço e atendimento
  'limpeza', 'botox', 'preenchimento', 'harmonizacao', 'depilacao', 'laser', 'peeling', 'massagem',
  'drenagem', 'estetica', 'tratamento', 'tratamentos', 'procedimento', 'procedimentos', 'avaliacao',
  'consulta', 'consultas', 'exame', 'exames', 'cirurgia', 'implante', 'clareamento', 'aparelho',
  'lente', 'lentes', 'facial', 'corporal', 'unha', 'unhas', 'cabelo', 'sobrancelha', 'sobrancelhas',
  'cilios', 'micropigmentacao', 'pele', 'rosto', 'mancha', 'manchas', 'melasma', 'acne', 'celulite',
  'gordura', 'flacidez', 'emagrecimento', 'dente', 'dentes', 'sessao', 'sessoes', 'pacote', 'pacotes',
  'servico', 'servicos', 'produto', 'produtos', 'agenda', 'agendamento', 'horario', 'horarios',
  'vaga', 'vagas', 'curriculo', 'emprego', 'entrevista', 'clinica', 'consultorio', 'loja', 'empresa',
  'site', 'instagram', 'insta', 'anuncio', 'propaganda', 'whatsapp', 'zap', 'numero', 'telefone',
  'contato', 'endereco', 'local', 'localizacao', 'atendimento', 'atendente', 'informacao',
  'informacoes', 'duvida', 'duvidas', 'ajuda', 'resposta', 'nome', 'sobrenome', 'cliente', 'paciente',
  'teste', 'mae', 'pai', 'marido', 'esposa', 'namorado', 'namorada', 'irma', 'irmao', 'tia', 'tio',
  // Preço
  'preco', 'precos', 'valor', 'valores', 'custa', 'custo', 'orcamento', 'pagamento', 'pix', 'cartao',
  'parcela', 'parcelas', 'parcelado', 'desconto', 'descontos', 'promocao', 'promocoes', 'plano',
  'planos', 'convenio', 'particular', 'gratis',
]);

// Uma palavra de nome: só letras, com apóstrofo no meio (D'Ávila).
const PALAVRA_DE_NOME = /^\p{L}+(?:['’]\p{L}+)*$/u;
// Risada e letra esticada ("kkkk", "hahaha", "simmm", "oiii"): não é nome.
const RISADA_OU_ESTICADA = /^(?:k+|(?:ha)+h?|(?:he)+h?|(?:hu)+|(?:rs)+)$|(\p{L})\1\1/u;

// Saudação no começo da resposta, tirada antes da apresentação (a mais longa primeiro).
const SAUDACOES = [
  'bom dia', 'boa tarde', 'boa noite', 'tudo bem', 'tudo bom', 'e ai', 'eai', 'eae',
  'ola', 'oie', 'oii', 'oi', 'opa', 'alo',
];

// Comparadas sem acento e em minúsculas, no começo da resposta (a mais longa primeiro).
const APRESENTACOES = [
  'o meu nome e', 'meu nome e', 'meu nome', 'eu me chamo', 'me chamo', 'chamo me',
  'eu sou o', 'eu sou a', 'eu sou', 'sou o', 'sou a', 'sou',
  'aqui quem fala e', 'aqui e o', 'aqui e a', 'aqui e', 'quem fala e',
];

function tirarDoComeco(texto: string, frases: string[]): string {
  const base = semAcento(texto).toLowerCase();
  for (const f of frases) {
    if (base === f) return '';
    if (base.startsWith(f) && /[\s,.!:;-]/.test(base.charAt(f.length))) {
      return texto.slice(f.length).replace(/^[\s,.!:;-]+/, '');
    }
  }
  return texto;
}

function maiuscula(palavra: string): string {
  const p = palavra.toLocaleLowerCase('pt-BR');
  if (PARTICULAS_DE_NOME.has(comparavelPalavra(p))) return p;
  return p.charAt(0).toLocaleUpperCase('pt-BR') + p.slice(1);
}

/**
 * O nome (até 4 palavras de nome, primeira letra maiúscula, partículas em
 * minúscula) e o primeiro nome; null quando a resposta não é um nome. Na
 * dúvida, null: sem nome o bot segue sem trocar o contato e sem chamar a
 * pessoa pelo nome.
 */
export function limparNomeDoLead(resposta: unknown): { completo: string; primeiro: string } | null {
  if (typeof resposta !== 'string') return null;
  let t = resposta.normalize('NFC').replace(/\s+/g, ' ').trim();
  // Ponto, vírgula ou exclamação no fim ("Ana.") não tiram o nome.
  t = t.replace(/[.,;!]+$/, '').trim();
  // "Oi, bom dia! Sou a Ana": saudações (uma ou mais) e depois a apresentação.
  for (let antes = ''; antes !== t; ) {
    antes = t;
    t = tirarDoComeco(t, SAUDACOES).trim();
  }
  t = tirarDoComeco(t, APRESENTACOES).trim();
  // Áudio, figurinha ("[Áudio]"), pergunta, número, emoji: não é nome.
  if (!t || t.includes('?') || /\d/.test(t)) return null;
  const palavras = t.split(' ');
  if (!palavras.every((p) => PALAVRA_DE_NOME.test(p))) return null;
  const base = palavras.map(comparavelPalavra);
  const ultima = base.length - 1;
  let palavrasDeNome = 0;
  for (const [i, p] of base.entries()) {
    if (PARTICULAS_DE_NOME.has(p)) {
      if (i === 0 || i === ultima) return null;
      continue;
    }
    if (p.length < 2 || PALAVRAS_QUE_NAO_SAO_NOME.has(p) || RISADA_OU_ESTICADA.test(p)) return null;
    palavrasDeNome++;
  }
  if (palavrasDeNome === 0 || palavrasDeNome > MAX_PALAVRAS) return null;
  const nomes = palavras.map(maiuscula);
  return { completo: nomes.join(' '), primeiro: nomes[0] ?? '' };
}

const comparavel = (s: string) => semAcento(s).toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * O nome atual do contato pode ser trocado pelo nome do lead? Só quando está
 * vazio, é só o telefone, ou veio do perfil do WhatsApp. A origem gravada
 * (name_source) decide; vale igual no Evolution, na Meta e no WAHA. Contato
 * antigo, ainda sem origem: só quando o nome é igual ao do perfil que o
 * webhook mandou agora (o Evolution manda); sem isso, vale como equipe.
 */
export function podeTrocarNomeDoContato(p: {
  atual: string | null | undefined;
  telefone: string | null | undefined;
  origem?: string | null;
  nomeDoPerfil?: string | null;
}): boolean {
  const atual = (p.atual ?? '').trim();
  if (!atual) return true;
  const digitos = atual.replace(/\D/g, '');
  const fone = String(p.telefone ?? '').replace(/\D/g, '');
  if (!/\p{L}/u.test(atual) && (digitos.length >= 8 || digitos === fone)) return true;
  if (p.origem === 'whatsapp' || p.origem === 'telefone') return true;
  if (p.origem) return false;
  return !!p.nomeDoPerfil && comparavel(p.nomeDoPerfil) === comparavel(atual);
}

/**
 * Contato antigo (sem origem) quando chega o nome do perfil: igual ao nome
 * salvo é do WhatsApp; diferente, da equipe. Mesma regra de
 * receber_mensagem_whatsapp (Meta e WAHA), aqui para o Evolution.
 */
export function origemDoContatoAntigo(atual: string, nomeDoPerfil: string): OrigemDoNome {
  return comparavel(atual) === comparavel(nomeDoPerfil) ? 'whatsapp' : 'equipe';
}

/** O valor do bloco é uma variável só (ex.: "{nome}")? Devolve o nome dela. */
export function variavelUnica(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const m = valor.trim().match(/^\{\s*([a-zA-Z][a-zA-Z0-9_]*)\s*\}$/);
  return m ? (m[1] ?? null) : null;
}

/** "sim" quando não há mensagem anterior (fora a rajada atual) do contato na Loja. */
export function valorPrimeiroContato(mensagensAnteriores: number): 'sim' | 'nao' {
  return mensagensAnteriores > 0 ? 'nao' : 'sim';
}
