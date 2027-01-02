// =============================================================================
// As ações da função api/nfse.js (Sefin Nacional e ADN, endereços fixos)
// =============================================================================
// Recebe o I/O por parâmetro (cliente HTTP, certificado, relógio) para o
// Vitest simular a Sefin sem rede.
//
// Toda resposta de negócio sai com `resultado`:
//   emitida | encontrada | cancelada | ok       — deu certo
//   rejeitada                                   — a Sefin recusou (erros[] com código)
//   nao_encontrada                              — a DPS não virou nota
//   incerta                                     — timeout, 5xx ou resposta estranha:
//                                                 quem chamou NÃO sabe se a nota existe e
//                                                 tem de consultar a DPS antes de reenviar.
//
// A emissão devolve também `leiaute` (o da DPS que deu esta resposta) e, quando
// a primeira DPS foi recusada e mandada de novo no outro leiaute,
// `trocaDeLeiaute: { recusado, erros, motivo }`. Dois motivos trocam:
//   'esquema'  E1235 (falha no esquema XML);
//   'simples'  recusa por falta de regApIBSCBSSN ou cAtvSN (Release 4 da NT
//              009), quando a DPS foi sem eles: vai de novo no nt009sn, só
//              com a chave do Simples ligada.
// Para qual leiaute, decide outroLeiaute (dps.js). Na produção, no endereço
// antigo, a tentativa extra é sempre o v101, e um v101 recusado não troca.
// No máximo DOIS POSTs por chamada.
// =============================================================================

import { AMBIENTES, ERROS_DOS_CAMPOS_DO_SIMPLES, ERRO_DE_ESQUEMA, LEIAUTES, MUNICIPIO_EMISSOR, SERVICO, enderecoDaHomologacao } from './constantes.js';
import { assinar } from './assinatura.js';
import { ErroPedido, idDaDps, leiauteDoMomento, leiauteValido, montarDps, outroLeiaute, validarPedidoEmissao } from './dps.js';
import { montarPedidoCancelamento } from './evento.js';
import { ErroDeRede, gunzipBase64, gzipBase64 } from './sefin.js';

export const ACOES = ['emitir', 'consultar_dps', 'consultar_nfse', 'cancelar', 'parametros', 'parametros_producao', 'certificado'];

const RE_CHAVE = /^\d{50}$/;

/** Os erros da Sefin vêm em `erros[]` (emissão), `erro` objeto (consultas) ou `erro[]` (eventos). */
export function errosDaResposta(json) {
  const bruto = json?.erros ?? json?.erro ?? [];
  const lista = Array.isArray(bruto) ? bruto : [bruto];
  return lista.map((e) => ({
    codigo: String(e?.codigo ?? e?.Codigo ?? ''),
    descricao: String(e?.descricao ?? e?.Descricao ?? '').slice(0, 500),
    complemento: e?.complemento ? String(e.complemento).slice(0, 500) : undefined,
  }));
}

/** O arquivoXml da consulta de eventos: gzip+base64, ou só base64. */
function xmlDoArquivo(b64) {
  try {
    return gunzipBase64(b64);
  } catch {
    return Buffer.from(String(b64), 'base64').toString('utf8');
  }
}

function incerta(detalhe) {
  return { resultado: 'incerta', detalhe: String(detalhe).slice(0, 300) };
}

/** Chama e transforma falha de rede em `incerta`. */
async function chamar(http, metodo, url, corpo) {
  try {
    return { r: await http(metodo, url, corpo) };
  } catch (e) {
    if (e instanceof ErroDeRede) return { falha: incerta(`${e.motivo}: ${e.message}`) };
    throw e;
  }
}

/** Convênio de Fortaleza e alíquota do serviço no ADN dado (só GET). */
async function lerParametros(deps, adn) {
  const conv = await chamar(deps.http, 'GET', `${adn}/parametrizacao/${MUNICIPIO_EMISSOR}/convenio`);
  if (conv.falha) return conv.falha;
  if (conv.r.status !== 200 || !conv.r.json?.parametrosConvenio) return incerta(`convenio respondeu ${conv.r.status}`);
  const p = conv.r.json.parametrosConvenio;
  const aliq = await chamar(deps.http, 'GET', `${adn}/parametrizacao/${MUNICIPIO_EMISSOR}/${SERVICO.codigoMunicipalAliquota}/historicoaliquotas`);
  let aliquota = null;
  if (!aliq.falha && aliq.r.status === 200) {
    const hist = aliq.r.json?.aliquotas?.[SERVICO.codigoMunicipalAliquota];
    const vigente = Array.isArray(hist) ? hist.find((h) => !h.DtFim) ?? hist[hist.length - 1] : null;
    aliquota = vigente ? Number(vigente.Aliq) : null;
  }
  return {
    resultado: 'ok',
    aderenteEmissorNacional: Number(p.aderenteEmissorNacional) === 1,
    aderenteAmbienteNacional: Number(p.aderenteAmbienteNacional) === 1,
    // A documentação da API só lista os valores (0, 1, -1), sem dizer o que são:
    // vai como veio, para o aviso de mudança e para o cartão do Faturamento.
    situacaoEmissaoPadraoContribuintesRFB: Number.isInteger(p.situacaoEmissaoPadraoContribuintesRFB) ? p.situacaoEmissaoPadraoContribuintesRFB : null,
    aliquota,
  };
}

/** Algum erro é a recusa por esquema (E1235)? */
export function falhaDeEsquema(erros) {
  return (erros ?? []).some((e) => e.codigo === ERRO_DE_ESQUEMA);
}

/**
 * O texto das regras da Release 4 (Anexo VI v1.04.01, regras 313 e 449) ou o
 * nome dos campos. Os códigos ainda são "EXXX"; quando sair o Anexo I, eles
 * entram em ERROS_DOS_CAMPOS_DO_SIMPLES (constantes.js).
 */
const RE_CAMPOS_DO_SIMPLES =
  /regApIBSCBSSN|cAtvSN|regime de apura[cç][aã]o tribut[aá]ria pelo simples nacional para (o )?ibs|c[oó]digo da atividade do simples nacional/i;

/** Alguma recusa é pela falta (ou erro) de regApIBSCBSSN ou cAtvSN? */
export function falhaDosCamposDoSimples(erros) {
  return (erros ?? []).some(
    (e) => ERROS_DOS_CAMPOS_DO_SIMPLES.includes(e.codigo) || RE_CAMPOS_DO_SIMPLES.test(`${e.descricao ?? ''} ${e.complemento ?? ''}`),
  );
}

/** Por que trocar de leiaute depois desta recusa? null = não troca. */
export function motivoDaTroca(leiaute, erros) {
  if (falhaDeEsquema(erros)) return 'esquema';
  if (leiaute !== LEIAUTES.nt009sn && falhaDosCamposDoSimples(erros)) return 'simples';
  return null;
}

/** Monta no leiaute dado, assina e manda uma DPS. Toda resposta leva `leiaute`. */
async function enviarDps(p, deps, base, leiaute) {
  const { idDps, xml } = montarDps(p, { ambiente: deps.ambiente, cnpjPrestador: deps.cert.cnpj, imPrestador: deps.imPrestador, cTribMun: deps.cTribMun, agora: deps.agora(), leiaute });
  const assinado = assinar(xml, { tag: 'infDPS', id: idDps, keyPem: deps.cert.keyPem, certPem: deps.cert.certPem, c14n: deps.c14n });
  const envio = `<?xml version="1.0" encoding="UTF-8"?>${assinado}`;
  const { r, falha } = await chamar(deps.http, 'POST', `${base}/nfse`, { dpsXmlGZipB64: gzipBase64(envio) });
  if (falha) return { ...falha, idDps, leiaute };
  if ((r.status === 200 || r.status === 201) && r.json?.nfseXmlGZipB64 && r.json?.chaveAcesso) {
    return {
      resultado: 'emitida',
      idDps,
      leiaute,
      chaveAcesso: String(r.json.chaveAcesso),
      nfseXml: gunzipBase64(r.json.nfseXmlGZipB64),
      alertas: errosDaResposta({ erros: r.json.alertas ?? [] }),
    };
  }
  if (r.status === 400 || r.status === 422) {
    const erros = errosDaResposta(r.json);
    if (erros.length) return { resultado: 'rejeitada', idDps, leiaute, erros };
  }
  return { ...incerta(`POST /nfse respondeu ${r.status}`), idDps, leiaute };
}

async function buscarNfse(deps, base, chave) {
  const { r, falha } = await chamar(deps.http, 'GET', `${base}/nfse/${chave}`);
  if (falha) return falha;
  if (r.status === 200 && r.json?.nfseXmlGZipB64) {
    return { resultado: 'encontrada', chaveAcesso: chave, nfseXml: gunzipBase64(r.json.nfseXmlGZipB64) };
  }
  if (r.status === 404) return { resultado: 'nao_encontrada', erros: errosDaResposta(r.json) };
  return incerta(`GET /nfse respondeu ${r.status}`);
}

/**
 * @param {{ acao: string, [k: string]: any }} pedido
 * @param {{ ambiente: 'restrita'|'producao', cert: { keyPem: string, certPem: string, cnpj: string, validoAte: Date },
 *           http: Function, agora: () => Date, c14n?: 'inclusiva'|'exclusiva', imPrestador?: string, cTribMun?: string }} deps
 */
export async function executarAcao(pedido, deps) {
  // Função só de homologação (site de teste): nada de produção, nem leitura.
  // Toda chamada de rede passa por uma porta que só aceita a homologação.
  if (deps.soHomologacao) {
    if (deps.ambiente !== 'restrita' || pedido?.acao === 'parametros_producao') {
      return { resultado: 'incerta', detalhe: 'recusado: esta função só fala com a homologação da NFS-e' };
    }
    const http = deps.http;
    deps = {
      ...deps,
      http: (metodo, url, corpo) => {
        if (!enderecoDaHomologacao(url)) throw new Error('recusado: endereço fora da homologação da NFS-e');
        return http(metodo, url, corpo);
      },
    };
  }
  const amb = AMBIENTES[deps.ambiente];
  const base = amb.sefin;
  const acao = pedido?.acao;

  if (acao === 'certificado') {
    const ate = deps.cert.validoAte;
    return {
      resultado: 'ok',
      validoAte: ate.toISOString(),
      diasRestantes: Math.floor((ate.getTime() - deps.agora().getTime()) / 86_400_000),
    };
  }

  if (acao === 'parametros') return lerParametros(deps, amb.adn);

  // Só leitura, sempre no ADN de PRODUÇÃO, em qualquer ambiente: é como o
  // sistema, ainda no teste, descobre que Fortaleza ligou o Emissor Nacional.
  if (acao === 'parametros_producao') return lerParametros(deps, AMBIENTES.producao.adn);

  if (acao === 'emitir') {
    const p = validarPedidoEmissao(pedido);
    // O worker manda `leiaute` só quando a nota já gastou a tentativa extra
    // (fica no leiaute dela) e `trocarLeiaute: false` nesse caso.
    if (pedido.leiaute !== undefined && pedido.leiaute !== null && !leiauteValido(pedido.leiaute)) throw new ErroPedido('leiaute', 'v101, nt009 ou nt009sn');
    const primeiro = pedido.leiaute ?? leiauteDoMomento(deps.ambiente, deps.agora());
    const r1 = await enviarDps(p, deps, base, primeiro);
    // Recusa = nenhuma nota saiu desta DPS, então mandar o MESMO Id no outro
    // leiaute não duplica nada. Uma vez só, e só pelos dois motivos.
    if (r1.resultado !== 'rejeitada' || pedido.trocarLeiaute === false) return r1;
    const motivo = motivoDaTroca(primeiro, r1.erros);
    const segundo = motivo ? outroLeiaute(primeiro, { motivo, agora: deps.agora(), ambiente: deps.ambiente }) : null;
    if (!segundo) return r1;
    const r2 = await enviarDps(p, deps, base, segundo);
    return { ...r2, trocaDeLeiaute: { recusado: primeiro, erros: r1.erros, motivo } };
  }

  if (acao === 'consultar_dps') {
    if (!Number.isSafeInteger(pedido.numero) || pedido.numero < 1) throw new ErroPedido('numero', 'inteiro positivo');
    const idDps = idDaDps(deps.cert.cnpj, pedido.numero);
    let { r, falha } = await chamar(deps.http, 'GET', `${base}/dps/${idDps}`);
    // Desde a NT 009 a produção restrita só aceita o Id sem o prefixo "DPS" (42
    // algarismos) e recusa o antigo com E2400 "Identificador mal formado"
    // (medido em 2026-12-02; a produção ainda aceita o antigo). Só nessa recusa,
    // que nunca é um "não achei", repete uma vez no formato novo.
    if (!falha && r.status === 400 && errosDaResposta(r.json).some((e) => e.codigo === 'E2400')) {
      ({ r, falha } = await chamar(deps.http, 'GET', `${base}/dps/${idDps.slice(3)}`));
    }
    if (falha) return { ...falha, idDps };
    if (r.status === 200 && RE_CHAVE.test(String(r.json?.chaveAcesso ?? ''))) {
      return { ...(await buscarNfse(deps, base, String(r.json.chaveAcesso))), idDps };
    }
    if (r.status === 404) return { resultado: 'nao_encontrada', idDps, erros: errosDaResposta(r.json) };
    return { ...incerta(`GET /dps respondeu ${r.status}`), idDps };
  }

  if (acao === 'consultar_nfse') {
    const chave = String(pedido.chave ?? '');
    if (!RE_CHAVE.test(chave)) throw new ErroPedido('chave', '50 algarismos');
    return buscarNfse(deps, base, chave);
  }

  if (acao === 'cancelar') {
    const { idEvento, xml } = montarPedidoCancelamento({ chave: pedido.chave }, { ambiente: deps.ambiente, cnpjPrestador: deps.cert.cnpj, agora: deps.agora() });
    const assinado = assinar(xml, { tag: 'infPedReg', id: idEvento, keyPem: deps.cert.keyPem, certPem: deps.cert.certPem, c14n: deps.c14n });
    const envio = `<?xml version="1.0" encoding="UTF-8"?>${assinado}`;
    const { r, falha } = await chamar(deps.http, 'POST', `${base}/nfse/${pedido.chave}/eventos`, { pedidoRegistroEventoXmlGZipB64: gzipBase64(envio) });
    if (falha) return falha;
    if ((r.status === 200 || r.status === 201) && r.json?.eventoXmlGZipB64) {
      return { resultado: 'cancelada', eventoXml: gunzipBase64(r.json.eventoXmlGZipB64) };
    }
    const erros = errosDaResposta(r.json);
    // E0840 = a nota já tem o cancelamento. Repetir não é erro: devolve o evento que existe.
    if (erros.some((e) => e.codigo === 'E0840')) {
      const ev = await chamar(deps.http, 'GET', `${base}/nfse/${pedido.chave}/eventos/101101/1`);
      const arquivo = ev.r?.status === 200 ? ev.r.json?.eventos?.[0]?.arquivoXml : null;
      if (arquivo) return { resultado: 'cancelada', jaEstava: true, eventoXml: xmlDoArquivo(arquivo) };
      return { resultado: 'cancelada', jaEstava: true, eventoXml: null };
    }
    if (r.status >= 400 && r.status < 500 && erros.length) return { resultado: 'rejeitada', erros };
    return incerta(`POST /eventos respondeu ${r.status}`);
  }

  throw new ErroPedido('acao', `uma de ${ACOES.join(', ')}`);
}
