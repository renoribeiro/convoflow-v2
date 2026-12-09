/**
 * Ler o texto de um arquivo que a Loja manda para o Agente de IA: PDF, Word
 * (.docx) e texto (.txt). UM lugar só:
 *   - o servidor: a edge function agentes-ia-arquivos lê o arquivo com isto,
 *     pelo supabase/functions/_shared/agentes-ia.ts, que reexporta daqui;
 *   - a tela: confere o nome e o tamanho antes de enviar
 *     (conferirAntesDeEnviar), para a pessoa não esperar à toa.
 *
 * O PDF é lido por uma biblioteca que só o servidor carrega: chega aqui como
 * a função `lerPdf`. O Word é um ZIP com o texto em word/document.xml: este
 * arquivo abre o ZIP sozinho, com o DecompressionStream que o Deno e o Node já
 * têm, sem biblioteca.
 *
 * Arquivo puro, sem import de nada: o Deno das edge functions lê este mesmo
 * arquivo. Não acrescente import aqui.
 */

export type TipoDeArquivo = 'pdf' | 'docx' | 'txt';

export const TIPOS_ACEITOS: readonly TipoDeArquivo[] = ['pdf', 'docx', 'txt'];

/** O que o seletor de arquivo da tela aceita. */
export const ACEITA_NO_SELETOR = '.pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain';

export const MIME_DO_TIPO: Readonly<Record<TipoDeArquivo, string>> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
};

export const ROTULO_DO_TIPO: Readonly<Record<TipoDeArquivo, string>> = {
  pdf: 'PDF',
  docx: 'Word',
  txt: 'Texto',
};

/** Igual a TAMANHO_MAXIMO_DO_ARQUIVO de limites.ts (este arquivo não importa nada). */
const TAMANHO_MAXIMO = 10 * 1024 * 1024;
/** Um .docx de verdade não descompacta para mais que isto; acima, é arquivo montado para travar o servidor. */
const DESCOMPACTADO_MAXIMO = 60 * 1024 * 1024;

export type MotivoDaRecusa = 'vazio' | 'grande' | 'muitas_paginas' | 'tipo' | 'doc_antigo' | 'sem_texto' | 'corrompido';

/** PDF acima disto nem é lido: passaria do limite do agente e gastaria o servidor à toa. */
export const PAGINAS_MAXIMAS_DO_PDF = 300;

/** O leitor de PDF lança isto quando o arquivo passa de PAGINAS_MAXIMAS_DO_PDF. */
export const ERRO_MUITAS_PAGINAS = 'muitas_paginas';

export type ResultadoDaExtracao =
  | { ok: true; tipo: TipoDeArquivo; texto: string; letras: number }
  | { ok: false; motivo: MotivoDaRecusa; mensagem: string };

export const MENSAGENS: Readonly<Record<MotivoDaRecusa, string>> = {
  vazio: 'O arquivo está vazio.',
  grande: 'O arquivo passa de 10 MB. Divida em partes menores ou cole o texto na caixa de texto livre.',
  muitas_paginas: 'O PDF tem mais de 300 páginas. Envie só a parte que o agente precisa saber.',
  tipo: 'Este tipo de arquivo não é aceito. Envie PDF, Word (.docx) ou texto (.txt).',
  doc_antigo: 'Este é um Word antigo (.doc). Abra no Word, use "Salvar como" e escolha .docx, depois envie de novo.',
  sem_texto: 'Não achamos texto neste arquivo. Se for um PDF escaneado (foto do papel), o texto não dá para ler: cole o texto na caixa de texto livre.',
  corrompido: 'Não foi possível abrir este arquivo. Ele pode estar danificado ou protegido por senha. Salve de novo e tente outra vez.',
};

const recusa = (motivo: MotivoDaRecusa): ResultadoDaExtracao => ({ ok: false, motivo, mensagem: MENSAGENS[motivo] });

function extensao(nome: string): string {
  const m = /\.([a-z0-9]+)$/i.exec(nome.trim());
  return m?.[1]?.toLowerCase() ?? '';
}

/** Antes de enviar: o nome e o tamanho já dizem se vale a pena. null = pode enviar. */
export function conferirAntesDeEnviar(nome: string, tamanho: number): { motivo: MotivoDaRecusa; mensagem: string } | null {
  if (!tamanho || tamanho <= 0) return { motivo: 'vazio', mensagem: MENSAGENS.vazio };
  if (tamanho > TAMANHO_MAXIMO) return { motivo: 'grande', mensagem: MENSAGENS.grande };
  const ext = extensao(nome);
  if (ext === 'doc') return { motivo: 'doc_antigo', mensagem: MENSAGENS.doc_antigo };
  if (ext !== 'pdf' && ext !== 'docx' && ext !== 'txt') return { motivo: 'tipo', mensagem: MENSAGENS.tipo };
  return null;
}

const comeca = (b: Uint8Array, assinatura: number[]) => assinatura.every((x, i) => b[i] === x);

/**
 * O tipo de verdade, pelos primeiros bytes (a extensão sozinha mente). O texto
 * não tem assinatura: vale a extensão .txt e não ter byte zero no começo.
 */
export function tipoDoArquivo(nome: string, bytes: Uint8Array): TipoDeArquivo | 'doc_antigo' | null {
  if (comeca(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return 'pdf'; // %PDF-
  if (comeca(bytes, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return 'doc_antigo';
  if (comeca(bytes, [0x50, 0x4b, 0x03, 0x04])) return extensao(nome) === 'docx' ? 'docx' : null;
  if (extensao(nome) === 'txt') {
    const inicio = bytes.subarray(0, 4096);
    // UTF-16 tem byte zero entre as letras: aceita quando tem a marca no começo.
    const utf16 = comeca(bytes, [0xff, 0xfe]) || comeca(bytes, [0xfe, 0xff]);
    if (!utf16 && inicio.includes(0)) return null;
    return 'txt';
  }
  return null;
}

// ------------------------------------------------------------------- texto

/** Bytes de um .txt em texto: UTF-8 (com ou sem marca), UTF-16 com marca, ou o Windows antigo (acentos de Bloco de Notas). */
export function decodificarTexto(bytes: Uint8Array): string {
  if (comeca(bytes, [0xef, 0xbb, 0xbf])) return new TextDecoder('utf-8').decode(bytes.subarray(3));
  if (comeca(bytes, [0xff, 0xfe])) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  if (comeca(bytes, [0xfe, 0xff])) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Texto limpo: sem caractere de controle, espaços repetidos viram um, no máximo uma linha em branco seguida. */
export function normalizarTexto(texto: string): string {
  return texto
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u00ad\ufeff]/g, '')
    .replace(/[ \t\u00a0]+/g, ' ')
    .split('\n')
    .map((linha) => linha.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// -------------------------------------------------------------------- word

const ENTIDADES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

function decodificarEntidades(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (inteira, nome: string) => {
    if (nome[0] === '#') {
      const n = nome[1] === 'x' || nome[1] === 'X' ? parseInt(nome.slice(2), 16) : parseInt(nome.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    }
    return ENTIDADES[nome.toLowerCase()] ?? inteira;
  });
}

/** O texto do word/document.xml: um parágrafo por linha, tabulação e quebra de linha mantidas. */
export function textoDoDocumentXml(xml: string): string {
  const partes: string[] = [];
  const token = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:t\s*\/>|<w:tab\s*\/>|<w:(?:br|cr)(?:\s[^>]*)?\/>|<\/w:p>|<w:p(?:\s[^>]*)?\/>/g;
  let m: RegExpExecArray | null;
  while ((m = token.exec(xml))) {
    const t = m[0];
    if (m[1] !== undefined) partes.push(decodificarEntidades(m[1]));
    else if (t.startsWith('<w:tab')) partes.push('\t');
    else if (t.startsWith('<w:br') || t.startsWith('<w:cr')) partes.push('\n');
    else if (t === '</w:p>' || t.startsWith('<w:p')) partes.push('\n');
  }
  return partes.join('');
}

interface EntradaDoZip {
  metodo: number;
  inicioLocal: number;
  comprimido: number;
  tamanho: number;
}

/** O índice do ZIP (diretório central). Lança se não for um ZIP inteiro. */
function indiceDoZip(b: Uint8Array): Map<string, EntradaDoZip> {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  // Fim do diretório central: assinatura 0x06054b50, nos últimos 64 KB + 22 bytes.
  let fim = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 0xffff); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      fim = i;
      break;
    }
  }
  if (fim < 0) throw new Error('zip sem fim do diretório');
  const total = v.getUint16(fim + 10, true);
  let p = v.getUint32(fim + 16, true);
  const decoder = new TextDecoder('utf-8');
  const mapa = new Map<string, EntradaDoZip>();
  for (let n = 0; n < total; n++) {
    if (p + 46 > b.length || v.getUint32(p, true) !== 0x02014b50) throw new Error('zip com diretório quebrado');
    const metodo = v.getUint16(p + 10, true);
    const comprimido = v.getUint32(p + 20, true);
    const tamanho = v.getUint32(p + 24, true);
    const nomeLen = v.getUint16(p + 28, true);
    const extraLen = v.getUint16(p + 30, true);
    const comentLen = v.getUint16(p + 32, true);
    const inicioLocal = v.getUint32(p + 42, true);
    const nome = decoder.decode(b.subarray(p + 46, p + 46 + nomeLen));
    mapa.set(nome, { metodo, inicioLocal, comprimido, tamanho });
    p += 46 + nomeLen + extraLen + comentLen;
  }
  return mapa;
}

async function descompactar(dados: Uint8Array, limite: number): Promise<Uint8Array> {
  // Um fluxo de um pedaço só (o Blob.stream() não existe em todo lugar onde isto roda).
  const entrada = new ReadableStream<BufferSource>({
    start(c) {
      c.enqueue(new Uint8Array(dados));
      c.close();
    },
  });
  const fluxo = entrada.pipeThrough(new DecompressionStream('deflate-raw'));
  const leitor = fluxo.getReader();
  const pedacos: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    total += value.length;
    if (total > limite) {
      await leitor.cancel();
      throw new Error('descompactado grande demais');
    }
    pedacos.push(value);
  }
  const saida = new Uint8Array(total);
  let o = 0;
  for (const p of pedacos) {
    saida.set(p, o);
    o += p.length;
  }
  return saida;
}

/** Um arquivo de dentro do ZIP, ou null se não existir. Lança se o ZIP estiver quebrado. */
export async function arquivoDoZip(b: Uint8Array, nome: string): Promise<Uint8Array | null> {
  const entrada = indiceDoZip(b).get(nome);
  if (!entrada) return null;
  if (entrada.tamanho > DESCOMPACTADO_MAXIMO) throw new Error('descompactado grande demais');
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const p = entrada.inicioLocal;
  if (p + 30 > b.length || v.getUint32(p, true) !== 0x04034b50) throw new Error('zip com cabeçalho quebrado');
  const inicio = p + 30 + v.getUint16(p + 26, true) + v.getUint16(p + 28, true);
  const dados = b.subarray(inicio, inicio + entrada.comprimido);
  if (entrada.metodo === 0) return dados.slice();
  if (entrada.metodo === 8) return descompactar(dados, DESCOMPACTADO_MAXIMO);
  throw new Error(`zip com método ${entrada.metodo}`);
}

/** O texto de um .docx. */
export async function textoDoDocx(bytes: Uint8Array): Promise<string> {
  const xml = await arquivoDoZip(bytes, 'word/document.xml');
  if (!xml) throw new Error('docx sem word/document.xml');
  return textoDoDocumentXml(new TextDecoder('utf-8').decode(xml));
}

// ---------------------------------------------------------------- a porta

export interface DependenciasDaExtracao {
  /** Lê o texto de um PDF (no servidor, a biblioteca unpdf). */
  lerPdf: (bytes: Uint8Array) => Promise<string>;
}

/** Lê o texto de um arquivo enviado. Nunca lança: devolve o motivo da recusa com a frase pronta. */
export async function extrairTexto(
  arquivo: { nome: string; bytes: Uint8Array },
  deps: DependenciasDaExtracao,
): Promise<ResultadoDaExtracao> {
  const { nome, bytes } = arquivo;
  if (!bytes || bytes.length === 0) return recusa('vazio');
  if (bytes.length > TAMANHO_MAXIMO) return recusa('grande');

  const tipo = tipoDoArquivo(nome, bytes);
  if (tipo === 'doc_antigo') return recusa('doc_antigo');
  if (!tipo) return recusa('tipo');

  let bruto: string;
  try {
    if (tipo === 'pdf') bruto = await deps.lerPdf(bytes);
    else if (tipo === 'docx') bruto = await textoDoDocx(bytes);
    else bruto = decodificarTexto(bytes);
  } catch (e) {
    return recusa(e instanceof Error && e.message === ERRO_MUITAS_PAGINAS ? 'muitas_paginas' : 'corrompido');
  }

  const texto = normalizarTexto(bruto ?? '');
  if (!texto) return recusa('sem_texto');
  return { ok: true, tipo, texto, letras: texto.length };
}
