// =============================================================================
// NFS-e Nacional — constantes fixas da emissão (nota fiscal, parte 2)
// =============================================================================
// A função api/nfse.js só fala com estes endereços. Não é um assinador
// genérico: o ambiente vem de NFSE_AMBIENTE (variável da Vercel) e escolhe a
// linha abaixo; nenhum endereço vem do pedido.
//
// Fontes: docs/RUNBOOK_nfse_nacional.md (endereços conferidos com o
// certificado em 2026-10-16) e o XSD v1.01 da NFS-e Nacional.
// =============================================================================

/** @typedef {'restrita' | 'producao'} Ambiente */

export const AMBIENTES = Object.freeze({
  restrita: Object.freeze({
    tpAmb: '2',
    sefin: 'https://sefin.producaorestrita.nfse.gov.br/SefinNacional',
    adn: 'https://adn.producaorestrita.nfse.gov.br',
  }),
  producao: Object.freeze({
    tpAmb: '1',
    sefin: 'https://sefin.nfse.gov.br/SefinNacional',
    adn: 'https://adn.nfse.gov.br',
  }),
});

/** Fortaleza (IBGE). Local de emissão e de prestação. */
export const MUNICIPIO_EMISSOR = '2304400';

/**
 * Item 1.05 da LC 116 e NBS 1.1103.22.00. Fortaleza só administra o item pelo
 * desdobramento municipal: sem cTribMun a Sefin recusa com E0312 (testado em
 * 2026-10-16 na produção restrita). Os dois desdobramentos têm alíquota de 5%:
 *   001 = "Licenciamento de programas de computador customizaveis"
 *   002 = "Licenciamento de programas de informatica nao-customizaveis"
 * O ConvoFlow é o mesmo software para todo cliente: 002.
 */
export const SERVICO = Object.freeze({
  cTribNac: '010501',
  cTribMun: '002',
  cNBS: '111032200',
  codigoMunicipalAliquota: '01.05.01.002',
});

/** Série da DPS reservada para o sistema (decisão do dono). */
export const SERIE = '00001';

/** Simples Nacional ME/EPP, tributos pelo SN, sem regime especial. */
export const REGIME = Object.freeze({ opSimpNac: '3', regApTribSN: '1', regEspTrib: '0' });

export const NAMESPACE = 'http://www.sped.fazenda.gov.br/nfse';
export const VERSAO_LEIAUTE = '1.01';

/**
 * Os dois leiautes da DPS (os dois com versao="1.01"; nenhum XML passa nos dois):
 *   v101   o de hoje em produção, XSD esquemas-xsd-v1.01-20260209.
 *   nt009  NT 009 Releases 1 e 2, XSD esquemas-xsd-producao-restrita-20261124:
 *          finNFSe (0) antes de cLocEmi, indDest (0) logo depois de toma e
 *          xDescServ depois de cNBS.
 * Cópias dos dois pacotes oficiais: src/lib/nfse/__fixtures__/xsd/.
 */
export const LEIAUTES = Object.freeze({ v101: 'v101', nt009: 'nt009' });

/**
 * Quando a PRODUÇÃO passa a usar o leiaute nt009 (horário de Brasília). Data
 * do calendário oficial da NFS-e Nacional para as Releases 1 e 2 da NT 009.
 * O Portal mudou a data? Troque só esta linha. A homologação (restrita) já usa
 * o nt009 sempre. Errar a data não para a emissão: na recusa por esquema
 * (E1235) a função tenta uma vez o outro leiaute e avisa o superadmin.
 */
export const VIRADA_DO_LEIAUTE_EM_PRODUCAO = '2026-12-07T00:00:00-03:00';

/** "Falha no esquema XML do DF-e": a Sefin recusou a estrutura, nenhuma nota saiu. */
export const ERRO_DE_ESQUEMA = 'E1235';
export const VER_APLIC = 'ConvoFlow 1.0';

/** Cancelamento por reembolso total: "2 - Serviço não prestado". */
export const CANCELAMENTO = Object.freeze({
  codigoEvento: '101101',
  xDesc: 'Cancelamento de NFS-e',
  cMotivo: '2',
  xMotivo: 'Serviço não prestado: assinatura reembolsada integralmente ao cliente.',
});

export function ambienteValido(valor) {
  return valor === 'restrita' || valor === 'producao';
}
