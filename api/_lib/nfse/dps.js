// =============================================================================
// Montagem da DPS (Declaração de Prestação de Serviço), versão 1.01
// =============================================================================
// Pura: recebe o pedido já validado e devolve o XML ainda sem assinatura. A
// ordem dos campos é a do XSD (TCInfDPS); trocar a ordem faz a Sefin recusar
// com E1235 (falha no esquema).
//
// Três leiautes (LEIAUTES em constantes.js), escolhidos por leiauteDoMomento:
//   v101   XSD esquemas-xsd-v1.01-20260209: o único que o endereço antigo da
//          produção aceita (AMBIENTES.producao.leiauteAceito).
//   nt009  XSD esquemas-xsd-producao-restrita-20261124 (NT 009 Releases 1 e 2):
//          + finNFSe 0 (NFS-e regular) logo antes de cLocEmi
//          + indDest 0 (o tomador é o destinatário) logo depois de toma
//          + xDescServ depois de cNBS
//          Vai com versao="1.01": hoje só serve na homologação.
//   nt009sn nt009 + regApIBSCBSSN (em regTrib) e cAtvSN (em cServ), Release 4
//          da NT 009. Pronto mas DESLIGADO (LEIAUTE_DO_SIMPLES_LIGADO).
//   A homologação usa sempre o nt009 (o nt009sn, com a chave ligada). A
//   produção usa o v101: VIRADA_DO_LEIAUTE_EM_PRODUCAO fica numa data
//   distante enquanto ela chamar o endereço antigo (constantes.js).
//
// Grupo IBSCBS (CST 000, cClassTrib 000001, cIndOp 100501): só quando a data
// de competência é igual ou posterior a VIRADA_DO_IBSCBS (01/03/2027), nos
// leiautes nt009 e nt009sn. O v101 nunca leva o grupo, por isso a produção
// no endereço antigo nunca o leva: o grupo na produção depende da migração
// para o v2. Nenhuma alíquota vai na DPS: a Sefin calcula.
//
// Fixos do nosso caso (docs/RUNBOOK_nfse_nacional.md):
//   - prestador = o CNPJ do certificado, Simples ME/EPP (opSimpNac 3,
//     regApTribSN 1, regEspTrib 0). Nome e endereço do prestador NÃO vão: a
//     Sefin usa o cadastro.
//   - serviço 010501 com o desdobramento de Fortaleza (cTribMun) e NBS
//     111032200. Sem cTribMun a Sefin recusa (E0312).
//   - ISS operação tributável, não retido, sem alíquota (Simples).
//   - totTrib = pTotTribSN (indTotTrib é proibido para ME/EPP, regra E0712).
//   - grupo IBSCBS só com competência a partir de 01/03/2027 (Simples, item
//     1.05: Ato Conjunto RFB/CGIBS nº 7/2026).
// =============================================================================

import {
  AMBIENTES,
  IBSCBS,
  LEIAUTES,
  LEIAUTE_DO_SIMPLES_LIGADO,
  MUNICIPIO_EMISSOR,
  NAMESPACE,
  REGIME,
  SERIE,
  SERVICO,
  VERSAO_LEIAUTE,
  VER_APLIC,
  VIRADA_DO_IBSCBS,
  VIRADA_DO_LEIAUTE_EM_PRODUCAO,
  VIRADA_DO_SIMPLES_EM_PRODUCAO,
} from './constantes.js';
import { centavosParaDecimal, dataFortaleza, dataHoraFortaleza, digitos, el, esc, linha } from './xml.js';

export class ErroPedido extends Error {
  constructor(campo, mensagem) {
    super(`${campo}: ${mensagem}`);
    this.name = 'ErroPedido';
    this.campo = campo;
  }
}

export function leiauteValido(valor) {
  return valor === LEIAUTES.v101 || valor === LEIAUTES.nt009 || valor === LEIAUTES.nt009sn;
}

const depoisDe = (agora, quando) => agora.getTime() >= Date.parse(quando);

/**
 * O leiaute que vale agora no ambiente.
 *   Chave do Simples desligada (hoje): restrita sempre nt009; produção pela
 *   data de VIRADA_DO_LEIAUTE_EM_PRODUCAO, hoje distante: v101.
 *   Chave ligada: restrita sempre nt009sn; produção nt009sn a partir de
 *   VIRADA_DO_SIMPLES_EM_PRODUCAO.
 * @param {boolean} [simplesLigado] só os testes passam; o padrão é a constante.
 */
export function leiauteDoMomento(ambiente, agora, simplesLigado = LEIAUTE_DO_SIMPLES_LIGADO) {
  if (simplesLigado && (ambiente !== 'producao' || depoisDe(agora, VIRADA_DO_SIMPLES_EM_PRODUCAO))) return LEIAUTES.nt009sn;
  if (ambiente !== 'producao') return LEIAUTES.nt009;
  return depoisDe(agora, VIRADA_DO_LEIAUTE_EM_PRODUCAO) ? LEIAUTES.nt009 : LEIAUTES.v101;
}

/**
 * O leiaute da única tentativa extra, depois de uma recusa. null = não tenta.
 *   Endereço com leiaute conhecido (AMBIENTES[ambiente].leiauteAceito; hoje a
 *   produção, no endereço antigo, só o v101): a tentativa extra é esse
 *   leiaute, e dele não há para onde ir. Nenhum outro leiaute nosso passa
 *   ali: trocar gastaria a tentativa e prenderia a nota num leiaute recusado.
 *   Sem leiaute conhecido (homologação):
 *     motivo 'esquema' (E1235): nt009sn → nt009; v101 → nt009; nt009 → v101
 *       (→ nt009sn só com a chave do Simples ligada, a partir de
 *       VIRADA_DO_SIMPLES_EM_PRODUCAO).
 *     motivo 'simples' (recusa por falta de regApIBSCBSSN ou cAtvSN): nt009sn
 *       só com a chave ligada; do próprio nt009sn não há para onde ir.
 *   Com a chave do Simples desligada, nunca o nt009sn, em data nenhuma.
 * @param {string} leiaute
 * @param {{ motivo?: 'esquema'|'simples', agora?: Date, ambiente?: 'restrita'|'producao', simplesLigado?: boolean }} [op]
 *   `simplesLigado` só os testes passam; o padrão é a constante.
 * @returns {string|null}
 */
export function outroLeiaute(leiaute, op = {}) {
  const { motivo = 'esquema', agora, ambiente, simplesLigado = LEIAUTE_DO_SIMPLES_LIGADO } = op;
  const aceito = AMBIENTES[ambiente]?.leiauteAceito ?? null;
  if (aceito) return leiaute === aceito ? null : aceito;
  if (motivo === 'simples') return simplesLigado && leiaute !== LEIAUTES.nt009sn ? LEIAUTES.nt009sn : null;
  if (leiaute === LEIAUTES.nt009sn || leiaute === LEIAUTES.v101) return LEIAUTES.nt009;
  return simplesLigado && agora && depoisDe(agora, VIRADA_DO_SIMPLES_EM_PRODUCAO) ? LEIAUTES.nt009sn : LEIAUTES.v101;
}

/** A DPS com esta competência (AAAA-MM-DD) leva o grupo IBSCBS? */
export function competenciaComIbscbs(dCompet) {
  return typeof dCompet === 'string' && dCompet >= VIRADA_DO_IBSCBS;
}

/** O grupo IBSCBS do nosso serviço (ordem do XSD TCRTCInfoIBSCBS). */
function grupoIbscbs() {
  return (
    '<IBSCBS>' +
    el('cIndOp', IBSCBS.cIndOp) +
    '<valores><trib>' +
    el('CST', IBSCBS.CST) +
    el('cClassTrib', IBSCBS.cClassTrib) +
    '</trib></valores>' +
    '</IBSCBS>'
  );
}

/** Id da DPS: "DPS" + município(7) + tipo de inscrição(1: 2=CNPJ) + CNPJ(14) + série(5) + número(15). */
export function idDaDps(cnpjPrestador, numero, serie = SERIE) {
  const cnpj = digitos(cnpjPrestador);
  if (cnpj.length !== 14) throw new ErroPedido('cnpjPrestador', 'precisa de 14 algarismos');
  if (!Number.isSafeInteger(numero) || numero < 1 || numero > 999999999999999) {
    throw new ErroPedido('numero', 'fora de 1 a 999999999999999');
  }
  return `DPS${MUNICIPIO_EMISSOR}2${cnpj}${serie.padStart(5, '0')}${String(numero).padStart(15, '0')}`;
}

const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
const RE_PTOT = /^(0|0\.\d{2}|[1-9]\d?(\.\d{2})?)$/;
const RE_EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

/**
 * Confere o pedido de emissão. Lança ErroPedido no primeiro campo errado.
 * @returns o pedido normalizado (só algarismos onde o leiaute pede algarismo)
 */
export function validarPedidoEmissao(p) {
  if (!p || typeof p !== 'object') throw new ErroPedido('pedido', 'vazio');
  const numero = p.numero;
  if (!Number.isSafeInteger(numero) || numero < 1) throw new ErroPedido('numero', 'inteiro positivo');
  if (typeof p.competencia !== 'string' || !RE_DATA.test(p.competencia)) throw new ErroPedido('competencia', 'AAAA-MM-DD');
  if (!Number.isSafeInteger(p.valorCentavos) || p.valorCentavos <= 0) throw new ErroPedido('valorCentavos', 'inteiro maior que zero');
  const descricao = linha(p.descricao, 1000);
  if (!descricao) throw new ErroPedido('descricao', 'vazia');
  if (typeof p.pTotTribSN !== 'string' || !RE_PTOT.test(p.pTotTribSN)) throw new ErroPedido('pTotTribSN', 'formato 6.00');

  const t = p.tomador;
  if (!t || typeof t !== 'object') throw new ErroPedido('tomador', 'ausente');
  const documento = digitos(t.documento);
  if (t.tipo === 'cpf' ? documento.length !== 11 : t.tipo === 'cnpj' ? documento.length !== 14 : true) {
    throw new ErroPedido('tomador.documento', 'CPF com 11 ou CNPJ com 14 algarismos');
  }
  const nome = linha(t.nome, 300);
  if (!nome) throw new ErroPedido('tomador.nome', 'vazio');
  const e = t.endereco;
  if (!e || typeof e !== 'object') throw new ErroPedido('tomador.endereco', 'ausente');
  const cMun = digitos(e.cMun);
  if (cMun.length !== 7) throw new ErroPedido('tomador.endereco.cMun', '7 algarismos (IBGE)');
  const cep = digitos(e.cep);
  if (cep.length !== 8) throw new ErroPedido('tomador.endereco.cep', '8 algarismos');
  const logradouro = linha(e.logradouro, 255);
  if (!logradouro) throw new ErroPedido('tomador.endereco.logradouro', 'vazio');
  const bairro = linha(e.bairro, 60);
  if (!bairro) throw new ErroPedido('tomador.endereco.bairro', 'vazio');
  const email = linha(t.email, 80);

  return {
    numero,
    competencia: p.competencia,
    valorCentavos: p.valorCentavos,
    descricao,
    pTotTribSN: p.pTotTribSN,
    tomador: {
      tipo: t.tipo,
      documento,
      nome,
      email: RE_EMAIL.test(email) ? email : '',
      endereco: {
        cMun,
        cep,
        logradouro,
        numero: linha(e.numero, 60) || 'S/N',
        complemento: linha(e.complemento, 156),
        bairro,
      },
    },
  };
}

/**
 * Monta a DPS sem assinatura.
 * @param {object} pedido  validado por validarPedidoEmissao
 * @param {{ ambiente: 'restrita'|'producao', cnpjPrestador: string, imPrestador?: string, cTribMun?: string, agora: Date, leiaute?: 'v101'|'nt009'|'nt009sn', ibscbs?: boolean }} ctx
 *   sem `leiaute`, vale o do momento (leiauteDoMomento). `ibscbs` força o
 *   grupo IBSCBS ligado ou desligado; sem ele, decide a data de competência
 *   (competenciaComIbscbs). Só os testes e a prova na homologação o passam:
 *   a função da Vercel nunca repassa este campo do pedido.
 * @returns {{ idDps: string, xml: string, leiaute: 'v101'|'nt009'|'nt009sn', ibscbs: boolean }}
 */
export function montarDps(pedido, ctx) {
  const amb = AMBIENTES[ctx.ambiente];
  if (!amb) throw new ErroPedido('ambiente', 'restrita ou producao');
  const leiaute = ctx.leiaute ?? leiauteDoMomento(ctx.ambiente, ctx.agora);
  if (!leiauteValido(leiaute)) throw new ErroPedido('leiaute', `${LEIAUTES.v101}, ${LEIAUTES.nt009} ou ${LEIAUTES.nt009sn}`);
  const simples = leiaute === LEIAUTES.nt009sn;
  // nt009sn é o nt009 com os dois campos do Simples: as mudanças do nt009 valem nele também.
  const nt009 = leiaute === LEIAUTES.nt009 || simples;
  const idDps = idDaDps(ctx.cnpjPrestador, pedido.numero);
  // A Sefin recusa emissão no futuro; meio minuto para trás cobre relógio adiantado.
  const emissao = new Date(ctx.agora.getTime() - 30_000);
  const dhEmi = dataHoraFortaleza(emissao);
  // Competência nunca depois da emissão (regra E0015).
  const hoje = dataFortaleza(emissao);
  const dCompet = pedido.competencia > hoje ? hoje : pedido.competencia;

  const t = pedido.tomador;
  const e = t.endereco;
  const im = digitos(ctx.imPrestador ?? '');
  // O v101 não tem o grupo no formato da NT 009: nunca leva, nem forçado.
  const ibscbs = nt009 && (typeof ctx.ibscbs === 'boolean' ? ctx.ibscbs : competenciaComIbscbs(dCompet));

  const xml =
    `<DPS xmlns="${NAMESPACE}" versao="${VERSAO_LEIAUTE}">` +
    `<infDPS Id="${idDps}">` +
    el('tpAmb', amb.tpAmb) +
    el('dhEmi', dhEmi) +
    el('verAplic', VER_APLIC) +
    el('serie', SERIE) +
    el('nDPS', String(pedido.numero)) +
    el('dCompet', dCompet) +
    el('tpEmit', '1') +
    (nt009 ? el('finNFSe', '0') : '') +
    el('cLocEmi', MUNICIPIO_EMISSOR) +
    '<prest>' +
    el('CNPJ', digitos(ctx.cnpjPrestador)) +
    el('IM', im) +
    '<regTrib>' +
    el('opSimpNac', REGIME.opSimpNac) +
    el('regApTribSN', REGIME.regApTribSN) +
    (simples ? el('regApIBSCBSSN', REGIME.regApIBSCBSSN) : '') +
    el('regEspTrib', REGIME.regEspTrib) +
    '</regTrib>' +
    '</prest>' +
    '<toma>' +
    el(t.tipo === 'cpf' ? 'CPF' : 'CNPJ', t.documento) +
    el('xNome', t.nome) +
    '<end>' +
    '<endNac>' +
    el('cMun', e.cMun) +
    el('CEP', e.cep) +
    '</endNac>' +
    el('xLgr', e.logradouro) +
    el('nro', e.numero) +
    el('xCpl', e.complemento) +
    el('xBairro', e.bairro) +
    '</end>' +
    el('email', t.email) +
    '</toma>' +
    (nt009 ? el('indDest', '0') : '') +
    '<serv>' +
    '<locPrest>' +
    el('cLocPrestacao', MUNICIPIO_EMISSOR) +
    '</locPrest>' +
    '<cServ>' +
    el('cTribNac', SERVICO.cTribNac) +
    el('cTribMun', /^\d{3}$/.test(ctx.cTribMun ?? '') ? ctx.cTribMun : SERVICO.cTribMun) +
    (nt009 ? '' : `<xDescServ>${esc(pedido.descricao)}</xDescServ>`) +
    el('cNBS', SERVICO.cNBS) +
    (simples ? el('cAtvSN', SERVICO.cAtvSN) : '') +
    (nt009 ? `<xDescServ>${esc(pedido.descricao)}</xDescServ>` : '') +
    '</cServ>' +
    '</serv>' +
    '<valores>' +
    '<vServPrest>' +
    el('vServ', centavosParaDecimal(pedido.valorCentavos)) +
    '</vServPrest>' +
    '<trib>' +
    '<tribMun>' +
    el('tribISSQN', '1') +
    el('tpRetISSQN', '1') +
    '</tribMun>' +
    '<totTrib>' +
    el('pTotTribSN', pedido.pTotTribSN) +
    '</totTrib>' +
    '</trib>' +
    '</valores>' +
    (ibscbs ? grupoIbscbs() : '') +
    '</infDPS>' +
    '</DPS>';

  return { idDps, xml, leiaute, ibscbs };
}
