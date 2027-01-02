// =============================================================================
// NFS-e Nacional — constantes fixas da emissão (nota fiscal, parte 2)
// =============================================================================
// A função api/nfse.js só fala com estes endereços. Não é um assinador
// genérico: o ambiente vem de NFSE_AMBIENTE (variável da Vercel) e escolhe a
// linha abaixo; nenhum endereço vem do pedido.
//
// Fontes: docs/RUNBOOK_nfse_nacional.md (endereços conferidos com o
// certificado em 2026-10-16) e o XSD v1.01 da NFS-e Nacional.
//
// ENDEREÇOS ANTIGOS. Desde 08/12/2026 a produção tem dois endereços em
// paralelo (Portal, "Documentação Atual (Produção)", alterada em 18/12/2026):
//   Ambiente 1  sefin.nfse.gov.br/SefinNacional e adn.nfse.gov.br: só o
//               leiaute 1.01 (NT004+NT007), o nosso v101. É o que usamos.
//   Ambiente 2  sefin.nfse.gov.br/v2 e adn.nfse.gov.br/v2: só a versão 1.02
//               (NT 009). Ainda não usamos: a migração é outra entrega.
// O governo ainda não marcou a data de desligar o Ambiente 1.
// =============================================================================

/** @typedef {'restrita' | 'producao'} Ambiente */

export const AMBIENTES = Object.freeze({
  restrita: Object.freeze({
    tpAmb: '2',
    sefin: 'https://sefin.producaorestrita.nfse.gov.br/SefinNacional',
    adn: 'https://adn.producaorestrita.nfse.gov.br',
    // O endereço antigo da restrita aceitava o nt009 em 02/12/2026 (medido) e
    // a NT 009 chegou lá em 07/12; o estado de hoje não foi medido. Sem
    // leiaute conhecido, a tentativa extra alterna entre nt009 e v101.
    leiauteAceito: null,
  }),
  producao: Object.freeze({
    tpAmb: '1',
    sefin: 'https://sefin.nfse.gov.br/SefinNacional',
    adn: 'https://adn.nfse.gov.br',
    // Endereço antigo (Ambiente 1): só o leiaute 1.01 da NT004+NT007, o v101.
    // Os leiautes da NT 009 (nt009, nt009sn) são recusados aqui, e também no
    // v2, que exige versao="1.02". Por isso a tentativa extra da produção é
    // sempre o v101, e do v101 não há para onde ir. Muda junto com o endereço
    // na migração para o v2.
    leiauteAceito: 'v101',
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
  /**
   * Código da atividade no Simples (cAtvSN, Release 4 da NT 009): "09 -
   * Prestação de serviços sujeitos ao Fator R, Anexo III ou V". Anexo VIII
   * v1.02.00, aba "tabela geral", linhas 32 e 33 (item 01.05). O Anexo VI
   * v1.04.01 diz tamanho 2 ("09"); a NT 009 escreve "9". Conferir no XSD da
   * Release 4 antes de ligar LEIAUTE_DO_SIMPLES_LIGADO (runbook).
   */
  cAtvSN: '09',
});

/** Série da DPS reservada para o sistema (decisão do dono). */
export const SERIE = '00001';

/**
 * Simples Nacional ME/EPP, tributos pelo SN, sem regime especial.
 * regApIBSCBSSN (Release 4 da NT 009): 1 = IBS e CBS apurados pelo Simples
 * (decisão do dono, 2026-12-02, confirmada com o contador em 2026-12-23:
 * Simples puro, sem a opção híbrida). Se um dia a empresa
 * optar pelo regime regular do IBS e da CBS, troque SÓ esta linha para '3'
 * (ou '2': só a CBS pelo Simples). Com '3' o IBS e a CBS vão por fora e o
 * total da nota passa a ser o valor mais os dois tributos: ver o runbook antes.
 */
export const REGIME = Object.freeze({ opSimpNac: '3', regApTribSN: '1', regEspTrib: '0', regApIBSCBSSN: '1' });

/**
 * Grupo IBSCBS da DPS para o nosso serviço (item 01.05, NBS 1.1103.22.00).
 * Fontes (docs/RUNBOOK_nfse_nacional.md, "IBS e CBS"):
 *   CST 000 "Tributação integral" e cClassTrib 000001 "Situações tributadas
 *   integralmente pelo IBS e CBS.": Informe Técnico 2025.002 v1.71 e Anexo
 *   VIII v1.02.00 (linhas 32 e 33). cIndOp 100501 "Demais bens, em operações
 *   onerosas", local = domicílio do adquirente: Anexo VIII (mesmas linhas) e
 *   Anexo VII v1.03.00, linha 34. Nenhuma alíquota vai na DPS: a Sefin calcula.
 */
export const IBSCBS = Object.freeze({ CST: '000', cClassTrib: '000001', cIndOp: '100501' });

/**
 * A partir de qual DATA DE COMPETÊNCIA (dia de Brasília, AAAA-MM-DD) a DPS
 * leva o grupo IBSCBS. Para o Simples no item 1.05 a obrigação começa em
 * 01/03/2027: Ato Conjunto RFB/CGIBS nº 7/2026, que deu nova redação ao art.
 * 1º, § 1º, II, do Ato Conjunto nº 4/2026. Antes disso, nenhum grupo.
 */
export const VIRADA_DO_IBSCBS = '2027-03-01';

export const NAMESPACE = 'http://www.sped.fazenda.gov.br/nfse';
export const VERSAO_LEIAUTE = '1.01';

/**
 * Os leiautes da DPS (todos com versao="1.01"; nenhum XML passa em dois XSD):
 *   v101   o de hoje em produção, XSD esquemas-xsd-v1.01-20260209.
 *   nt009  NT 009 Releases 1 e 2, XSD esquemas-xsd-producao-restrita-20261124:
 *          finNFSe (0) antes de cLocEmi, indDest (0) logo depois de toma e
 *          xDescServ depois de cNBS.
 *   nt009sn nt009 + regApIBSCBSSN e cAtvSN (Release 4, ver abaixo).
 * Cópias dos pacotes oficiais: src/lib/nfse/__fixtures__/xsd/.
 */
export const LEIAUTES = Object.freeze({ v101: 'v101', nt009: 'nt009', nt009sn: 'nt009sn' });

/*
 * Terceiro leiaute, nt009sn: o nt009 mais os dois campos do Simples da Release
 * 4 da NT 009 (item 2.4), na posição do Anexo VI v1.04.01:
 *   regApIBSCBSSN  em prest/regTrib, entre regApTribSN e regEspTrib;
 *   cAtvSN         em serv/cServ, logo depois de cNBS.
 * O XSD da Release 4 ainda não saiu (2026-12-23): por isso o leiaute fica
 * PRONTO mas DESLIGADO. Desligado, a função nunca o usa, em data nenhuma: nem
 * como primeira escolha, nem na tentativa extra.
 */

/**
 * Liga o leiaute nt009sn. Só vire para true junto com a migração para os
 * endereços v2 (o nt009sn é NT 009: o endereço antigo da produção o recusa) e
 * depois de conferir o XSD oficial da Release 4 (runbook, "Release 4: quando o
 * XSD sair"). Ligado por engano na produção de hoje, cada nota toma uma recusa
 * e sai no v101 pela tentativa extra (leiauteAceito em AMBIENTES).
 */
export const LEIAUTE_DO_SIMPLES_LIGADO = false;

/**
 * Quando a PRODUÇÃO passa ao nt009sn, se ligado (horário de Brasília).
 * Calendário oficial (alterado em 18/12/2026): Release 4 entra na produção
 * restrita e na produção em 24/12/2026, nos endereços da versão 1.02 (v2).
 * Com a chave desligada (hoje) esta data não muda nada. Com a chave ligada,
 * a homologação usa o nt009sn sempre.
 */
export const VIRADA_DO_SIMPLES_EM_PRODUCAO = '2026-12-24T00:00:00-03:00';

/**
 * Códigos de recusa da Sefin para a falta de regApIBSCBSSN ou cAtvSN. O Anexo
 * VI ainda os traz como "EXXX": acrescente aqui quando o Anexo I da Release 4
 * sair. Até lá a recusa é reconhecida também pelo texto (acoes.js).
 */
export const ERROS_DOS_CAMPOS_DO_SIMPLES = Object.freeze([]);

/**
 * Quando a PRODUÇÃO passa a usar o leiaute nt009 (horário de Brasília).
 * Data DISTANTE de propósito (2026-12-23). Era 07/12/2026, mas a NT 009 entrou
 * na produção em 08/12/2026 em endereços NOVOS (v2), que só aceitam a versão
 * 1.02. O endereço que usamos (o antigo, AMBIENTES.producao) continua só com
 * o leiaute 1.01, o v101; o nt009 é recusado nos dois (no antigo pelo
 * esquema, no v2 pela versão "1.01"). Enquanto a produção chamar o endereço
 * antigo, esta data fica longe e a produção manda o v101 primeiro.
 * Na migração para o v2, a escolha do leiaute muda junto com o endereço.
 * A homologação (restrita) usa o nt009 sempre.
 */
export const VIRADA_DO_LEIAUTE_EM_PRODUCAO = '2099-12-31T00:00:00-03:00';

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

/** Endereço da homologação (produção restrita): a Sefin ou o ADN dela. */
export function enderecoDaHomologacao(url) {
  const u = String(url ?? '');
  return [AMBIENTES.restrita.sefin, AMBIENTES.restrita.adn].some((base) => u === base || u.startsWith(`${base}/`));
}

/**
 * Função publicada SÓ para a homologação (o site de teste da Revenda): a
 * montagem do teste grava NFSE_SO_HOMOLOGACAO=1 no próprio código (esbuild
 * --define) e também como variável. Na produção nenhuma das duas existe.
 */
export function soHomologacao(env) {
  return process.env.NFSE_SO_HOMOLOGACAO === '1' || env?.NFSE_SO_HOMOLOGACAO === '1';
}
