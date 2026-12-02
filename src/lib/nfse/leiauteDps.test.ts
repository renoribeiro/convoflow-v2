// eslint-disable-next-line @typescript-eslint/ban-ts-comment -- motivo nas duas linhas abaixo
// @ts-nocheck: testa o JavaScript da função da Vercel (api/, sem declarações de tipo) e usa o
// node-forge, que não publica tipos. O comportamento é o que estes testes conferem.
/**
 * Os dois leiautes da DPS (NT 009, virada da produção em 07/12/2026):
 *   - cada leiaute passa no XSD OFICIAL dele (cópias em __fixtures__/xsd) e
 *     não passa no outro, com e sem assinatura;
 *   - a escolha: homologação sempre nt009; produção v101 até a virada e nt009
 *     dali em diante (horário de Brasília);
 *   - na recusa por esquema (E1235), UMA tentativa no outro leiaute, com o
 *     mesmo Id de DPS, e nunca mais que isso;
 *   - do webhook do Stripe repetido até a Sefin: uma cobrança, uma nota.
 * A Sefin falsa daqui valida cada DPS contra o XSD de verdade. Certificado,
 * CNPJ, CPF e ids inventados.
 */
import crypto from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import forge from 'node-forge';
import { validateXML } from 'xmllint-wasm';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  IBSCBS,
  LEIAUTES,
  LEIAUTE_DO_SIMPLES_LIGADO,
  REGIME,
  SERVICO,
  VIRADA_DO_IBSCBS,
  VIRADA_DO_LEIAUTE_EM_PRODUCAO,
  VIRADA_DO_SIMPLES_EM_PRODUCAO,
} from '../../../api/_lib/nfse/constantes.js';
import { ErroPedido, competenciaComIbscbs, idDaDps, leiauteDoMomento, montarDps, outroLeiaute, validarPedidoEmissao } from '../../../api/_lib/nfse/dps.js';
import { assinar } from '../../../api/_lib/nfse/assinatura.js';
import { carregarCertificado } from '../../../api/_lib/nfse/certificado.js';
import { executarAcao, falhaDosCamposDoSimples, motivoDaTroca } from '../../../api/_lib/nfse/acoes.js';
import { ErroDeRede } from '../../../api/_lib/nfse/sefin.js';
import { recordChargeFromEvent, type ChargeDeps, type ChargeRow } from '../../../supabase/functions/_shared/billing-charges.ts';
import { processarCobranca, type Cobranca } from '../../../supabase/functions/_shared/nfse/worker-core.ts';
import { CERTIFICADO_OK, OUTRA_CONTA, montar } from '@/test/nfseHarness';

// -----------------------------------------------------------------------------
// XSD oficial (libxml2 via xmllint-wasm; ver __fixtures__/xsd/LEIA-ME.md)
// -----------------------------------------------------------------------------

const PASTA_XSD = path.resolve(__dirname, '__fixtures__/xsd');
type Pacote = 'producao-20260209' | 'restrita-20261124';

/** sha256 de cada arquivo, igual ao de dentro do zip oficial. */
const SHA256: Record<Pacote, Record<string, string>> = {
  'producao-20260209': {
    'CNC_v1.00.xsd': '7032188bb6f137d52b16512583b739a361e6b1434c42cb539a29b8efa32f8321',
    'DPS_v1.01.xsd': 'fe45e5250a48e519aba89fc6a472863b8e602ed957778fb64692804933a00d0c',
    'NFSe_v1.01.xsd': 'af0bd2d8c50acba3d9c3f3f515426eca083b3f66e3211ce8dd48a7cf101818b8',
    'evento_v1.01.xsd': '986d0a1c4d27454f712169849aa7c2380aaa4560bd9c920e0ff03ba6599ae28b',
    'pedRegEvento_v1.01.xsd': 'e90b6816d29cca0bd5ed8f86ad98d3b7b0d8bbfc11a7583e6ff8f98170fd4009',
    'tiposCnc_v1.00.xsd': 'af606b7317824fa8fa7ad8e44bac2ad8530cd5d162ebcdec647205473c41d525',
    'tiposComplexos_v1.01.xsd': 'e8e09d525574cc224ca6d1f8d8eb0366043ab2a3aa8d0d234058e6244d60e371',
    'tiposEventos_v1.01.xsd': '1b32bea21089dc232d78b62d805e9c07382f440d4e0ea2cb3fb6b82ebde68c11',
    'tiposSimples_v1.01.xsd': '830ea116c34d7310699e34b214b7214a65f7e5d3b1f09aeaa702f7e3f4283b17',
    'xmldsig-core-schema.xsd': '49848f732663aecb618d72ad6130c5c3240f0a10f3a1a8544b7d48a6c726046f',
  },
  'restrita-20261124': {
    'CNC_v1.00.xsd': '7032188bb6f137d52b16512583b739a361e6b1434c42cb539a29b8efa32f8321',
    'DPS_v1.01.xsd': 'fe45e5250a48e519aba89fc6a472863b8e602ed957778fb64692804933a00d0c',
    'NFSe_v1.01.xsd': 'af0bd2d8c50acba3d9c3f3f515426eca083b3f66e3211ce8dd48a7cf101818b8',
    'evento_v1.01.xsd': '986d0a1c4d27454f712169849aa7c2380aaa4560bd9c920e0ff03ba6599ae28b',
    'pedRegEvento_v1.01.xsd': 'e90b6816d29cca0bd5ed8f86ad98d3b7b0d8bbfc11a7583e6ff8f98170fd4009',
    'tiposCnc_v1.00.xsd': 'af606b7317824fa8fa7ad8e44bac2ad8530cd5d162ebcdec647205473c41d525',
    'tiposComplexos_v1.01.xsd': '3e72f4d443dfefb6c9eb97c97719261e2c0bba7a1542193729a1799ac3abdb96',
    'tiposEventos_v1.01.xsd': '1b32bea21089dc232d78b62d805e9c07382f440d4e0ea2cb3fb6b82ebde68c11',
    'tiposSimples_v1.01.xsd': 'e20074f552b2000227adcc89492ed9485b776ea96695b693444001d70c441e0c',
    'xmldsig-core-schema.xsd': '8c9792a056aedcadfc95bf16f2d7448a35da40df71533e20aea37d0329980c48',
  },
};

const semAncoras = (xsd: string) => xsd.replace(/pattern value="\^([^"]*)\$"/g, (_m, corpo) => `pattern value="${corpo}"`);
const esquemas = new Map<Pacote, Array<{ fileName: string; contents: string }>>();

async function errosDeEsquema(xml: string, pacote: Pacote): Promise<string[]> {
  if (!esquemas.has(pacote)) {
    const dir = path.join(PASTA_XSD, pacote);
    esquemas.set(pacote, readdirSync(dir).filter((f) => f.endsWith('.xsd')).map((f) => ({ fileName: f, contents: semAncoras(readFileSync(path.join(dir, f), 'utf8')) })));
  }
  const arquivos = esquemas.get(pacote)!;
  const raiz = arquivos.find((a) => a.fileName === 'DPS_v1.01.xsd')!;
  const r = await validateXML({ xml: { fileName: 'dps.xml', contents: xml }, schema: raiz, preload: arquivos.filter((a) => a !== raiz) });
  return r.valid ? [] : r.errors.map((e) => e.message);
}

// -----------------------------------------------------------------------------
// Dados inventados
// -----------------------------------------------------------------------------

const CNPJ = '11222333000181';
const ANTES = new Date('2026-12-06T23:59:00-03:00'); // último minuto do leiaute v101 em produção
const DEPOIS = new Date('2026-12-07T00:00:00-03:00'); // primeiro minuto do nt009 em produção
const TOMADOR = {
  tipo: 'cpf',
  documento: '111.444.777-35',
  nome: 'Cliente <&> Inventado',
  email: 'cliente@example.com',
  endereco: { cMun: '2304400', cep: '60060-170', logradouro: 'Rua de Teste', numero: '', complemento: '', bairro: 'Centro' },
};
const PEDIDO = { numero: 42, competencia: '2026-12-01', valorCentavos: 49990, descricao: 'Licença de uso & teste', pTotTribSN: '6.00', tomador: TOMADOR };
const TOMADOR_CNPJ = { ...TOMADOR, tipo: 'cnpj', documento: '11.222.333/0001-81', email: '', endereco: { ...TOMADOR.endereco, numero: '100', complemento: 'Sala 1' } };

let PFX_B64 = '';
let cert: ReturnType<typeof carregarCertificado>;

beforeAll(() => {
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const chave = forge.pki.privateKeyFromPem(privateKey.export({ type: 'pkcs1', format: 'pem' }).toString());
  const c = forge.pki.createCertificate();
  c.publicKey = forge.pki.setRsaPublicKey(chave.n, chave.e);
  c.serialNumber = '01';
  c.validity.notBefore = new Date('2026-01-01T00:00:00Z');
  c.validity.notAfter = new Date('2027-06-01T00:00:00Z');
  const nome = [{ name: 'commonName', value: `EMPRESA FICTICIA LTDA:${CNPJ}` }, { name: 'organizationName', value: 'TESTE' }];
  c.setSubject(nome);
  c.setIssuer(nome);
  c.sign(chave, forge.md.sha256.create());
  const p12 = forge.pkcs12.toPkcs12Asn1(chave, [c], 'senha-ficticia', { algorithm: '3des' });
  PFX_B64 = forge.util.encode64(forge.asn1.toDer(p12).getBytes());
  cert = carregarCertificado(PFX_B64, 'senha-ficticia');
});

function tags(xml: string): string[] {
  const corpo = xml.slice(xml.indexOf('<infDPS'), xml.indexOf('</infDPS>'));
  return [...corpo.matchAll(/<([A-Za-z]\w*)[\s>]/g)].map((m) => m[1]);
}

function dps(leiaute: string, extra: object = {}, ambiente = 'producao') {
  return montarDps(validarPedidoEmissao({ ...PEDIDO, ...extra }), { ambiente, cnpjPrestador: CNPJ, agora: ANTES, leiaute });
}

function assinada(xml: string, idDps: string) {
  return `<?xml version="1.0" encoding="UTF-8"?>${assinar(xml, { tag: 'infDPS', id: idDps, keyPem: cert.keyPem, certPem: cert.certPem })}`;
}

// -----------------------------------------------------------------------------

describe('as cópias dos XSD oficiais', () => {
  it('cada arquivo é idêntico ao do pacote oficial (sha256)', () => {
    for (const [pacote, arquivos] of Object.entries(SHA256)) {
      const dir = path.join(PASTA_XSD, pacote);
      expect(readdirSync(dir).filter((f) => f.endsWith('.xsd')).sort()).toEqual(Object.keys(arquivos).sort());
      for (const [nome, esperado] of Object.entries(arquivos)) {
        expect(crypto.createHash('sha256').update(readFileSync(path.join(dir, nome))).digest('hex'), `${pacote}/${nome}`).toBe(esperado);
      }
    }
  });
});

describe('cada leiaute passa no XSD oficial dele', () => {
  it('v101: ordem de hoje, sem finNFSe nem indDest', () => {
    const { xml, leiaute } = dps(LEIAUTES.v101);
    expect(leiaute).toBe('v101');
    expect(tags(xml)).toEqual([
      'infDPS', 'tpAmb', 'dhEmi', 'verAplic', 'serie', 'nDPS', 'dCompet', 'tpEmit', 'cLocEmi',
      'prest', 'CNPJ', 'regTrib', 'opSimpNac', 'regApTribSN', 'regEspTrib',
      'toma', 'CPF', 'xNome', 'end', 'endNac', 'cMun', 'CEP', 'xLgr', 'nro', 'xBairro', 'email',
      'serv', 'locPrest', 'cLocPrestacao', 'cServ', 'cTribNac', 'cTribMun', 'xDescServ', 'cNBS',
      'valores', 'vServPrest', 'vServ', 'trib', 'tribMun', 'tribISSQN', 'tpRetISSQN', 'totTrib', 'pTotTribSN',
    ]);
  });

  it('nt009: finNFSe 0 antes de cLocEmi, indDest 0 depois de toma, xDescServ depois de cNBS; sem IBSCBS', () => {
    const { xml, leiaute } = dps(LEIAUTES.nt009);
    expect(leiaute).toBe('nt009');
    expect(tags(xml)).toEqual([
      'infDPS', 'tpAmb', 'dhEmi', 'verAplic', 'serie', 'nDPS', 'dCompet', 'tpEmit', 'finNFSe', 'cLocEmi',
      'prest', 'CNPJ', 'regTrib', 'opSimpNac', 'regApTribSN', 'regEspTrib',
      'toma', 'CPF', 'xNome', 'end', 'endNac', 'cMun', 'CEP', 'xLgr', 'nro', 'xBairro', 'email',
      'indDest',
      'serv', 'locPrest', 'cLocPrestacao', 'cServ', 'cTribNac', 'cTribMun', 'cNBS', 'xDescServ',
      'valores', 'vServPrest', 'vServ', 'trib', 'tribMun', 'tribISSQN', 'tpRetISSQN', 'totTrib', 'pTotTribSN',
    ]);
    expect(xml).toContain('<tpEmit>1</tpEmit><finNFSe>0</finNFSe><cLocEmi>2304400</cLocEmi>');
    expect(xml).toContain('</toma><indDest>0</indDest><serv>');
    expect(xml).toContain('<cNBS>111032200</cNBS><xDescServ>Licença de uso &amp; teste</xDescServ></cServ>');
    expect(xml).not.toContain('IBSCBS');
    expect(xml).not.toContain('cClassTrib');
  });

  const casos = [
    ['CPF, sem número nem complemento', {}],
    ['CNPJ, com número e complemento, sem e-mail', { tomador: TOMADOR_CNPJ }],
  ] as const;

  for (const [nome, extra] of casos) {
    it(`assinada, ${nome}: v101 só no XSD de produção, nt009 só no da produção restrita`, async () => {
      const v101 = dps(LEIAUTES.v101, extra);
      const nt009 = dps(LEIAUTES.nt009, extra);
      const v101Assinada = assinada(v101.xml, v101.idDps);
      const nt009Assinada = assinada(nt009.xml, nt009.idDps);
      expect(await errosDeEsquema(v101Assinada, 'producao-20260209')).toEqual([]);
      expect(await errosDeEsquema(nt009Assinada, 'restrita-20261124')).toEqual([]);
      // Nenhum XML passa nos dois: é por isso que há dois leiautes.
      expect((await errosDeEsquema(v101Assinada, 'restrita-20261124')).join(' ')).toContain('finNFSe');
      expect((await errosDeEsquema(nt009Assinada, 'producao-20260209')).join(' ')).toContain('finNFSe');
    });
  }

  it('sem assinatura, os dois passam também (a homologação não depende da assinatura para a estrutura)', async () => {
    expect(await errosDeEsquema(dps(LEIAUTES.v101).xml, 'producao-20260209')).toEqual([]);
    expect(await errosDeEsquema(dps(LEIAUTES.nt009, {}, 'restrita').xml, 'restrita-20261124')).toEqual([]);
  });

  it('leiaute desconhecido é recusado antes de montar', () => {
    expect(() => dps('v999')).toThrow(ErroPedido);
  });
});

describe('a escolha do leiaute pela data', () => {
  it('a virada da produção é 07/12/2026 00:00 em Brasília, numa constante só', () => {
    expect(VIRADA_DO_LEIAUTE_EM_PRODUCAO).toBe('2026-12-07T00:00:00-03:00');
    expect(new Date(VIRADA_DO_LEIAUTE_EM_PRODUCAO).toISOString()).toBe('2026-12-07T03:00:00.000Z');
  });

  it('produção: v101 até 06/12 23:59:59 de Brasília, nt009 a partir de 07/12 00:00', () => {
    expect(leiauteDoMomento('producao', new Date('2026-12-02T12:00:00-03:00'))).toBe('v101');
    expect(leiauteDoMomento('producao', new Date('2026-12-07T02:59:59.999Z'))).toBe('v101');
    expect(leiauteDoMomento('producao', new Date('2026-12-07T03:00:00.000Z'))).toBe('nt009');
    expect(leiauteDoMomento('producao', new Date('2027-03-01T12:00:00Z'))).toBe('nt009');
  });

  it('homologação: nt009 sempre, antes e depois da virada', () => {
    expect(leiauteDoMomento('restrita', new Date('2026-10-16T12:00:00Z'))).toBe('nt009');
    expect(leiauteDoMomento('restrita', ANTES)).toBe('nt009');
    expect(leiauteDoMomento('restrita', DEPOIS)).toBe('nt009');
  });

  it('sem leiaute no pedido, a DPS sai no leiaute do momento e passa no XSD que vale naquele momento', async () => {
    const montar = (ambiente: string, agora: Date) =>
      montarDps(validarPedidoEmissao(PEDIDO), { ambiente, cnpjPrestador: CNPJ, agora });
    expect(montar('producao', ANTES).leiaute).toBe('v101');
    expect(montar('producao', DEPOIS).leiaute).toBe('nt009');
    expect(montar('restrita', ANTES).leiaute).toBe('nt009');
    expect(await errosDeEsquema(montar('producao', ANTES).xml, 'producao-20260209')).toEqual([]);
    expect(await errosDeEsquema(montar('producao', DEPOIS).xml, 'restrita-20261124')).toEqual([]);
    expect(await errosDeEsquema(montar('restrita', ANTES).xml, 'restrita-20261124')).toEqual([]);
  });

  it('outroLeiaute troca um pelo outro', () => {
    expect(outroLeiaute('v101')).toBe('nt009');
    expect(outroLeiaute('nt009')).toBe('v101');
  });

  it('com a chave do Simples desligada (hoje), a data de 24/12 não muda nada', () => {
    expect(LEIAUTE_DO_SIMPLES_LIGADO).toBe(false);
    expect(leiauteDoMomento('producao', new Date('2026-12-24T00:00:00-03:00'))).toBe('nt009');
    expect(leiauteDoMomento('producao', new Date('2027-03-01T12:00:00-03:00'))).toBe('nt009');
    expect(leiauteDoMomento('restrita', new Date('2026-12-24T00:00:00-03:00'))).toBe('nt009');
  });
});

// -----------------------------------------------------------------------------
// Sefin falsa: valida a DPS contra o XSD que ela "tem" e guarda as notas por Id
// -----------------------------------------------------------------------------

const gz = (s: string) => zlib.gzipSync(Buffer.from(s)).toString('base64');
const gunzip = (b64: string) => zlib.gunzipSync(Buffer.from(b64, 'base64')).toString('utf8');
const E1235 = { codigo: 'E1235', descricao: 'Falha no esquema XML do DF-e.' };
const leiauteDoXml = (xml: string) => (xml.includes('<regApIBSCBSSN>') ? 'nt009sn' : xml.includes('<finNFSe>') ? 'nt009' : 'v101');

function sefinFalsa(opts: { esquema: Pacote | 'nenhum'; travarNoPost?: number }) {
  const notas = new Map<string, { chave: string; xml: string }>();
  const posts: Array<{ idDps: string; leiaute: 'v101' | 'nt009' | 'nt009sn' }> = [];
  const sefin = {
    notas,
    posts,
    esquema: opts.esquema,
    async http(metodo: string, url: string, corpo?: { dpsXmlGZipB64: string }) {
      if (metodo === 'POST' && url.endsWith('/nfse')) {
        const xml = gunzip(corpo!.dpsXmlGZipB64);
        const idDps = /Id="(DPS\d{42})"/.exec(xml)![1];
        posts.push({ idDps, leiaute: leiauteDoXml(xml) });
        if (opts.travarNoPost === posts.length) throw new ErroDeRede('timeout', '25000 ms');
        const erros = sefin.esquema === 'nenhum' ? ['recusa tudo'] : await errosDeEsquema(xml, sefin.esquema);
        if (erros.length) return { status: 400, json: { erros: [E1235] } };
        if (notas.has(idDps)) return { status: 400, json: { erros: [{ codigo: 'E0014', descricao: 'DPS já existe' }] } };
        const chave = String(notas.size + 1).padStart(50, '2');
        const dpsSemDeclaracao = xml.replace(/^<\?xml[^>]*\?>/, '');
        notas.set(idDps, { chave, xml: `<NFSe><infNFSe><nNFSe>${notas.size + 1}</nNFSe>${dpsSemDeclaracao}</infNFSe></NFSe>` });
        return { status: 201, json: { chaveAcesso: chave, nfseXmlGZipB64: gz(notas.get(idDps)!.xml), alertas: [] } };
      }
      const dpsId = /\/dps\/(DPS\d{42})$/.exec(url)?.[1];
      if (metodo === 'GET' && dpsId) {
        const n = notas.get(dpsId);
        return n ? { status: 200, json: { chaveAcesso: n.chave } } : { status: 404, json: { erro: { codigo: 'E2404', descricao: 'não gerada' } } };
      }
      const chave = /\/nfse\/(\d{50})$/.exec(url)?.[1];
      if (metodo === 'GET' && chave) {
        const n = [...notas.values()].find((x) => x.chave === chave);
        return n ? { status: 200, json: { nfseXmlGZipB64: gz(n.xml) } } : { status: 404, json: null };
      }
      throw new Error(`Sefin falsa: ${metodo} ${url} não previsto`);
    },
  };
  return sefin;
}

function depsDa(sefin: ReturnType<typeof sefinFalsa>, ambiente: 'producao' | 'restrita', agora: Date) {
  return { ambiente, cert, http: sefin.http, agora: () => agora };
}

describe('recusa por esquema: uma tentativa no outro leiaute, e só uma', () => {
  it('produção antes da virada, Sefin ainda no XSD de hoje: um POST, v101, sem troca', async () => {
    const sefin = sefinFalsa({ esquema: 'producao-20260209' });
    const r = await executarAcao({ acao: 'emitir', ...PEDIDO }, depsDa(sefin, 'producao', ANTES));
    expect(r).toMatchObject({ resultado: 'emitida', leiaute: 'v101' });
    expect(r.trocaDeLeiaute).toBeUndefined();
    expect(sefin.posts).toEqual([{ idDps: idDaDps(CNPJ, 42), leiaute: 'v101' }]);
  });

  it('produção depois da virada, Sefin no XSD novo: um POST, nt009, sem troca', async () => {
    const sefin = sefinFalsa({ esquema: 'restrita-20261124' });
    const r = await executarAcao({ acao: 'emitir', ...PEDIDO }, depsDa(sefin, 'producao', DEPOIS));
    expect(r).toMatchObject({ resultado: 'emitida', leiaute: 'nt009' });
    expect(sefin.posts.map((p) => p.leiaute)).toEqual(['nt009']);
  });

  it('o governo antecipou a data: v101 leva E1235, nt009 sai na hora, com o MESMO Id de DPS', async () => {
    const sefin = sefinFalsa({ esquema: 'restrita-20261124' });
    const r = await executarAcao({ acao: 'emitir', ...PEDIDO }, depsDa(sefin, 'producao', ANTES));
    expect(r).toMatchObject({ resultado: 'emitida', leiaute: 'nt009', trocaDeLeiaute: { recusado: 'v101', erros: [{ codigo: 'E1235' }] } });
    expect(sefin.posts).toEqual([
      { idDps: idDaDps(CNPJ, 42), leiaute: 'v101' },
      { idDps: idDaDps(CNPJ, 42), leiaute: 'nt009' },
    ]);
    expect(sefin.notas.size).toBe(1);
  });

  it('o governo adiou a data: nt009 leva E1235, v101 sai na hora', async () => {
    const sefin = sefinFalsa({ esquema: 'producao-20260209' });
    const r = await executarAcao({ acao: 'emitir', ...PEDIDO }, depsDa(sefin, 'producao', DEPOIS));
    expect(r).toMatchObject({ resultado: 'emitida', leiaute: 'v101', trocaDeLeiaute: { recusado: 'nt009' } });
    expect(sefin.posts.map((p) => p.leiaute)).toEqual(['nt009', 'v101']);
  });

  it('a homologação também troca (nt009 recusado, v101 aceito)', async () => {
    const sefin = sefinFalsa({ esquema: 'producao-20260209' });
    const r = await executarAcao({ acao: 'emitir', ...PEDIDO }, depsDa(sefin, 'restrita', ANTES));
    expect(r).toMatchObject({ resultado: 'emitida', leiaute: 'v101', trocaDeLeiaute: { recusado: 'nt009' } });
  });

  it('os dois leiautes recusados: exatamente dois POSTs e a recusa do segundo', async () => {
    const sefin = sefinFalsa({ esquema: 'nenhum' });
    const r = await executarAcao({ acao: 'emitir', ...PEDIDO }, depsDa(sefin, 'producao', ANTES));
    expect(r).toMatchObject({ resultado: 'rejeitada', leiaute: 'nt009', erros: [{ codigo: 'E1235' }], trocaDeLeiaute: { recusado: 'v101' } });
    expect(sefin.posts).toHaveLength(2);
  });

  it('com trocarLeiaute false (a nota já gastou a troca): um POST só, no leiaute pedido', async () => {
    const sefin = sefinFalsa({ esquema: 'producao-20260209' });
    const r = await executarAcao({ acao: 'emitir', ...PEDIDO, leiaute: 'nt009', trocarLeiaute: false }, depsDa(sefin, 'producao', ANTES));
    expect(r).toMatchObject({ resultado: 'rejeitada', leiaute: 'nt009', erros: [{ codigo: 'E1235' }] });
    expect(r.trocaDeLeiaute).toBeUndefined();
    expect(sefin.posts.map((p) => p.leiaute)).toEqual(['nt009']);
  });

  it('recusa que não é de esquema, timeout e 5xx não trocam de leiaute', async () => {
    let posts = 0;
    const deps = (resposta: () => Promise<unknown>) => ({ ambiente: 'producao', cert, agora: () => ANTES, http: async () => { posts += 1; return resposta(); } });
    const outra = await executarAcao({ acao: 'emitir', ...PEDIDO }, deps(async () => ({ status: 400, json: { erros: [{ codigo: 'E0312', descricao: 'x' }] } })));
    expect(outra).toMatchObject({ resultado: 'rejeitada', leiaute: 'v101', erros: [{ codigo: 'E0312' }] });
    const timeout = await executarAcao({ acao: 'emitir', ...PEDIDO }, deps(async () => { throw new ErroDeRede('timeout', '25000 ms'); }));
    expect(timeout).toMatchObject({ resultado: 'incerta', leiaute: 'v101' });
    const cinco = await executarAcao({ acao: 'emitir', ...PEDIDO }, deps(async () => ({ status: 502, json: null })));
    expect(cinco).toMatchObject({ resultado: 'incerta', leiaute: 'v101' });
    expect(posts).toBe(3);
  });

  it('timeout na tentativa extra: incerta, sem terceiro POST', async () => {
    const sefin = sefinFalsa({ esquema: 'restrita-20261124', travarNoPost: 2 });
    const r = await executarAcao({ acao: 'emitir', ...PEDIDO }, depsDa(sefin, 'producao', ANTES));
    expect(r).toMatchObject({ resultado: 'incerta', leiaute: 'nt009', trocaDeLeiaute: { recusado: 'v101' } });
    expect(sefin.posts).toHaveLength(2);
  });

  it('leiaute inválido no pedido é recusado sem falar com a Sefin', async () => {
    const sefin = sefinFalsa({ esquema: 'producao-20260209' });
    await expect(executarAcao({ acao: 'emitir', ...PEDIDO, leiaute: 'v999' }, depsDa(sefin, 'producao', ANTES))).rejects.toThrow(ErroPedido);
    expect(sefin.posts).toHaveLength(0);
  });
});

describe('consulta da DPS depois da NT 009 (Id sem o prefixo "DPS")', () => {
  // Medido na produção restrita em 2026-12-02: GET /dps/DPS<42> → 400 E2400;
  // GET /dps/<42> → 200 com a chave. A produção ainda aceitava o formato antigo.
  const id = idDaDps(CNPJ, 42);
  const E2400 = { status: 400, json: { erro: { codigo: 'E2400', descricao: 'Identificador mal formado. O ID da DPS deve conter 42 números.' } } };

  function servidor(aceita: 'antigo' | 'novo') {
    const urls: string[] = [];
    const http = async (_m: string, url: string) => {
      urls.push(url.replace(/^.*\/SefinNacional/, ''));
      if (url.includes('/dps/')) {
        const pedido = url.slice(url.lastIndexOf('/') + 1);
        const formatoNovo = /^\d{42}$/.test(pedido);
        if ((aceita === 'novo') !== formatoNovo) return E2400;
        return { status: 200, json: { chaveAcesso: '8'.repeat(50) } };
      }
      return { status: 200, json: { nfseXmlGZipB64: gz('<NFSe>x</NFSe>') } };
    };
    return { urls, deps: { ambiente: 'restrita', cert, agora: () => ANTES, http } };
  }

  it('servidor no formato antigo: uma consulta, como sempre', async () => {
    const s = servidor('antigo');
    expect(await executarAcao({ acao: 'consultar_dps', numero: 42 }, s.deps)).toMatchObject({ resultado: 'encontrada', idDps: id });
    expect(s.urls).toEqual([`/dps/${id}`, `/nfse/${'8'.repeat(50)}`]);
  });

  it('servidor no formato novo: E2400 no antigo e repete uma vez com os 42 algarismos', async () => {
    const s = servidor('novo');
    expect(await executarAcao({ acao: 'consultar_dps', numero: 42 }, s.deps)).toMatchObject({ resultado: 'encontrada', idDps: id, chaveAcesso: '8'.repeat(50) });
    expect(s.urls).toEqual([`/dps/${id}`, `/dps/${id.slice(3)}`, `/nfse/${'8'.repeat(50)}`]);
  });

  it('não achou (E2404) não repete; E2400 nos dois formatos vira incerta, nunca "não encontrada"', async () => {
    const urls: string[] = [];
    const nao = await executarAcao({ acao: 'consultar_dps', numero: 42 }, { ambiente: 'restrita', cert, agora: () => ANTES, http: async (_m: string, u: string) => { urls.push(u); return { status: 404, json: { erro: { codigo: 'E2404', descricao: 'não gerada' } } }; } });
    expect(nao).toMatchObject({ resultado: 'nao_encontrada' });
    expect(urls).toHaveLength(1);
    const ruim = await executarAcao({ acao: 'consultar_dps', numero: 42 }, { ambiente: 'restrita', cert, agora: () => ANTES, http: async () => E2400 });
    expect(ruim.resultado).toBe('incerta');
  });
});

// -----------------------------------------------------------------------------
// Do webhook do Stripe até a Sefin falsa, com a função da Vercel de verdade
// -----------------------------------------------------------------------------

const INICIO = Date.UTC(2026, 11, 2, 15) / 1000;
const FATURA = {
  id: 'in_FAKE_leiaute',
  object: 'invoice',
  amount_due: 49990,
  amount_paid: 49990,
  amount_remaining: 0,
  billing_reason: 'subscription_cycle',
  created: INICIO,
  currency: 'brl',
  customer: 'cus_FAKE_1',
  lines: { object: 'list', data: [], has_more: false, total_count: 0, url: '/v1/invoices/in_FAKE_leiaute/lines' },
  livemode: true,
  paid: true,
  status: 'paid',
  status_transitions: { finalized_at: INICIO, paid_at: INICIO + 60 },
  subscription: 'sub_FAKE_1',
  subscription_details: { metadata: { tenant_id: OUTRA_CONTA } },
  total: 49990,
};

function filaComAFuncaoDeVerdade(sefin: ReturnType<typeof sefinFalsa>, agora: Date) {
  const linhas = new Map<string, ChargeRow>();
  const charge: ChargeDeps = {
    retrieveInvoice: async () => FATURA,
    retrieveCharge: async () => ({}),
    loadAccountBySubscriptionId: async () => null,
    loadAccountById: async (id) => (id === OUTRA_CONTA ? id : null),
    loadAccountByCustomerId: async () => null,
    insertChargeIfNew: async (row) => {
      if (linhas.has(row.stripe_invoice_id)) return 'exists';
      linhas.set(row.stripe_invoice_id, row);
      return 'inserted';
    },
    findInvoiceIdByCharge: async () => null,
    updateRefund: async () => 0,
  };
  const deps = depsDa(sefin, 'producao', agora);
  const pelaFuncao = (acao: string) => (dados: Record<string, unknown>) => executarAcao({ ...dados, acao }, deps);
  return {
    linhas,
    charge,
    fila: (cobrancas: Cobranca[]) =>
      montar({
        ambiente: 'producao',
        agora,
        config: { emissao_producao_liberada: true },
        cobrancas,
        respostas: { certificado: [CERTIFICADO_OK], emitir: [pelaFuncao('emitir')], consultar_dps: [pelaFuncao('consultar_dps')] },
      }),
  };
}

const evento = (tipo: string) => ({ type: tipo, data: { object: { id: FATURA.id } } });

describe('webhook repetido não duplica nota, nem com a troca de leiaute', () => {
  it('invoice.paid duas vezes e invoice.payment_succeeded: uma cobrança, uma nota, dois POSTs (o recusado e o aceito)', async () => {
    const sefin = sefinFalsa({ esquema: 'restrita-20261124' }); // governo já no leiaute novo, antes da nossa data
    const { linhas, charge, fila } = filaComAFuncaoDeVerdade(sefin, ANTES);
    for (const tipo of ['invoice.paid', 'invoice.payment_succeeded', 'invoice.paid']) await recordChargeFromEvent(evento(tipo), charge);
    expect(linhas.size).toBe(1);
    const row = [...linhas.values()][0]!;
    const t = fila([{ ...row, id: 'c1', amount_refunded_cents: 0, fatura_itens: { lojas_extras: 0, atendentes_extras: 0, ajuste_proporcional: false } }]);

    expect(await processarCobranca(t.portas, 'c1')).toBe('emitida');
    // Cada webhook repetido aciona a fila de novo: nada sai.
    expect(await processarCobranca(t.portas, 'c1')).toBe('ja_finalizada');
    expect(await processarCobranca(t.portas, 'c1')).toBe('ja_finalizada');

    expect(sefin.notas.size).toBe(1);
    expect(sefin.posts.map((p) => p.leiaute)).toEqual(['v101', 'nt009']);
    expect(t.notas.size).toBe(1);
    expect([...t.notas.values()][0]).toMatchObject({ status: 'emitida', leiaute_dps: 'nt009', numero_dps: 1 });
    expect([...t.notas.values()][0]!.leiaute_trocado_em).toBeTruthy();
    expect(t.avisos.filter((a) => a.startsWith('leiaute:aceito:producao:nt009:'))).toHaveLength(1);
  });

  it('timeout na tentativa extra e webhook repetido: a próxima rodada CONSULTA a DPS, acha a nota e não manda de novo', async () => {
    const sefin = sefinFalsa({ esquema: 'restrita-20261124', travarNoPost: 2 });
    const { linhas, charge, fila } = filaComAFuncaoDeVerdade(sefin, ANTES);
    await recordChargeFromEvent(evento('invoice.paid'), charge);
    const row = [...linhas.values()][0]!;
    const t = fila([{ ...row, id: 'c1', amount_refunded_cents: 0, fatura_itens: { lojas_extras: 0, atendentes_extras: 0, ajuste_proporcional: false } }]);

    // O timeout acontece DEPOIS de a Sefin falsa ter recebido o POST, mas ela
    // não gravou a nota (travou antes de validar): a consulta não acha nada e
    // a nota sai na rodada seguinte, no leiaute em que ficou, sem trocar.
    expect(await processarCobranca(t.portas, 'c1')).toBe('incerta');
    expect([...t.notas.values()][0]).toMatchObject({ verificar_antes_de_reenviar: true, leiaute_dps: 'nt009' });
    await recordChargeFromEvent(evento('invoice.paid'), charge);
    t.andar(2);
    expect(await processarCobranca(t.portas, 'c1')).toBe('emitida');

    const acoes = t.chamadas.map((c) => c.acao).filter((a) => a !== 'certificado');
    expect(acoes).toEqual(['emitir', 'consultar_dps', 'emitir']);
    expect(t.chamadas.filter((c) => c.acao === 'emitir')[1]!.dados).toMatchObject({ leiaute: 'nt009', trocarLeiaute: false });
    expect(sefin.posts.map((p) => p.leiaute)).toEqual(['v101', 'nt009', 'nt009']);
    expect(sefin.notas.size).toBe(1);
    expect(linhas.size).toBe(1);
  });
});

// -----------------------------------------------------------------------------
// Grupo IBSCBS (Simples, item 1.05): só com competência a partir de 01/03/2027
// -----------------------------------------------------------------------------

const MARCO = new Date('2027-03-01T12:00:00-03:00');
const GRUPO = '<IBSCBS><cIndOp>100501</cIndOp><valores><trib><CST>000</CST><cClassTrib>000001</cClassTrib></trib></valores></IBSCBS>';

function dpsEm(agora: Date, competencia: string, leiaute = 'nt009', extra: object = {}, ctx: object = {}) {
  return montarDps(validarPedidoEmissao({ ...PEDIDO, competencia, ...extra }), { ambiente: 'producao', cnpjPrestador: CNPJ, agora, leiaute, ...ctx });
}

describe('grupo IBSCBS pela data de competência', () => {
  it('os códigos e a data ficam numa constante só (fontes no runbook)', () => {
    expect(IBSCBS).toEqual({ CST: '000', cClassTrib: '000001', cIndOp: '100501' });
    expect(IBSCBS.cClassTrib.slice(0, 3)).toBe(IBSCBS.CST); // regra E0959
    expect(VIRADA_DO_IBSCBS).toBe('2027-03-01');
    expect(REGIME.regApIBSCBSSN).toBe('1');
    expect(SERVICO.cAtvSN).toBe('09');
  });

  it('competência até 28/02/2027: sem grupo; a partir de 01/03/2027: com grupo', () => {
    expect(competenciaComIbscbs('2027-02-28')).toBe(false);
    expect(competenciaComIbscbs('2027-03-01')).toBe(true);
    expect(competenciaComIbscbs('2027-12-31')).toBe(true);
    expect(dpsEm(MARCO, '2027-02-28').xml).not.toContain('<IBSCBS>');
    const marco = dpsEm(MARCO, '2027-03-01');
    expect(marco.ibscbs).toBe(true);
    expect(marco.xml).toContain(`</valores>${GRUPO}</infDPS>`);
  });

  it('a competência vale, não o dia da emissão: pagamento de fevereiro emitido em março sai sem grupo', () => {
    expect(dpsEm(MARCO, '2027-02-27').xml).not.toContain('IBSCBS');
  });

  it('competência no futuro é puxada para hoje antes de decidir (regra E0015)', () => {
    // Emitida em 28/02 com competência pedida em 01/03: dCompet vira 28/02, sem grupo.
    const r = dpsEm(new Date('2027-02-28T12:00:00-03:00'), '2027-03-01');
    expect(r.xml).toContain('<dCompet>2027-02-28</dCompet>');
    expect(r.xml).not.toContain('IBSCBS');
  });

  it('o v101 nunca leva o grupo, nem forçado', () => {
    expect(dpsEm(MARCO, '2027-03-01', 'v101').xml).not.toContain('IBSCBS');
    expect(dpsEm(MARCO, '2027-03-01', 'v101', {}, { ibscbs: true }).xml).not.toContain('IBSCBS');
  });

  it('ibscbs forçado liga ou desliga o grupo (só a prova na homologação usa)', () => {
    expect(dpsEm(ANTES, '2026-12-01', 'nt009', {}, { ibscbs: true }).xml).toContain(GRUPO);
    expect(dpsEm(MARCO, '2027-03-01', 'nt009', {}, { ibscbs: false }).xml).not.toContain('IBSCBS');
  });

  for (const [nome, extra] of [['CPF', {}], ['CNPJ', { tomador: TOMADOR_CNPJ }]] as const) {
    it(`nt009 com grupo, assinada, tomador ${nome}: passa no XSD oficial da produção restrita`, async () => {
      const r = dpsEm(MARCO, '2027-03-01', 'nt009', extra);
      expect(await errosDeEsquema(assinada(r.xml, r.idDps), 'restrita-20261124')).toEqual([]);
    });
  }
});

// -----------------------------------------------------------------------------
// Leiaute do Simples (Release 4 da NT 009): pronto, desligado, e a rede de segurança
// -----------------------------------------------------------------------------

describe('leiaute nt009sn (Release 4, 24/12/2026)', () => {
  it('a virada da produção é 24/12/2026 00:00 em Brasília', () => {
    expect(VIRADA_DO_SIMPLES_EM_PRODUCAO).toBe('2026-12-24T00:00:00-03:00');
    expect(new Date(VIRADA_DO_SIMPLES_EM_PRODUCAO).toISOString()).toBe('2026-12-24T03:00:00.000Z');
  });

  it('com a chave ligada: produção nt009 até 23/12 23:59:59, nt009sn a partir de 24/12 00:00; homologação nt009sn sempre', () => {
    expect(leiauteDoMomento('producao', ANTES, true)).toBe('v101');
    expect(leiauteDoMomento('producao', DEPOIS, true)).toBe('nt009');
    expect(leiauteDoMomento('producao', new Date('2026-12-24T02:59:59.999Z'), true)).toBe('nt009');
    expect(leiauteDoMomento('producao', new Date('2026-12-24T03:00:00.000Z'), true)).toBe('nt009sn');
    expect(leiauteDoMomento('restrita', ANTES, true)).toBe('nt009sn');
  });

  it('ordem: regApIBSCBSSN entre regApTribSN e regEspTrib, cAtvSN logo depois de cNBS (Anexo VI v1.04.01)', () => {
    const { xml, leiaute } = dpsEm(MARCO, '2027-03-01', 'nt009sn');
    expect(leiaute).toBe('nt009sn');
    expect(tags(xml)).toEqual([
      'infDPS', 'tpAmb', 'dhEmi', 'verAplic', 'serie', 'nDPS', 'dCompet', 'tpEmit', 'finNFSe', 'cLocEmi',
      'prest', 'CNPJ', 'regTrib', 'opSimpNac', 'regApTribSN', 'regApIBSCBSSN', 'regEspTrib',
      'toma', 'CPF', 'xNome', 'end', 'endNac', 'cMun', 'CEP', 'xLgr', 'nro', 'xBairro', 'email',
      'indDest',
      'serv', 'locPrest', 'cLocPrestacao', 'cServ', 'cTribNac', 'cTribMun', 'cNBS', 'cAtvSN', 'xDescServ',
      'valores', 'vServPrest', 'vServ', 'trib', 'tribMun', 'tribISSQN', 'tpRetISSQN', 'totTrib', 'pTotTribSN',
      'IBSCBS', 'cIndOp', 'valores', 'trib', 'CST', 'cClassTrib',
    ]);
    expect(xml).toContain('<regApTribSN>1</regApTribSN><regApIBSCBSSN>1</regApIBSCBSSN><regEspTrib>0</regEspTrib>');
    expect(xml).toContain('<cNBS>111032200</cNBS><cAtvSN>09</cAtvSN><xDescServ>');
  });

  it('o XSD da Release 4 ainda não saiu: o nt009sn NÃO passa no XSD de hoje (troque este teste quando o pacote novo chegar)', async () => {
    const r = dpsEm(MARCO, '2027-03-01', 'nt009sn');
    expect((await errosDeEsquema(assinada(r.xml, r.idDps), 'restrita-20261124')).join(' ')).toContain('regApIBSCBSSN');
  });

  it('outroLeiaute por motivo: esquema vai ao vizinho no tempo; simples vai ao nt009sn', () => {
    const antes24 = new Date('2026-12-23T12:00:00-03:00');
    const depois24 = new Date('2026-12-24T00:00:00-03:00');
    expect(outroLeiaute('nt009sn', { motivo: 'esquema', agora: depois24 })).toBe('nt009');
    expect(outroLeiaute('nt009', { motivo: 'esquema', agora: antes24 })).toBe('v101');
    expect(outroLeiaute('nt009', { motivo: 'esquema', agora: depois24 })).toBe('nt009sn');
    expect(outroLeiaute('v101', { motivo: 'esquema', agora: depois24 })).toBe('nt009');
    expect(outroLeiaute('nt009', { motivo: 'simples' })).toBe('nt009sn');
    expect(outroLeiaute('v101', { motivo: 'simples' })).toBe('nt009sn');
    expect(outroLeiaute('nt009sn', { motivo: 'simples' })).toBeNull();
  });

  it('reconhece a recusa pelos campos do Simples pelo texto das regras ou pelo nome do campo', () => {
    expect(falhaDosCamposDoSimples([{ codigo: 'E0999', descricao: 'O regime de apuração tributária pelo Simples Nacional para IBS e CBS deve ser preenchido obrigatoriamente.' }])).toBe(true);
    expect(falhaDosCamposDoSimples([{ codigo: 'E0998', descricao: 'O código da atividade do Simples Nacional deve ser preenchido quando opSimpNac = 3.' }])).toBe(true);
    expect(falhaDosCamposDoSimples([{ codigo: 'E0997', descricao: 'Campo obrigatório.', complemento: 'cAtvSN' }])).toBe(true);
    // Outras recusas do Simples (regApTribSN, opSimpNac) não são estas.
    expect(falhaDosCamposDoSimples([{ codigo: 'E0160', descricao: 'Opção de situação perante o Simples Nacional do prestador não está de acordo com o cadastro.' }])).toBe(false);
    expect(falhaDosCamposDoSimples([{ codigo: 'E0162', descricao: 'Não é permitido ao não optante preencher o regime de apuração dos tributos apurados.' }])).toBe(false);
    expect(motivoDaTroca('nt009', [E1235])).toBe('esquema');
    expect(motivoDaTroca('nt009sn', [{ codigo: 'E0999', descricao: 'cAtvSN inválido' }])).toBeNull();
  });
});

/** Sefin da Release 4: exige regApIBSCBSSN e cAtvSN por regra de negócio (código ainda desconhecido). */
function sefinDaRelease4() {
  const posts: string[] = [];
  const FALTA = { codigo: 'E0991', descricao: 'O regime de apuração tributária pelo Simples Nacional para IBS e CBS deve ser preenchido obrigatoriamente quando opSimpNac = 3.' };
  return {
    posts,
    async http(_m: string, _url: string, corpo?: { dpsXmlGZipB64: string }) {
      const xml = gunzip(corpo!.dpsXmlGZipB64);
      posts.push(leiauteDoXml(xml));
      if (!xml.includes('<regApIBSCBSSN>1</regApIBSCBSSN>') || !xml.includes('<cAtvSN>09</cAtvSN>')) return { status: 400, json: { erros: [FALTA] } };
      return { status: 201, json: { chaveAcesso: '3'.repeat(50), nfseXmlGZipB64: gz('<NFSe>ok</NFSe>'), alertas: [] } };
    },
  };
}

describe('rede de segurança dos campos do Simples', () => {
  const dia24 = new Date('2026-12-24T09:00:00-03:00');

  it('chave desligada e o governo já exige os campos: nt009 recusado, nt009sn sai na hora, mesmo Id, motivo simples', async () => {
    const s = sefinDaRelease4();
    const r = await executarAcao({ acao: 'emitir', ...PEDIDO }, { ambiente: 'producao', cert, http: s.http, agora: () => dia24 });
    expect(r).toMatchObject({ resultado: 'emitida', leiaute: 'nt009sn', trocaDeLeiaute: { recusado: 'nt009', motivo: 'simples', erros: [{ codigo: 'E0991' }] } });
    expect(s.posts).toEqual(['nt009', 'nt009sn']);
    expect(r.idDps).toBe(idDaDps(CNPJ, 42));
  });

  it('com trocarLeiaute false (a nota já trocou uma vez) não tenta de novo', async () => {
    const s = sefinDaRelease4();
    const r = await executarAcao({ acao: 'emitir', ...PEDIDO, leiaute: 'nt009', trocarLeiaute: false }, { ambiente: 'producao', cert, http: s.http, agora: () => dia24 });
    expect(r).toMatchObject({ resultado: 'rejeitada', leiaute: 'nt009' });
    expect(r.trocaDeLeiaute).toBeUndefined();
    expect(s.posts).toEqual(['nt009']);
  });

  it('o nt009sn recusado pelos mesmos campos não troca (não há para onde ir): um POST só', async () => {
    let posts = 0;
    const r = await executarAcao(
      { acao: 'emitir', ...PEDIDO, leiaute: 'nt009sn' },
      { ambiente: 'producao', cert, agora: () => dia24, http: async () => { posts += 1; return { status: 400, json: { erros: [{ codigo: 'E0991', descricao: 'cAtvSN não corresponde ao serviço' }] } }; } },
    );
    expect(r).toMatchObject({ resultado: 'rejeitada', leiaute: 'nt009sn' });
    expect(r.trocaDeLeiaute).toBeUndefined();
    expect(posts).toBe(1);
  });

  it('chave ligada e o governo adiou a Release 4: nt009sn leva E1235 e o nt009 sai na hora', async () => {
    const sefin = sefinFalsa({ esquema: 'restrita-20261124' });
    const r = await executarAcao({ acao: 'emitir', ...PEDIDO, leiaute: 'nt009sn' }, depsDa(sefin, 'producao', dia24));
    expect(r).toMatchObject({ resultado: 'emitida', leiaute: 'nt009', trocaDeLeiaute: { recusado: 'nt009sn', motivo: 'esquema' } });
    expect(sefin.posts.map((p) => p.leiaute)).toEqual(['nt009sn', 'nt009']);
  });

  it('depois de 24/12 com a chave desligada, um E1235 no nt009 tenta o nt009sn (e não o v101, que já saiu de cena)', async () => {
    const posts: string[] = [];
    const r = await executarAcao(
      { acao: 'emitir', ...PEDIDO },
      {
        ambiente: 'producao',
        cert,
        agora: () => dia24,
        http: async (_m: string, _u: string, corpo?: { dpsXmlGZipB64: string }) => {
          const l = leiauteDoXml(gunzip(corpo!.dpsXmlGZipB64));
          posts.push(l);
          return l === 'nt009sn' ? { status: 201, json: { chaveAcesso: '4'.repeat(50), nfseXmlGZipB64: gz('<NFSe/>'), alertas: [] } } : { status: 400, json: { erros: [E1235] } };
        },
      },
    );
    expect(r).toMatchObject({ resultado: 'emitida', leiaute: 'nt009sn', trocaDeLeiaute: { recusado: 'nt009', motivo: 'esquema' } });
    expect(posts).toEqual(['nt009', 'nt009sn']);
  });

  it('recusa que não é de esquema nem dos campos do Simples continua sem troca', async () => {
    let posts = 0;
    const r = await executarAcao({ acao: 'emitir', ...PEDIDO }, { ambiente: 'producao', cert, agora: () => dia24, http: async () => { posts += 1; return { status: 400, json: { erros: [{ codigo: 'E0245', descricao: 'Município do tomador diferente do cadastro do CPF.' }] } }; } });
    expect(r).toMatchObject({ resultado: 'rejeitada', leiaute: 'nt009' });
    expect(posts).toBe(1);
  });

  it('o pedido aceita o leiaute nt009sn (a nota que já trocou fica nele)', async () => {
    const s = sefinDaRelease4();
    const r = await executarAcao({ acao: 'emitir', ...PEDIDO, leiaute: 'nt009sn', trocarLeiaute: false }, { ambiente: 'producao', cert, http: s.http, agora: () => dia24 });
    expect(r).toMatchObject({ resultado: 'emitida', leiaute: 'nt009sn' });
    expect(s.posts).toEqual(['nt009sn']);
  });
});
