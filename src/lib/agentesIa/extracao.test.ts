/**
 * A leitura dos arquivos que a Loja manda para o Agente de IA (o mesmo código
 * roda na edge function agentes-ia-arquivos). O Word é montado aqui mesmo, um
 * ZIP de verdade, comprimido e sem comprimir; o PDF chega pela função lerPdf,
 * que no servidor é a biblioteca unpdf.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  MENSAGENS,
  arquivoDoZip,
  conferirAntesDeEnviar,
  decodificarTexto,
  extrairTexto,
  normalizarTexto,
  textoDoDocumentXml,
  tipoDoArquivo,
  ERRO_MUITAS_PAGINAS,
} from './extracao';

const enc = new TextEncoder();

async function comprimir(dados: Uint8Array): Promise<Uint8Array> {
  const entrada = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(dados); c.close(); } });
  const leitor = entrada.pipeThrough(new CompressionStream('deflate-raw')).getReader();
  const pedacos: number[] = [];
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    pedacos.push(...value);
  }
  return new Uint8Array(pedacos);
}

/** Um ZIP mínimo (sem CRC: o leitor não confere). */
async function montarZip(arquivos: Record<string, string>, comprimido = true): Promise<Uint8Array> {
  const locais: Uint8Array[] = [];
  const centrais: Uint8Array[] = [];
  let deslocamento = 0;
  for (const [nome, conteudo] of Object.entries(arquivos)) {
    const nomeB = enc.encode(nome);
    const cru = enc.encode(conteudo);
    const dados = comprimido ? await comprimir(cru) : cru;
    const metodo = comprimido ? 8 : 0;

    const local = new Uint8Array(30 + nomeB.length + dados.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(8, metodo, true);
    lv.setUint32(18, dados.length, true);
    lv.setUint32(22, cru.length, true);
    lv.setUint16(26, nomeB.length, true);
    local.set(nomeB, 30);
    local.set(dados, 30 + nomeB.length);

    const central = new Uint8Array(46 + nomeB.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, metodo, true);
    cv.setUint32(20, dados.length, true);
    cv.setUint32(24, cru.length, true);
    cv.setUint16(28, nomeB.length, true);
    cv.setUint32(42, deslocamento, true);
    central.set(nomeB, 46);

    locais.push(local);
    centrais.push(central);
    deslocamento += local.length;
  }
  const tamanhoCentral = centrais.reduce((s, c) => s + c.length, 0);
  const fim = new Uint8Array(22);
  const fv = new DataView(fim.buffer);
  fv.setUint32(0, 0x06054b50, true);
  fv.setUint16(8, centrais.length, true);
  fv.setUint16(10, centrais.length, true);
  fv.setUint32(12, tamanhoCentral, true);
  fv.setUint32(16, deslocamento, true);
  const partes = [...locais, ...centrais, fim];
  const total = partes.reduce((s, p) => s + p.length, 0);
  const saida = new Uint8Array(total);
  let o = 0;
  for (const p of partes) {
    saida.set(p, o);
    o += p.length;
  }
  return saida;
}

const DOCUMENT_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>
<w:p><w:r><w:t>Horário de funcionamento</w:t></w:r></w:p>
<w:p><w:r><w:t xml:space="preserve">Segunda a sexta, </w:t></w:r><w:r><w:t>das 9h às 18h.</w:t></w:r></w:p>
<w:p/>
<w:p><w:r><w:t>Preço</w:t></w:r><w:r><w:tab/><w:t>R$ 10 &amp; frete &lt;grátis&gt; &#8364;</w:t></w:r><w:r><w:br/><w:t>Linha nova</w:t></w:r></w:p>
</w:body></w:document>`;

const semPdf = { lerPdf: vi.fn(async () => 'não devia ler PDF') };

describe('conferir antes de enviar (na tela)', () => {
  it('aceita PDF, Word e texto até 10 MB', () => {
    expect(conferirAntesDeEnviar('tabela.PDF', 1000)).toBeNull();
    expect(conferirAntesDeEnviar('manual.docx', 10 * 1024 * 1024)).toBeNull();
    expect(conferirAntesDeEnviar('perguntas.txt', 5)).toBeNull();
  });

  it('recusa com a frase certa: vazio, grande, Word antigo, outro tipo', () => {
    expect(conferirAntesDeEnviar('a.pdf', 0)?.motivo).toBe('vazio');
    expect(conferirAntesDeEnviar('a.pdf', 10 * 1024 * 1024 + 1)?.mensagem).toBe(MENSAGENS.grande);
    expect(conferirAntesDeEnviar('antigo.doc', 100)?.motivo).toBe('doc_antigo');
    expect(conferirAntesDeEnviar('foto.jpg', 100)?.motivo).toBe('tipo');
    expect(conferirAntesDeEnviar('planilha.xlsx', 100)?.motivo).toBe('tipo');
  });
});

describe('o tipo de verdade, pelos primeiros bytes', () => {
  it('PDF pela assinatura, mesmo com outro nome', () => {
    expect(tipoDoArquivo('sem-extensao', enc.encode('%PDF-1.7\n...'))).toBe('pdf');
  });

  it('Word antigo (.doc) é reconhecido para a pessoa saber o que fazer', () => {
    expect(tipoDoArquivo('x.doc', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0]))).toBe('doc_antigo');
  });

  it('ZIP só vale como Word com o nome .docx', async () => {
    const zip = await montarZip({ 'word/document.xml': DOCUMENT_XML });
    expect(tipoDoArquivo('manual.docx', zip)).toBe('docx');
    expect(tipoDoArquivo('pacote.zip', zip)).toBeNull();
  });

  it('texto: só .txt e sem byte zero (a não ser UTF-16 com marca)', () => {
    expect(tipoDoArquivo('a.txt', enc.encode('olá'))).toBe('txt');
    expect(tipoDoArquivo('a.txt', new Uint8Array([0x41, 0x00, 0x42]))).toBeNull();
    expect(tipoDoArquivo('a.txt', new Uint8Array([0xff, 0xfe, 0x41, 0x00]))).toBe('txt');
    expect(tipoDoArquivo('a.csv', enc.encode('a,b'))).toBeNull();
  });

  it('executável renomeado para .pdf não passa', () => {
    expect(tipoDoArquivo('nota.pdf', new Uint8Array([0x4d, 0x5a, 0x90, 0x00]))).toBeNull();
  });
});

describe('texto (.txt)', () => {
  it('UTF-8 com e sem marca, UTF-16 e o Windows antigo do Bloco de Notas', () => {
    expect(decodificarTexto(enc.encode('ação'))).toBe('ação');
    expect(decodificarTexto(new Uint8Array([0xef, 0xbb, 0xbf, ...enc.encode('ação')]))).toBe('ação');
    expect(decodificarTexto(new Uint8Array([0xff, 0xfe, 0xe7, 0x00, 0xe3, 0x00]))).toBe('çã');
    // "promoção" em Windows 1252: ç = 0xE7, ã = 0xE3
    expect(decodificarTexto(new Uint8Array([0x70, 0x72, 0x6f, 0x6d, 0x6f, 0xe7, 0xe3, 0x6f]))).toBe('promoção');
  });

  it('limpa espaços, controles e linhas em branco repetidas', () => {
    expect(normalizarTexto('  Oi\t\tmundo \r\n\r\n\r\n\r\nTchau\u0000­  ')).toBe('Oi mundo\n\nTchau');
  });
});

describe('Word (.docx)', () => {
  it('um parágrafo por linha, com tabulação, quebra e acentos', () => {
    const texto = normalizarTexto(textoDoDocumentXml(DOCUMENT_XML));
    expect(texto).toBe('Horário de funcionamento\nSegunda a sexta, das 9h às 18h.\n\nPreço R$ 10 & frete <grátis> €\nLinha nova');
  });

  it('abre o ZIP comprimido e o sem compressão', async () => {
    for (const comprimido of [true, false]) {
      const zip = await montarZip({ '[Content_Types].xml': '<Types/>', 'word/document.xml': DOCUMENT_XML }, comprimido);
      const xml = await arquivoDoZip(zip, 'word/document.xml');
      expect(new TextDecoder().decode(xml!)).toBe(DOCUMENT_XML);
      expect(await arquivoDoZip(zip, 'word/nao-existe.xml')).toBeNull();
    }
  });

  it('extrairTexto lê o .docx inteiro', async () => {
    const zip = await montarZip({ 'word/document.xml': DOCUMENT_XML });
    const r = await extrairTexto({ nome: 'manual.docx', bytes: zip }, semPdf);
    expect(r).toMatchObject({ ok: true, tipo: 'docx' });
    if (r.ok) {
      expect(r.texto).toContain('das 9h às 18h.');
      expect(r.letras).toBe(r.texto.length);
    }
    expect(semPdf.lerPdf).not.toHaveBeenCalled();
  });

  it('.docx sem o texto do Word, ou ZIP quebrado: "não foi possível abrir"', async () => {
    const semDocumento = await montarZip({ 'outra/coisa.xml': '<x/>' });
    expect(await extrairTexto({ nome: 'a.docx', bytes: semDocumento }, semPdf)).toMatchObject({ ok: false, motivo: 'corrompido' });
    const quebrado = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]);
    expect(await extrairTexto({ nome: 'a.docx', bytes: quebrado }, semPdf)).toMatchObject({
      ok: false,
      motivo: 'corrompido',
      mensagem: MENSAGENS.corrompido,
    });
  });

  it('Word só com imagem (sem texto): "não achamos texto"', async () => {
    const zip = await montarZip({ 'word/document.xml': '<w:document><w:body><w:p/></w:body></w:document>' });
    expect(await extrairTexto({ nome: 'a.docx', bytes: zip }, semPdf)).toMatchObject({ ok: false, motivo: 'sem_texto' });
  });
});

describe('PDF (pela função do servidor)', () => {
  const pdf = enc.encode('%PDF-1.4 conteúdo');

  it('usa o texto que o leitor devolve, limpo', async () => {
    const r = await extrairTexto({ nome: 'tabela.pdf', bytes: pdf }, { lerPdf: async () => '  Tabela   de preços \n\n\n\nItem 1 ' });
    expect(r).toEqual({ ok: true, tipo: 'pdf', texto: 'Tabela de preços\n\nItem 1', letras: 24 });
  });

  it('PDF escaneado (sem texto): pede para colar o texto', async () => {
    const r = await extrairTexto({ nome: 'scan.pdf', bytes: pdf }, { lerPdf: async () => '   \n ' });
    expect(r).toEqual({ ok: false, motivo: 'sem_texto', mensagem: MENSAGENS.sem_texto });
  });

  it('PDF protegido ou quebrado: "não foi possível abrir"', async () => {
    const r = await extrairTexto({ nome: 'x.pdf', bytes: pdf }, { lerPdf: async () => { throw new Error('PasswordException'); } });
    expect(r).toMatchObject({ ok: false, motivo: 'corrompido' });
  });

  it('PDF com páginas demais: frase própria', async () => {
    const r = await extrairTexto({ nome: 'x.pdf', bytes: pdf }, { lerPdf: async () => { throw new Error(ERRO_MUITAS_PAGINAS); } });
    expect(r).toEqual({ ok: false, motivo: 'muitas_paginas', mensagem: MENSAGENS.muitas_paginas });
  });
});

describe('recusas antes de ler', () => {
  it('vazio, grande e tipo desconhecido nem chamam o leitor', async () => {
    const lerPdf = vi.fn(async () => 'x');
    expect(await extrairTexto({ nome: 'a.pdf', bytes: new Uint8Array() }, { lerPdf })).toMatchObject({ motivo: 'vazio' });
    const grande = new Uint8Array(10 * 1024 * 1024 + 1);
    grande.set(enc.encode('%PDF-'));
    expect(await extrairTexto({ nome: 'a.pdf', bytes: grande }, { lerPdf })).toMatchObject({ motivo: 'grande' });
    expect(await extrairTexto({ nome: 'a.png', bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47]) }, { lerPdf })).toMatchObject({ motivo: 'tipo' });
    expect(await extrairTexto({ nome: 'a.doc', bytes: new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]) }, { lerPdf })).toMatchObject({ motivo: 'doc_antigo' });
    expect(lerPdf).not.toHaveBeenCalled();
  });

  it('nenhuma frase tem hífen nem travessão', () => {
    for (const m of Object.values(MENSAGENS)) expect(m).not.toMatch(/[-‐‑‒–—―]/);
  });
});
