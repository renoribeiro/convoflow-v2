// =============================================================================
// nfse/worker-core.ts — a fila da nota fiscal (parte 2), sem Deno e sem rede
// =============================================================================
// Todo I/O entra por `Portas` (banco, função da Vercel, arquivos, e-mail,
// avisos, PDF, Stripe, IBGE): o Vitest simula timeout, E0014, reembolso e
// corrida sem tocar em nada real. Quem liga às peças de verdade é
// _shared/nfse/adaptadores.ts (nfse-worker e nfse-admin).
//
// REGRAS QUE ESTE ARQUIVO GARANTE
//   1. Número reservado ANTES de mandar (nfse_reservar_numero) e nunca
//      trocado: a cobrança fica com o mesmo Id de DPS para sempre.
//   2. Antes de cada envio, `verificar_antes_de_reenviar` vira true; só volta a
//      false com resposta certa (emitida ou recusa da Sefin). Com true, o
//      próximo ciclo CONSULTA a DPS (GET /dps/{id}) antes de mandar de novo.
//   3. E0014 (número já virou nota) também consulta e recupera a nota —
//      conferindo valor e tomador; se não bater, para e avisa.
//   4. Uma cobrança por vez: trava (travada_ate) tomada por UPDATE condicional.
//   5. Restrita só emite para as Contas de teste, e o e-mail vai só para o
//      endereço de teste. Produção só emite com o ambiente em produção nos DOIS
//      lugares e a chave "Emissão em produção liberada" ligada; os campos de
//      Fortaleza são só informação (decisão do dono, 2026-11-04).
//   6. Reembolso total dentro do prazo (dia 10 do mês seguinte) cancela;
//      fora do prazo ou parcial = cancelar_manual + aviso.
//   7. Leiaute da DPS: a função da Vercel escolhe pelo ambiente e pela data e,
//      na recusa por esquema (E1235) ou por falta dos campos do Simples da
//      Release 4 (regApIBSCBSSN e cAtvSN), pode tentar UMA vez o outro leiaute
//      (mesmo Id de DPS: recusa não gera nota). Na produção, no endereço
//      antigo, só o v101 passa: ele vai primeiro e um v101 recusado não troca
//      (desde 2026-12-23). A nota guarda o leiaute (leiaute_dps) e quando
//      gastou a troca (leiaute_trocado_em); depois disso fica no leiaute dela
//      e nunca troca de novo. Toda troca avisa o superadmin.
//   8. Cidade do tomador (NT 009, E0244 e E0245): antes de mandar, o CNPJ tem
//      de estar na mesma cidade na Receita (consulta de até 30 dias, senão
//      consulta de novo; se a consulta falhar, segue) e o CPF tem de ter a
//      cidade confirmada pela pessoa. Senão, e também na recusa do governo
//      por E0244/E0245, a nota PARA (sem tentar de novo sozinha), o Gerente e
//      o superadmin são avisados e a nota volta para a fila quando o Gerente
//      salva os dados de novo (gatilho do banco, 20261202000002). "Emitir de
//      novo" do superadmin manda sem a nossa conferência.
// =============================================================================

import {
  ambienteValido,
  avisoDeCertificado,
  cancelamentoForaDoPrazo,
  cobrancaDeCliente,
  cobrancaNoEscopo,
  decisaoDeCancelamento,
  dentroDoPrazoDeCancelamento,
  desacordoDaEmissao,
  diaEmFortaleza,
  dpsJaUsada,
  emissaoEmProducaoPermitida,
  HORAS_PARA_ALERTA_DE_ESPERA,
  mudancasDeFortaleza,
  percentualParaLeiaute,
  proximaTentativa,
  situacaoDoReembolso,
  TENTATIVAS_PARA_ALERTA,
  type Ambiente,
  type StatusCobranca,
  type StatusNota,
} from './regras.ts';
import { dataBr, descricaoDoServico, ultimoDiaDoPeriodo, type ItensDaFatura } from './descricao.ts';
import type { ClienteNfse, ErroSefin, RespostaNfse } from './cliente-vercel.ts';
import { valor } from './xml-leitura.ts';
import { emailDaNota, reais, VALIDADE_LINK_S } from './email.ts';
import { faltasNosDadosDaNota, fraseDasFaltas } from './revenda-nota.ts';
import {
  avisoAoGerente,
  avisoAoSuperadmin,
  CIDADE_DIFERENTE,
  conferirCidade,
  ESPERA_DA_NOTA_PARADA_DIAS,
  recusaPelaCidade,
  type CodigoDaParada,
  type EnderecoDaReceita,
  type FonteDaReceita,
  type NotaParadaPelaCidade,
  type ResultadoDaReceita,
} from './cidade-da-receita.ts';

// -----------------------------------------------------------------------------
// Linhas do banco
// -----------------------------------------------------------------------------

export interface Cobranca {
  id: string;
  tenant_id: string | null;
  stripe_invoice_id: string;
  amount_paid_cents: number;
  amount_refunded_cents: number;
  paid_at: string;
  period_start: string | null;
  period_end: string | null;
  nota_status: StatusCobranca;
  fatura_itens: ItensDaFatura | null;
  /**
   * Texto do serviço já pronto (fatura da Revenda: taxa da marca, Contas de
   * cliente cobradas e período). Ausente = o texto da Conta, das linhas da fatura.
   */
  descricao?: string | null;
}

export interface DadosFiscais {
  tenant_id: string;
  person_type: 'cpf' | 'cnpj';
  tax_id: string;
  legal_name: string;
  cep: string;
  street: string;
  number: string;
  complement: string | null;
  district: string;
  city: string;
  city_ibge_code: string | null;
  state: string;
  invoice_email: string;
  /** CPF: quando a pessoa confirmou que a cidade é a do cadastro dela na Receita. */
  cpf_cidade_confirmada_em?: string | null;
  /** CNPJ: a cidade na Receita, da última consulta (só o servidor grava). */
  receita_city_ibge_code?: string | null;
  receita_consultada_em?: string | null;
  receita_fonte?: FonteDaReceita | null;
  receita_endereco?: EnderecoDaReceita | null;
  /** A nota parada pela cidade, para a tela do Gerente (só o servidor grava). */
  nota_parada_pela_cidade?: NotaParadaPelaCidade | null;
}

export interface Nota {
  id: string;
  charge_id: string;
  tenant_id: string | null;
  ambiente: Ambiente;
  numero_dps: number;
  id_dps: string | null;
  status: StatusNota;
  chave_acesso: string | null;
  numero_nfse: string | null;
  valor_centavos: number | null;
  emitida_em: string | null;
  xml_path: string | null;
  pdf_path: string | null;
  email_enviado_em: string | null;
  email_tentativas: number;
  tentativas: number;
  proxima_tentativa_em: string | null;
  verificar_antes_de_reenviar: boolean;
  travada_ate: string | null;
  ultimo_erro_codigo?: string | null;
  ultimo_erro_mensagem?: string | null;
  email_resend_id?: string | null;
  /** Leiaute da última DPS mandada ('v101' | 'nt009'). */
  leiaute_dps?: string | null;
  /** Quando a nota gastou a única tentativa extra no outro leiaute (E1235). */
  leiaute_trocado_em?: string | null;
}

export interface Config {
  p_tot_trib_sn: number | string;
  ambiente_ativo: Ambiente;
  certificado_valido_ate: string | null;
  prefeitura_emissor_nacional: boolean | null;
  prefeitura_lida_em: string | null;
  diario_rodado_em: string | null;
  prefeitura_producao_emissor_nacional?: boolean | null;
  prefeitura_producao_lida_em?: string | null;
  prefeitura_producao_situacao_rfb?: number | null;
  /** A chave do dono. Só o RPC nfse_definir_emissao_producao muda. */
  emissao_producao_liberada: boolean;
}

// -----------------------------------------------------------------------------
// Portas
// -----------------------------------------------------------------------------

export interface PortaBanco {
  config(): Promise<Config>;
  atualizarConfig(patch: Partial<Config>): Promise<void>;
  /** Cobranças pagas (> 0) com nota_status na fila, mais antigas primeiro, com a nota do ambiente. */
  candidatas(ambiente: Ambiente, limite: number): Promise<Array<{ cobranca: Cobranca; nota: Nota | null }>>;
  cobranca(id: string): Promise<Cobranca | null>;
  dadosFiscais(tenantId: string): Promise<DadosFiscais | null>;
  /** Guarda a consulta do CNPJ na Receita (só se o documento ainda for o mesmo). */
  gravarConsultaDaReceita(tenantId: string, taxId: string, r: Extract<ResultadoDaReceita, { ok: true }>): Promise<void>;
  /** Marca (ou limpa, com null) a nota parada pela cidade na linha dos dados, para a tela do Gerente. */
  marcarNotaParada(tenantId: string, valor: NotaParadaPelaCidade | null): Promise<void>;
  reservarNota(chargeId: string, ambiente: Ambiente): Promise<Nota>;
  nota(id: string): Promise<Nota | null>;
  /** UPDATE condicional: true se pegou a trava (livre ou vencida). */
  travar(notaId: string, ate: Date, agora: Date): Promise<boolean>;
  atualizarNota(id: string, patch: Partial<Nota> & Record<string, unknown>): Promise<void>;
  atualizarCobranca(id: string, patch: Partial<Cobranca> & Record<string, unknown>): Promise<void>;
  /** Notas emitidas do ambiente cuja cobrança tem reembolso. */
  emitidasComReembolso(ambiente: Ambiente): Promise<Array<{ cobranca: Cobranca; nota: Nota }>>;
  /** Notas emitidas do ambiente sem e-mail mandado (e com menos de 3 tentativas). */
  semEmail(ambiente: Ambiente): Promise<Nota[]>;
  /** Cobranças de um estado (para a checagem diária). */
  cobrancasNoEstado(estados: StatusCobranca[]): Promise<Cobranca[]>;
  /** Pagas (> 0), antes de `ate`, sem nota no ambiente e sem estado final. */
  pagasSemTentativa(ambiente: Ambiente, ate: Date): Promise<Cobranca[]>;
  /** Na fila desde antes de `ate`. */
  paradas(ate: Date): Promise<Cobranca[]>;
  /**
   * Pagas (> 0), antes de `ate`, ainda sem estado final, de TODAS as Contas e em
   * qualquer ambiente. Só serve para avisar: nada daqui é emitido.
   */
  esperandoNota(ate: Date): Promise<Cobranca[]>;
  /**
   * A Conta é cliente de uma Revenda? (Só a fila das Contas.) Conta de Revenda
   * não paga ao ConvoFlow e nunca recebe nota dele: a nota sai para a Revenda.
   */
  contaDeRevenda?(tenantId: string): Promise<boolean>;
}

export interface PortaArquivos {
  salvar(caminho: string, conteudo: Uint8Array | string, tipo: 'application/pdf' | 'application/xml'): Promise<void>;
  urlAssinada(caminho: string, segundos: number): Promise<string>;
  baixar(caminho: string): Promise<Uint8Array | null>;
}

export interface PortaEmail {
  /** Devolve o id do e-mail no provedor (Resend), quando houver. */
  enviar(m: { para: string[]; assunto: string; html: string; anexos?: Array<{ nome: string; base64: string }> }): Promise<string | null>;
}

export interface PortaAvisos {
  /** Sino + e-mail aos superadmins, uma vez por `chave`. Devolve true se avisou agora. `emails` são endereços a mais. */
  superadmin(chave: string, titulo: string, mensagem: string, opts?: { emails?: string[] }): Promise<boolean>;
  /** Sino dos Gerentes ativos da Conta, uma vez por `chave`, com o link da Assinatura. */
  gerente(tenantId: string, chave: string, titulo: string, mensagem: string): Promise<boolean>;
}

export interface Portas {
  ambiente: Ambiente;
  contasTeste: string[];
  emailTeste: string | null;
  /** Quem recebe também o aviso de mudança nos campos de Fortaleza (secret NFSE_EMAIL_AVISOS). */
  emailAvisos?: string | null;
  agora: () => Date;
  banco: PortaBanco;
  nfse: ClienteNfse;
  arquivos: PortaArquivos;
  email: PortaEmail;
  avisos: PortaAvisos;
  gerarPdf: (xml: string, opts: { cancelada: boolean; municipioTomador: string | null }) => Promise<Uint8Array>;
  itensDaFatura: (invoiceId: string) => Promise<ItensDaFatura>;
  codigoIbge: (cidade: string, uf: string) => Promise<string | null>;
  /** A cidade do CNPJ na Receita (BrasilAPI, depois Minha Receita). */
  consultarCnpj: (cnpj: string) => Promise<ResultadoDaReceita>;
  log: (msg: string, ctx?: Record<string, unknown>) => void;
  /** De quem é a fila: as cobranças das Contas (padrão) ou as faturas das Revendas. */
  origem?: 'conta' | 'revenda';
  /**
   * Projeto que só pode usar a homologação (todo projeto que não é o da
   * produção): a leitura diária de Fortaleza em PRODUÇÃO não é feita.
   */
  soHomologacao?: boolean;
}

export type Resultado =
  | 'aguardando_dados'
  | 'fora_do_escopo'
  | 'ocupada'
  | 'ja_finalizada'
  | 'emitida'
  | 'recuperada'
  | 'erro'
  | 'incerta'
  | 'sem_nota'
  | 'nao_liberada'
  | 'ambiente_nao_confirmado'
  | 'certificado_vencido';

const TRAVA_MS = 10 * 60_000;

/** Como cada campo de Fortaleza aparece no aviso. */
const NOME_DO_CAMPO_DE_FORTALEZA = {
  aderenteEmissorNacional: 'Emissor Nacional (aderenteEmissorNacional)',
  situacaoEmissaoPadraoContribuintesRFB: 'Emissão padrão da Receita (situacaoEmissaoPadraoContribuintesRFB)',
} as const;

// -----------------------------------------------------------------------------
// Ajudantes
// -----------------------------------------------------------------------------

function base64DeBytes(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function caminho(n: Pick<Nota, 'ambiente' | 'tenant_id'>, chave: string, sufixo: string): string {
  return `${n.ambiente}/${n.tenant_id ?? 'sem-conta'}/${chave}${sufixo}`;
}

function textoDosErros(erros: ErroSefin[] | undefined): { codigo: string; mensagem: string } {
  const lista = erros ?? [];
  return {
    codigo: lista.map((e) => e.codigo).filter(Boolean).join(',') || 'SEM_CODIGO',
    mensagem: lista.map((e) => `${e.codigo}: ${e.descricao}`).join(' | ').slice(0, 1000) || 'recusa sem descrição',
  };
}

function centavosDoXml(xml: string): number | null {
  const v = valor(xml, 'infDPS', 'valores', 'vServPrest', 'vServ');
  if (!v || !/^\d+(\.\d{1,2})?$/.test(v)) return null;
  const [i, d = ''] = v.split('.');
  return Number(i) * 100 + Number((d + '00').slice(0, 2));
}

function documentoDoTomadorNoXml(xml: string): string | null {
  return valor(xml, 'infDPS', 'toma', 'CPF') ?? valor(xml, 'infDPS', 'toma', 'CNPJ');
}

// -----------------------------------------------------------------------------
// Concluir: guardar XML e PDF, marcar emitida, mandar e-mail
// -----------------------------------------------------------------------------

async function concluirEmissao(p: Portas, nota: Nota, cobranca: Cobranca, r: { chaveAcesso: string; nfseXml: string; alertas?: ErroSefin[] }, municipioTomador: string | null): Promise<void> {
  const xmlPath = caminho(nota, r.chaveAcesso, '.xml');
  const pdfPath = caminho(nota, r.chaveAcesso, '.pdf');
  await p.arquivos.salvar(xmlPath, r.nfseXml, 'application/xml');
  let pdfOk = true;
  try {
    await p.arquivos.salvar(pdfPath, await p.gerarPdf(r.nfseXml, { cancelada: false, municipioTomador }), 'application/pdf');
  } catch (e) {
    pdfOk = false;
    p.log('nfse: PDF falhou (a nota está emitida; o PDF é refeito no próximo ciclo)', { nota: nota.id, erro: (e as Error).message });
  }
  const dhProc = valor(r.nfseXml, 'infNFSe', 'dhProc');
  await p.banco.atualizarNota(nota.id, {
    status: 'emitida',
    chave_acesso: r.chaveAcesso,
    numero_nfse: valor(r.nfseXml, 'infNFSe', 'nNFSe'),
    emitida_em: dhProc ? new Date(dhProc).toISOString() : p.agora().toISOString(),
    xml_path: xmlPath,
    pdf_path: pdfOk ? pdfPath : null,
    verificar_antes_de_reenviar: false,
    proxima_tentativa_em: null,
    travada_ate: null,
    ultimo_erro_codigo: null,
    ultimo_erro_mensagem: null,
    alertas_sefin: r.alertas?.length ? r.alertas : null,
    updated_at: p.agora().toISOString(),
  });
  await p.banco.atualizarCobranca(cobranca.id, { nota_status: 'emitida' });
  const atual = await p.banco.nota(nota.id);
  if (atual) await enviarEmail(p, atual, cobranca);
}

/** Manda o e-mail da nota (PDF anexo + link). Falha não desfaz nada: o ciclo tenta de novo até 3 vezes. */
export async function enviarEmail(p: Portas, nota: Nota, cobranca?: Cobranca | null): Promise<boolean> {
  if (nota.email_enviado_em || nota.status !== 'emitida' || !nota.pdf_path || !nota.tenant_id) return false;
  const c = cobranca ?? (await p.banco.cobranca(nota.charge_id));
  const dados = await p.banco.dadosFiscais(nota.tenant_id);
  if (!c || !dados) return false;
  const teste = p.ambiente === 'restrita';
  const para = teste ? (p.emailTeste ? [p.emailTeste] : []) : [dados.invoice_email];
  if (!para.length) {
    p.log('nfse: restrita sem NFSE_EMAIL_TESTE, e-mail não enviado', { nota: nota.id });
    return false;
  }
  try {
    const link = await p.arquivos.urlAssinada(nota.pdf_path, VALIDADE_LINK_S);
    const pdfB64 = await baixarBase64(p, nota.pdf_path);
    const m = emailDaNota({
      nome: dados.legal_name,
      numeroNota: nota.numero_nfse ?? '',
      valorCentavos: Number(nota.valor_centavos ?? c.amount_paid_cents),
      periodo: c.period_start && c.period_end ? `${dataBr(c.period_start)} a ${ultimoDiaDoPeriodo(c.period_end)}` : null,
      link,
      teste,
    });
    const idEmail = await p.email.enviar({
      para,
      assunto: m.assunto,
      html: m.html,
      anexos: pdfB64 ? [{ nome: `nota-fiscal-${nota.numero_nfse ?? nota.numero_dps}.pdf`, base64: pdfB64 }] : undefined,
    });
    await p.banco.atualizarNota(nota.id, {
      email_enviado_em: p.agora().toISOString(),
      email_tentativas: nota.email_tentativas + 1,
      ...(idEmail ? { email_resend_id: idEmail } : {}),
    });
    return true;
  } catch (e) {
    await p.banco.atualizarNota(nota.id, { email_tentativas: nota.email_tentativas + 1 });
    p.log('nfse: e-mail falhou', { nota: nota.id, erro: (e as Error).message });
    if (nota.email_tentativas + 1 >= 3) {
      await p.avisos.superadmin(`email:${nota.id}`, 'Email da nota fiscal não saiu', `A nota ${nota.numero_nfse ?? ''} foi emitida, mas o e-mail ao cliente falhou 3 vezes. Baixe o PDF em Faturamento e mande à mão.`);
    }
    return false;
  }
}

async function baixarBase64(p: Portas, caminhoPdf: string): Promise<string | null> {
  const bytes = await p.arquivos.baixar(caminhoPdf);
  return bytes ? base64DeBytes(bytes) : null;
}

// -----------------------------------------------------------------------------
// Uma cobrança
// -----------------------------------------------------------------------------

/** `nota.tentativas` já conta o envio que falhou. */
async function marcarErro(p: Portas, nota: Nota, cobranca: Cobranca, codigo: string, mensagem: string, opts: { verificar: boolean }): Promise<void> {
  const agora = p.agora();
  const tentativas = nota.tentativas;
  await p.banco.atualizarNota(nota.id, {
    status: 'erro',
    ultimo_erro_codigo: codigo.slice(0, 200),
    ultimo_erro_mensagem: mensagem.slice(0, 1000),
    verificar_antes_de_reenviar: opts.verificar,
    proxima_tentativa_em: proximaTentativa(Math.max(1, tentativas), agora).toISOString(),
    travada_ate: null,
    updated_at: agora.toISOString(),
  });
  await p.banco.atualizarCobranca(cobranca.id, { nota_status: 'erro' });
  if (tentativas >= TENTATIVAS_PARA_ALERTA) {
    await p.avisos.superadmin(
      `erro:${nota.id}:${codigo}`,
      'Nota fiscal com erro',
      `A cobrança de ${dataBr(cobranca.paid_at)} não virou nota depois de ${tentativas} tentativas. Erro ${codigo}: ${mensagem.slice(0, 300)}. Veja em Faturamento › Cobranças.`,
    );
  }
}

async function pararSemTentar(p: Portas, cobranca: Cobranca, nota: Nota | null, codigo: string, mensagem: string): Promise<void> {
  // Dado que só uma pessoa conserta (sem Conta, sem dados fiscais): avisa já.
  if (nota) {
    await p.banco.atualizarNota(nota.id, {
      status: 'erro',
      ultimo_erro_codigo: codigo,
      ultimo_erro_mensagem: mensagem,
      proxima_tentativa_em: new Date(p.agora().getTime() + 6 * 3600_000).toISOString(),
      travada_ate: null,
    });
  }
  await p.banco.atualizarCobranca(cobranca.id, { nota_status: 'erro' });
  await p.avisos.superadmin(`dados:${cobranca.id}:${codigo}`, 'Nota fiscal parada por falta de dados', `${mensagem} Cobrança de ${dataBr(cobranca.paid_at)}.`);
}

/**
 * Nota parada pela cidade do tomador (nossa conferência ou E0244/E0245 do
 * governo). Não tenta de novo sozinha: espera o Gerente corrigir os dados (o
 * gatilho do banco põe a nota de volta na fila quando ele salva). Avisa o
 * Gerente (sino e Assinatura) e o superadmin, uma vez por nota e código.
 */
async function pararPelaCidade(
  p: Portas,
  nota: Nota,
  cobranca: Cobranca,
  dados: DadosFiscais,
  codigo: CodigoDaParada,
  mensagem: string,
  extra: { cpfSemConfirmacao?: boolean; cidadeNaReceita?: string | null } = {},
): Promise<void> {
  const agora = p.agora();
  await p.banco.atualizarNota(nota.id, {
    status: 'erro',
    ultimo_erro_codigo: codigo,
    ultimo_erro_mensagem: mensagem.slice(0, 1000),
    verificar_antes_de_reenviar: false,
    proxima_tentativa_em: new Date(agora.getTime() + ESPERA_DA_NOTA_PARADA_DIAS * 86_400_000).toISOString(),
    travada_ate: null,
    updated_at: agora.toISOString(),
  });
  await p.banco.atualizarCobranca(cobranca.id, { nota_status: 'erro' });
  await p.banco.marcarNotaParada(dados.tenant_id, {
    codigo,
    pagamento: diaEmFortaleza(new Date(cobranca.paid_at)),
    em: agora.toISOString(),
    ...(extra.cpfSemConfirmacao ? { motivo: 'cpf_sem_confirmacao' as const } : {}),
  });
  const dataPagamento = dataBr(cobranca.paid_at);
  const g = avisoAoGerente({ tipo: dados.person_type, dataPagamento, cpfSemConfirmacao: extra.cpfSemConfirmacao });
  await p.avisos.gerente(dados.tenant_id, `cidade:gerente:${nota.id}:${codigo}`, g.titulo, g.mensagem);
  const s = avisoAoSuperadmin({ codigo, tipo: dados.person_type, dataPagamento, ...extra });
  await p.avisos.superadmin(`cidade:${nota.id}:${codigo}`, s.titulo, s.mensagem);
}

/** Recupera a nota de uma DPS que já existe (timeout anterior ou E0014). */
async function recuperar(p: Portas, nota: Nota, cobranca: Cobranca, dados: DadosFiscais | null, municipioTomador: string | null): Promise<Resultado | null> {
  const r = await p.nfse.chamar('consultar_dps', { numero: nota.numero_dps });
  if (r.idDps && r.idDps !== nota.id_dps) await p.banco.atualizarNota(nota.id, { id_dps: r.idDps });
  if (r.resultado === 'encontrada' && r.chaveAcesso && r.nfseXml) {
    const valorXml = centavosDoXml(r.nfseXml);
    const docXml = documentoDoTomadorNoXml(r.nfseXml);
    const esperadoValor = nota.valor_centavos ?? cobranca.amount_paid_cents;
    if (valorXml !== esperadoValor || (dados && docXml && docXml !== dados.tax_id)) {
      await p.banco.atualizarNota(nota.id, {
        status: 'erro',
        ultimo_erro_codigo: 'DPS_DE_OUTRA_NOTA',
        ultimo_erro_mensagem: 'A DPS com este número já virou uma nota com outro valor ou tomador. Nada foi reenviado.',
        verificar_antes_de_reenviar: true,
        proxima_tentativa_em: null,
        travada_ate: null,
      });
      await p.banco.atualizarCobranca(cobranca.id, { nota_status: 'erro' });
      await p.avisos.superadmin(`outra:${nota.id}`, 'Número de DPS já usado por outra nota', `A cobrança de ${dataBr(cobranca.paid_at)} reservou um número que já virou nota com outro valor ou tomador. A emissão parou: confira o runbook antes de mexer.`);
      return 'erro';
    }
    await concluirEmissao(p, nota, cobranca, { chaveAcesso: r.chaveAcesso, nfseXml: r.nfseXml }, municipioTomador);
    return 'recuperada';
  }
  if (r.resultado === 'nao_encontrada') {
    await p.banco.atualizarNota(nota.id, { verificar_antes_de_reenviar: false });
    return null; // pode mandar
  }
  if (r.resultado === 'certificado_vencido') return marcarCertificadoVencido(p, nota, cobranca);
  await marcarErro(p, nota, cobranca, 'CONSULTA_INCERTA', r.detalhe ?? 'consulta da DPS sem resposta', { verificar: true });
  return 'incerta';
}

async function marcarCertificadoVencido(p: Portas, nota: Nota, cobranca: Cobranca): Promise<Resultado> {
  await p.banco.atualizarNota(nota.id, { status: 'certificado_vencido', travada_ate: null });
  await p.banco.atualizarCobranca(cobranca.id, { nota_status: 'certificado_vencido' });
  await p.avisos.superadmin(`cert:vencido:${diaEmFortaleza(p.agora())}`, 'Certificado digital vencido', 'O certificado A1 da empresa venceu e nenhuma nota sai até ele ser trocado na Vercel (NFSE_CERT_PFX_B64 e NFSE_CERT_SENHA).');
  return 'certificado_vencido';
}

const NOME_DO_LEIAUTE: Record<string, string> = {
  v101: 'v101 (leiaute 1.01, XSD de 09/02/2026)',
  nt009: 'nt009 (NT 009 com versao 1.01)',
  nt009sn: 'nt009sn (NT 009 com os campos do Simples da Release 4)',
};

/** Onde ler sobre os leiautes; vai no fim de todo aviso de troca. */
const VER_RUNBOOK = 'Veja docs/RUNBOOK_nfse_nacional.md, "Os leiautes da DPS".';

/**
 * A Sefin recusou a primeira DPS e a função mandou de novo no outro leiaute,
 * por um de dois motivos: esquema (E1235) ou simples (faltaram regApIBSCBSSN
 * e cAtvSN; só troca com a chave do Simples ligada). O aviso diz o que se
 * sabe e não adivinha a causa (desde 2026-12-23):
 *   produção     o endereço antigo só aceita o v101 (a função manda o v101
 *                primeiro e a tentativa extra é sempre ele). Se outro leiaute
 *                foi primeiro, foi uma constante que mandou, e é ela que volta.
 *   homologação  o endereço da restrita aceitou um leiaute e recusou o outro;
 *                o estado dele não é medido.
 * Registra no log qual foi aceito e avisa o superadmin.
 */
async function avisarTrocaDeLeiaute(p: Portas, nota: Nota, cobranca: Cobranca, r: RespostaNfse): Promise<void> {
  const recusado = r.trocaDeLeiaute!.recusado;
  const motivo = r.trocaDeLeiaute!.motivo === 'simples' ? 'simples' : 'esquema';
  const enviado = r.leiaute ?? '?';
  const nome = (l: string) => NOME_DO_LEIAUTE[l] ?? l;
  const producao = p.ambiente === 'producao';
  const ambiente = producao ? 'produção' : 'homologação (produção restrita)';
  p.log('nfse: troca de leiaute', { nota: nota.id, ambiente: p.ambiente, recusado, enviado, motivo, resultado: r.resultado });
  const porque =
    motivo === 'simples'
      ? `por falta dos campos do Simples (regApIBSCBSSN e cAtvSN, Release 4 da NT 009; ${textoDosErros(r.trocaDeLeiaute!.erros).codigo})`
      : 'com E1235 (falha no esquema)';
  if (r.resultado === 'emitida') {
    const leitura =
      producao && enviado === 'v101'
        ? `O endereço que a produção usa (o antigo, Sefin Nacional v1.01) só aceita o v101. O ${recusado} foi primeiro porque uma constante de api/_lib/nfse/constantes.js mandou: LEIAUTE_DO_SIMPLES_LIGADO ligada ou VIRADA_DO_LEIAUTE_EM_PRODUCAO com data já passada. Volte a constante: os leiautes da NT 009 só servem nos endereços v2, que o sistema ainda não usa. Até lá, cada nota gasta uma recusa.`
        : `O endereço da ${producao ? 'produção' : 'homologação'} aceitou o ${enviado} e recusou o ${recusado}. As próximas notas continuam tentando primeiro o ${recusado} (leiauteDoMomento, api/_lib/nfse/dps.js) e gastam uma recusa cada.`;
    // Uma vez por dia e leiaute: se toda nota troca, um aviso basta.
    await p.avisos.superadmin(
      `leiaute:aceito:${p.ambiente}:${enviado}:${diaEmFortaleza(p.agora())}`,
      'Nota fiscal saiu no outro leiaute',
      `Em ${ambiente}, a Sefin recusou a DPS no leiaute ${nome(recusado)} ${porque} e aceitou no leiaute ${nome(enviado)}. A nota da cobrança de ${dataBr(cobranca.paid_at)} saiu. ${leitura} ${VER_RUNBOOK}`,
    );
    return;
  }
  const resposta = r.resultado === 'rejeitada' ? `também foi recusada (${textoDosErros(r.erros).codigo})` : 'ficou sem resposta certa (a próxima rodada consulta a DPS antes de reenviar)';
  const leitura =
    producao && enviado === 'v101' && r.resultado === 'rejeitada'
      ? ' O endereço antigo da produção só aceita o v101: se o v101 também foi recusado por esquema (E1235), o governo mudou ou desligou esse endereço, e a nota só sai com a migração para os endereços v2.'
      : '';
  await p.avisos.superadmin(
    `leiaute:falhou:${nota.id}`,
    'Nota fiscal recusada no leiaute',
    `Em ${ambiente}, a Sefin recusou a DPS da cobrança de ${dataBr(cobranca.paid_at)} no leiaute ${nome(recusado)} ${porque}, e a tentativa no leiaute ${nome(enviado)} ${resposta}.${leitura} Esta nota não troca mais de leiaute sozinha: fica no ${enviado}. ${VER_RUNBOOK}`,
  );
}

/** Município do tomador por extenso ("Cidade / UF") para o PDF. */
function municipioDoTomador(d: DadosFiscais | null): string | null {
  return d ? `${d.city} / ${d.state}` : null;
}

/**
 * Processa uma cobrança: reserva o número, consulta se preciso, emite e
 * conclui. Idempotente: chamar duas vezes nunca gera duas notas.
 */
export async function processarCobranca(p: Portas, cobrancaId: string, opts: { semConferirCidade?: boolean } = {}): Promise<Resultado> {
  const cobranca = await p.banco.cobranca(cobrancaId);
  if (!cobranca) return 'fora_do_escopo';
  if (!cobrancaNoEscopo(p.ambiente, cobranca.tenant_id, p.contasTeste) || cobranca.amount_paid_cents <= 0) return 'fora_do_escopo';
  if (['emitida', 'cancelada', 'cancelar_manual', 'sem_nota'].includes(cobranca.nota_status)) return 'ja_finalizada';

  // Conta de cliente de uma Revenda: não paga ao ConvoFlow e nunca recebe nota
  // dele (a nota sai para a Revenda). Conta sem Revenda: segue como sempre.
  if (p.origem !== 'revenda' && cobranca.tenant_id && p.banco.contaDeRevenda && (await p.banco.contaDeRevenda(cobranca.tenant_id))) {
    await p.banco.atualizarCobranca(cobranca.id, { nota_status: 'sem_nota' });
    p.log('nfse: cobrança de Conta de Revenda, sem nota do ConvoFlow', { cobranca: cobranca.id });
    return 'sem_nota';
  }

  const reembolso = situacaoDoReembolso(cobranca.amount_paid_cents, cobranca.amount_refunded_cents);
  if (reembolso === 'total') {
    // Devolvida inteira antes de virar nota: não há serviço a declarar.
    await p.banco.atualizarCobranca(cobranca.id, { nota_status: 'sem_nota' });
    return 'sem_nota';
  }

  // Fatura da Revenda: os dados fiscais são conferidos ANTES de reservar o
  // número. Faltando algo, a nota espera (sem número e sem erro), o Superadmin
  // é avisado uma vez e o painel mostra o que falta. Sai no ciclo seguinte ao
  // preenchimento.
  if (p.origem === 'revenda') {
    const faltas = faltasNosDadosDaNota(cobranca.tenant_id ? await p.banco.dadosFiscais(cobranca.tenant_id) : null);
    if (faltas.length) {
      await p.banco.atualizarCobranca(cobranca.id, { nota_status: 'aguardando_dados', nota_faltas: faltas });
      await p.avisos.superadmin(
        `revenda-dados:${cobranca.id}`,
        'Nota fiscal da Revenda esperando os dados fiscais',
        `A fatura da Revenda paga em ${dataBr(cobranca.paid_at)} (${reais(cobranca.amount_paid_cents)}) ainda não virou nota. ${fraseDasFaltas(faltas)} Nada falhou: a nota sai sozinha depois que os dados forem preenchidos em Administração, Marcas, Cobrança, ou no painel da Revenda, aba Pagamento.`,
      );
      return 'aguardando_dados';
    }
  }

  // Antes de reservar o número: sem liberação, a cobrança não gasta número.
  if (p.ambiente === 'producao') {
    const parada = await conferirLiberacao(p);
    if (parada) return parada;
  }

  const nota = await p.banco.reservarNota(cobranca.id, p.ambiente);
  const agora = p.agora();
  if (!(await p.banco.travar(nota.id, new Date(agora.getTime() + TRAVA_MS), agora))) return 'ocupada';

  if (nota.status === 'emitida' || nota.status === 'cancelada' || nota.status === 'cancelar_manual') {
    await p.banco.atualizarCobranca(cobranca.id, { nota_status: nota.status });
    await p.banco.atualizarNota(nota.id, { travada_ate: null });
    return 'ja_finalizada';
  }

  if (reembolso === 'parcial') {
    await pararSemTentar(p, cobranca, nota, 'REEMBOLSO_PARCIAL', 'A cobrança teve reembolso parcial antes de virar nota. Trate à mão.');
    return 'erro';
  }
  if (!cobranca.tenant_id) {
    await pararSemTentar(p, cobranca, nota, 'SEM_CONTA', 'Cobrança sem Conta identificada: não há tomador para a nota.');
    return 'erro';
  }
  const dados = await p.banco.dadosFiscais(cobranca.tenant_id);
  if (!dados) {
    await pararSemTentar(p, cobranca, nota, 'SEM_DADOS_FISCAIS', 'A Conta não tem os dados para a nota fiscal (CPF ou CNPJ e endereço).');
    return 'erro';
  }
  const municipioTomador = municipioDoTomador(dados);

  const config = await p.banco.config();

  // Envio anterior sem resposta certa: consulta antes de mandar de novo.
  if (nota.verificar_antes_de_reenviar) {
    const r = await recuperar(p, nota, cobranca, dados, municipioTomador);
    if (r) return r;
  }

  const cMun = dados.city_ibge_code ?? (await p.codigoIbge(dados.city, dados.state));
  if (!cMun) {
    await pararSemTentar(p, cobranca, nota, 'SEM_CODIGO_IBGE', `Não achei o código IBGE de ${dados.city} / ${dados.state}.`);
    return 'erro';
  }

  // A cidade do tomador tem de ser a do cadastro na Receita (regra 8).
  if (!opts.semConferirCidade) {
    const d = await conferirCidade(dados, cMun, agora, p.consultarCnpj);
    const consulta = d.seguir ? d.consulta : d.motivo === 'cnpj_em_outra_cidade' ? d.consulta : undefined;
    if (consulta) await p.banco.gravarConsultaDaReceita(dados.tenant_id, dados.tax_id, consulta);
    if (d.seguir && d.semConferencia) p.log('nfse: Receita sem resposta, a nota segue sem conferir a cidade', { nota: nota.id });
    if (!d.seguir) {
      if (d.motivo === 'cpf_sem_confirmacao') {
        await pararPelaCidade(p, nota, cobranca, dados, CIDADE_DIFERENTE, 'O CPF ainda não teve a cidade confirmada pelo cliente (cadastro na Receita). Nada foi mandado ao governo.', { cpfSemConfirmacao: true });
      } else {
        await pararPelaCidade(
          p,
          nota,
          cobranca,
          dados,
          CIDADE_DIFERENTE,
          `A cidade do endereço não é a do cadastro do CNPJ na Receita${d.cidadeNaReceita ? ` (${d.cidadeNaReceita})` : ''}. Nada foi mandado ao governo.`,
          { cidadeNaReceita: d.cidadeNaReceita },
        );
      }
      return 'erro';
    }
  }

  // Fatura da Revenda: o texto já vem pronto. Cobrança de Conta: das linhas da fatura, como sempre.
  let descricao = cobranca.descricao ?? null;
  if (!descricao) {
    let itens = cobranca.fatura_itens;
    if (!itens) {
      try {
        itens = await p.itensDaFatura(cobranca.stripe_invoice_id);
        await p.banco.atualizarCobranca(cobranca.id, { fatura_itens: itens });
      } catch (e) {
        await p.banco.atualizarNota(nota.id, { tentativas: nota.tentativas + 1 });
        await marcarErro(p, { ...nota, tentativas: nota.tentativas + 1 }, cobranca, 'STRIPE', `Não consegui ler a fatura no Stripe: ${(e as Error).message}`, { verificar: false });
        return 'erro';
      }
    }
    descricao = descricaoDoServico({ inicio: cobranca.period_start, fim: cobranca.period_end, itens });
  }
  const tentativas = nota.tentativas + 1;
  await p.banco.atualizarNota(nota.id, {
    status: 'emitindo',
    verificar_antes_de_reenviar: true,
    tentativas,
    valor_centavos: cobranca.amount_paid_cents,
    descricao,
    updated_at: agora.toISOString(),
  });
  await p.banco.atualizarCobranca(cobranca.id, { nota_status: 'emitindo' });
  const notaEnviada: Nota = { ...nota, tentativas, valor_centavos: cobranca.amount_paid_cents, verificar_antes_de_reenviar: true };

  // A nota já gastou a tentativa extra no outro leiaute? Fica nele, sem trocar
  // de novo (no máximo uma tentativa extra por nota, regra 7).
  const jaTrocou = !!nota.leiaute_trocado_em;
  const r: RespostaNfse = await p.nfse.chamar('emitir', {
    ...(jaTrocou && nota.leiaute_dps ? { leiaute: nota.leiaute_dps } : {}),
    trocarLeiaute: !jaTrocou,
    numero: nota.numero_dps,
    competencia: diaEmFortaleza(new Date(cobranca.paid_at)),
    valorCentavos: cobranca.amount_paid_cents,
    descricao,
    pTotTribSN: percentualParaLeiaute(config.p_tot_trib_sn),
    tomador: {
      tipo: dados.person_type,
      documento: dados.tax_id,
      nome: dados.legal_name,
      email: dados.invoice_email,
      endereco: {
        cMun,
        cep: dados.cep,
        logradouro: dados.street,
        numero: dados.number,
        complemento: dados.complement ?? '',
        bairro: dados.district,
      },
    },
  });
  const marcaLeiaute: Partial<Nota> = {
    ...(r.leiaute ? { leiaute_dps: r.leiaute } : {}),
    ...(r.trocaDeLeiaute ? { leiaute_trocado_em: p.agora().toISOString() } : {}),
  };
  if (r.idDps || r.leiaute) await p.banco.atualizarNota(nota.id, { ...(r.idDps ? { id_dps: r.idDps } : {}), ...marcaLeiaute });
  const comId: Nota = { ...notaEnviada, id_dps: r.idDps ?? nota.id_dps, ...marcaLeiaute };
  if (r.trocaDeLeiaute) await avisarTrocaDeLeiaute(p, comId, cobranca, r);

  if (r.resultado === 'emitida' && r.chaveAcesso && r.nfseXml) {
    await concluirEmissao(p, comId, cobranca, { chaveAcesso: r.chaveAcesso, nfseXml: r.nfseXml, alertas: r.alertas }, municipioTomador);
    if (dados.nota_parada_pela_cidade) await p.banco.marcarNotaParada(dados.tenant_id, null);
    return 'emitida';
  }
  if (r.resultado === 'rejeitada') {
    if (dpsJaUsada(r.erros)) {
      const rec = await recuperar(p, comId, cobranca, dados, municipioTomador);
      return rec ?? 'erro';
    }
    const pelaCidade = recusaPelaCidade(r.erros);
    if (pelaCidade) {
      // Recusa certa: nenhuma nota saiu. Só sai quando o Gerente corrigir.
      await pararPelaCidade(p, comId, cobranca, dados, pelaCidade, textoDosErros(r.erros).mensagem);
      return 'erro';
    }
    const { codigo, mensagem } = textoDosErros(r.erros);
    // Recusa da Sefin é resposta certa: nenhuma nota saiu desta DPS.
    await marcarErro(p, comId, cobranca, codigo, mensagem, { verificar: false });
    return 'erro';
  }
  if (r.resultado === 'certificado_vencido') {
    await p.banco.atualizarNota(nota.id, { verificar_antes_de_reenviar: false });
    return marcarCertificadoVencido(p, comId, cobranca);
  }
  await marcarErro(p, comId, cobranca, 'INCERTA', r.detalhe ?? 'sem resposta certa da Sefin', { verificar: true });
  return 'incerta';
}

// -----------------------------------------------------------------------------
// Liberação da produção e leitura de Fortaleza
// -----------------------------------------------------------------------------

/**
 * A porta da produção: a chave do dono ligada e a função da Vercel confirmando
 * o mesmo ambiente. A resposta 'ok' da ação certificado só vem quando os dois
 * ambientes são iguais (a função recusa com 409 o que difere). Sem confirmação,
 * não emite. Null = pode seguir.
 */
async function conferirLiberacao(p: Portas): Promise<'nao_liberada' | 'ambiente_nao_confirmado' | null> {
  const config = await p.banco.config();
  if (config.emissao_producao_liberada !== true) return 'nao_liberada';
  const c = await p.nfse.chamar('certificado');
  const ambienteVercel = c.resultado === 'ok' ? p.ambiente : ambienteValido(c.ambienteFuncao) ? c.ambienteFuncao : null;
  if (emissaoEmProducaoPermitida({ ambienteSupabase: p.ambiente, ambienteVercel, liberada: true })) return null;
  p.log('nfse: produção sem confirmação da função da Vercel', { detalhe: c.detalhe ?? c.resultado });
  return 'ambiente_nao_confirmado';
}

/** Lê o convênio do ambiente atual. Só informação. */
async function lerPrefeitura(p: Portas): Promise<boolean | null> {
  const r = await p.nfse.chamar('parametros');
  if (r.resultado !== 'ok' || typeof r.aderenteEmissorNacional !== 'boolean') return null;
  await p.banco.atualizarConfig({ prefeitura_emissor_nacional: r.aderenteEmissorNacional, prefeitura_lida_em: p.agora().toISOString() });
  return r.aderenteEmissorNacional;
}

// -----------------------------------------------------------------------------
// Cancelamento
// -----------------------------------------------------------------------------

/**
 * Cancela uma nota emitida (evento e101101, motivo 2). Dentro do prazo
 * automático cancela; fora dele vira cancelar_manual e avisa.
 * O botão do superadmin usa esta mesma função: o prazo vale igual (regra do dono).
 */
export async function cancelarNota(p: Portas, nota: Nota, cobranca: Cobranca): Promise<'cancelada' | 'cancelar_manual' | 'erro'> {
  if (nota.status !== 'emitida' || !nota.chave_acesso || !nota.emitida_em) return 'erro';
  const dados = cobranca.tenant_id ? await p.banco.dadosFiscais(cobranca.tenant_id) : null;
  if (!dentroDoPrazoDeCancelamento(new Date(nota.emitida_em), p.agora())) return marcarCancelarManual(p, nota, cobranca, 'Passou do dia 10 do mês seguinte ao da emissão.');

  const r = await p.nfse.chamar('cancelar', { chave: nota.chave_acesso });
  if (r.resultado === 'cancelada') {
    const agora = p.agora().toISOString();
    let eventoPath: string | null = null;
    if (r.eventoXml) {
      eventoPath = caminho(nota, nota.chave_acesso, '-cancelamento.xml');
      await p.arquivos.salvar(eventoPath, r.eventoXml, 'application/xml');
    }
    // O PDF ganha a marca d'água CANCELADA (NT 008, 2.5.1): refeito a partir do XML guardado.
    if (nota.xml_path) {
      try {
        const xml = await textoDoArquivo(p, nota.xml_path);
        if (xml && nota.pdf_path) {
          await p.arquivos.salvar(nota.pdf_path, await p.gerarPdf(xml, { cancelada: true, municipioTomador: municipioDoTomador(dados) }), 'application/pdf');
        }
      } catch (e) {
        p.log('nfse: PDF cancelado falhou', { nota: nota.id, erro: (e as Error).message });
      }
    }
    await p.banco.atualizarNota(nota.id, { status: 'cancelada', cancelada_em: agora, evento_cancelamento_path: eventoPath, ultimo_erro_codigo: null, ultimo_erro_mensagem: null });
    await p.banco.atualizarCobranca(cobranca.id, { nota_status: 'cancelada' });
    return 'cancelada';
  }
  if (r.resultado === 'rejeitada' && cancelamentoForaDoPrazo(r.erros)) {
    return marcarCancelarManual(p, nota, cobranca, 'A Prefeitura recusou pelo prazo (E0822).');
  }
  const { codigo, mensagem } = r.resultado === 'rejeitada' ? textoDosErros(r.erros) : { codigo: 'INCERTA', mensagem: r.detalhe ?? 'sem resposta certa' };
  await p.banco.atualizarNota(nota.id, { ultimo_erro_codigo: `CANCELAMENTO:${codigo}`, ultimo_erro_mensagem: mensagem });
  if (r.resultado === 'rejeitada') {
    await p.avisos.superadmin(`cancelar:${nota.id}:${codigo}`, 'Cancelamento da nota recusado', `A nota ${nota.numero_nfse ?? ''} não foi cancelada: ${mensagem.slice(0, 300)}`);
  }
  return 'erro';
}

async function textoDoArquivo(p: Portas, caminhoArquivo: string): Promise<string | null> {
  const bytes = await p.arquivos.baixar(caminhoArquivo);
  return bytes ? new TextDecoder().decode(bytes) : null;
}

async function marcarCancelarManual(p: Portas, nota: Nota, cobranca: Cobranca, motivo: string): Promise<'cancelar_manual'> {
  await p.banco.atualizarNota(nota.id, { status: 'cancelar_manual' });
  await p.banco.atualizarCobranca(cobranca.id, { nota_status: 'cancelar_manual' });
  await p.avisos.superadmin(
    `manual:${nota.id}`,
    'Nota fiscal para cancelar à mão',
    `A nota ${nota.numero_nfse ?? ''} (cobrança de ${dataBr(cobranca.paid_at)}) precisa ser cancelada à mão. ${motivo} Use o pedido de análise fiscal no Emissor Nacional.`,
  );
  return 'cancelar_manual';
}

/** Reembolso nas notas emitidas: total no prazo cancela; parcial ou fora do prazo vira cancelar_manual. */
async function cicloDeCancelamentos(p: Portas): Promise<number> {
  let n = 0;
  for (const { cobranca, nota } of await p.banco.emitidasComReembolso(p.ambiente)) {
    if (!cobrancaNoEscopo(p.ambiente, cobranca.tenant_id, p.contasTeste)) continue;
    if (!nota.emitida_em) continue;
    const d = decisaoDeCancelamento({
      pagoCentavos: cobranca.amount_paid_cents,
      devolvidoCentavos: cobranca.amount_refunded_cents,
      emitidaEm: new Date(nota.emitida_em),
      agora: p.agora(),
    });
    if (d === 'cancelar') {
      if ((await cancelarNota(p, nota, cobranca)) !== 'erro') n++;
    } else if (d === 'cancelar_manual') {
      const motivo =
        situacaoDoReembolso(cobranca.amount_paid_cents, cobranca.amount_refunded_cents) === 'parcial'
          ? 'O reembolso foi parcial.'
          : 'O reembolso total chegou depois do dia 10 do mês seguinte ao da emissão.';
      await marcarCancelarManual(p, nota, cobranca, motivo);
      n++;
    }
  }
  return n;
}

// -----------------------------------------------------------------------------
// Checagem diária
// -----------------------------------------------------------------------------

export async function rodarDiario(p: Portas, config: Config): Promise<Record<string, unknown>> {
  const hoje = diaEmFortaleza(p.agora());
  const out: Record<string, unknown> = {};

  // Certificado. A resposta também diz em que ambiente a função da Vercel está:
  // 'ok' só vem com os dois iguais; a recusa por ambiente traz o dela.
  const c = await p.nfse.chamar('certificado');
  const ambienteVercel = c.resultado === 'ok' ? p.ambiente : ambienteValido(c.ambienteFuncao) ? c.ambienteFuncao : null;
  const ambientesDiferentes = ambienteVercel !== null && ambienteVercel !== p.ambiente;
  if (c.resultado === 'ok' && c.validoAte && typeof c.diasRestantes === 'number') {
    await p.banco.atualizarConfig({ certificado_valido_ate: c.validoAte });
    const aviso = avisoDeCertificado(c.diasRestantes);
    out.certificadoDias = c.diasRestantes;
    if (aviso === 'vencido') {
      for (const cob of await p.banco.cobrancasNoEstado(['aguardando_emissao', 'erro'])) {
        if (cobrancaNoEscopo(p.ambiente, cob.tenant_id, p.contasTeste)) await p.banco.atualizarCobranca(cob.id, { nota_status: 'certificado_vencido' });
      }
      await p.avisos.superadmin(`cert:vencido:${c.validoAte.slice(0, 10)}`, 'Certificado digital vencido', 'O certificado A1 venceu: nenhuma nota sai até trocar NFSE_CERT_PFX_B64 e NFSE_CERT_SENHA na Vercel.');
    } else {
      if (aviso !== null) {
        await p.avisos.superadmin(
          `cert:${aviso}:${c.validoAte.slice(0, 10)}`,
          `Certificado digital vence em ${c.diasRestantes} dia${c.diasRestantes === 1 ? '' : 's'}`,
          `O certificado A1 da empresa vence em ${dataBr(c.validoAte)}. Peça o novo ao contador e troque na Vercel antes disso, ou as notas param.`,
        );
      }
      // Certificado bom de novo: volta para a fila o que tinha parado por ele.
      for (const cob of await p.banco.cobrancasNoEstado(['certificado_vencido'])) {
        await p.banco.atualizarCobranca(cob.id, { nota_status: 'aguardando_emissao' });
      }
    }
  } else if (!ambientesDiferentes) {
    out.certificado = c.detalhe ?? c.resultado;
    await p.avisos.superadmin(`cert:leitura:${hoje}`, 'Não consegui conferir o certificado da nota fiscal', `A função da Vercel respondeu: ${c.detalhe ?? c.resultado}. Confira as variáveis NFSE_* na Vercel.`);
  }

  // Ambiente e liberação combinam? Avisa todo dia enquanto não combinarem.
  const liberada = config.emissao_producao_liberada === true;
  const desacordo = desacordoDaEmissao({ ambienteSupabase: p.ambiente, ambienteVercel, liberada });
  out.desacordo = desacordo?.codigo ?? null;
  if (desacordo) await p.avisos.superadmin(`desacordo:${desacordo.codigo}:${hoje}`, desacordo.titulo, desacordo.mensagem);

  // Fortaleza no ambiente de teste. Na produção, a leitura de baixo já é a mesma.
  if (p.ambiente === 'restrita') out.prefeitura = await lerPrefeitura(p);

  // Fortaleza em PRODUÇÃO, lida em qualquer ambiente. Só informação: nada aqui
  // liga ou desliga a emissão. Avisa quando um dos dois campos muda de valor.
  // Projeto só de homologação (o de teste): não lê nada da produção.
  const prod: RespostaNfse = p.soHomologacao
    ? { resultado: 'incerta', detalhe: 'não lido: este projeto só fala com a homologação' }
    : await p.nfse.chamar('parametros_producao');
  if (p.soHomologacao) {
    out.prefeituraProducao = prod.detalhe;
  } else if (prod.resultado === 'ok' && typeof prod.aderenteEmissorNacional === 'boolean') {
    const situacaoRfb = typeof prod.situacaoEmissaoPadraoContribuintesRFB === 'number' ? prod.situacaoEmissaoPadraoContribuintesRFB : null;
    await p.banco.atualizarConfig({
      prefeitura_producao_emissor_nacional: prod.aderenteEmissorNacional,
      prefeitura_producao_lida_em: p.agora().toISOString(),
      ...(situacaoRfb === null ? {} : { prefeitura_producao_situacao_rfb: situacaoRfb }),
    });
    out.prefeituraProducao = prod.aderenteEmissorNacional;
    out.situacaoRfb = situacaoRfb;
    const mudancas = mudancasDeFortaleza(
      { emissorNacional: config.prefeitura_producao_emissor_nacional ?? null, situacaoRfb: config.prefeitura_producao_situacao_rfb ?? null },
      { emissorNacional: prod.aderenteEmissorNacional, situacaoRfb },
    );
    out.mudancasFortaleza = mudancas.length;
    for (const m of mudancas) {
      await p.avisos.superadmin(
        `fortaleza:${m.campo}:${m.de}:${m.para}:${hoje}`,
        'Fortaleza mudou um dado da nota fiscal',
        `O dado ${NOME_DO_CAMPO_DE_FORTALEZA[m.campo]} de Fortaleza mudou de ${m.de} para ${m.para}. Isso não liga nem desliga a emissão: ela depende só do ambiente e da chave em Faturamento.`,
        { emails: p.emailAvisos ? [p.emailAvisos] : [] },
      );
    }
  } else {
    out.prefeituraProducao = prod.detalhe ?? prod.resultado;
    if (!ambientesDiferentes) {
      await p.avisos.superadmin(`fortaleza:leitura:${hoje}`, 'Não consegui ler os dados de Fortaleza', `A leitura diária respondeu: ${prod.detalhe ?? prod.resultado}. Sem ela, o sistema não percebe mudança nos dados de Fortaleza.`);
    }
  }

  // Toda cobrança paga tem tentativa de nota
  const semTentativa = (await p.banco.pagasSemTentativa(p.ambiente, new Date(p.agora().getTime() - 3600_000))).filter((cob) =>
    cobrancaNoEscopo(p.ambiente, cob.tenant_id, p.contasTeste),
  );
  out.semTentativa = semTentativa.length;
  if (semTentativa.length) {
    await p.avisos.superadmin(`conciliacao:${hoje}`, 'Cobranças pagas sem nota fiscal', `${semTentativa.length} cobrança(s) paga(s) há mais de 1 hora ainda sem nenhuma tentativa de nota. Veja Faturamento › Cobranças.`);
  }

  // Parada há mais de 6 h
  const paradas = (await p.banco.paradas(new Date(p.agora().getTime() - 6 * 3600_000))).filter((cob) =>
    cobrancaNoEscopo(p.ambiente, cob.tenant_id, p.contasTeste),
  );
  out.paradas = paradas.length;
  if (paradas.length) {
    await p.avisos.superadmin(`paradas:${hoje}`, 'Nota fiscal parada há mais de 6 horas', `${paradas.length} cobrança(s) paga(s) há mais de 6 horas ainda sem nota. Veja Faturamento › Cobranças.`);
  }

  // Pagamento de cliente de verdade esperando nota, em qualquer ambiente. Olha
  // todas as Contas e só avisa: quem emite continua sendo o ciclo, com o escopo dele.
  const esperando = (await p.banco.esperandoNota(new Date(p.agora().getTime() - HORAS_PARA_ALERTA_DE_ESPERA * 3600_000))).filter(
    (cob) => cobrancaDeCliente(cob.tenant_id, p.contasTeste) && situacaoDoReembolso(cob.amount_paid_cents, cob.amount_refunded_cents) !== 'total',
  );
  out.clientesEsperando = esperando.length;
  if (esperando.length) {
    const total = esperando.reduce((soma, cob) => soma + Number(cob.amount_paid_cents), 0);
    const maisAntigo = esperando.reduce((a, b) => (new Date(b.paid_at) < new Date(a.paid_at) ? b : a));
    const motivo =
      p.ambiente === 'restrita'
        ? ' As notas não saem enquanto o ambiente for de teste.'
        : !liberada
          ? ' As notas não saem enquanto a chave "Emissão em produção liberada" estiver desligada.'
          : '';
    await p.avisos.superadmin(
      `espera:${hoje}`,
      'Pagamento de cliente sem nota há mais de 24 horas',
      `${esperando.length} pagamento(s) de cliente, somando ${reais(total)}, esperam nota há mais de 24 horas. O mais antigo é de ${dataBr(maisAntigo.paid_at)}.${motivo} Veja Faturamento, Cobranças.`,
    );
  }

  await p.banco.atualizarConfig({ diario_rodado_em: hoje });
  return out;
}

// -----------------------------------------------------------------------------
// O ciclo (cron a cada 5 minutos)
// -----------------------------------------------------------------------------

export async function rodarCiclo(p: Portas, opts: { limite?: number } = {}): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = { ambiente: p.ambiente };
  const config = await p.banco.config();
  if (config.ambiente_ativo !== p.ambiente) await p.banco.atualizarConfig({ ambiente_ativo: p.ambiente });

  // As paradas >6 h viram aviso também fora da checagem diária? Não: uma vez por dia basta.
  const hoje = diaEmFortaleza(p.agora());
  if (config.diario_rodado_em !== hoje) out.diario = await rodarDiario(p, config);

  out.cancelamentos = await cicloDeCancelamentos(p);

  const resultados: Record<string, number> = {};
  for (const { cobranca } of await p.banco.candidatas(p.ambiente, opts.limite ?? 10)) {
    if (!cobrancaNoEscopo(p.ambiente, cobranca.tenant_id, p.contasTeste)) continue;
    let r: Resultado;
    try {
      r = await processarCobranca(p, cobranca.id);
    } catch (e) {
      p.log('nfse: falha inesperada numa cobrança', { cobranca: cobranca.id, erro: (e as Error).message });
      r = 'erro';
    }
    resultados[r] = (resultados[r] ?? 0) + 1;
    if (r === 'nao_liberada' || r === 'ambiente_nao_confirmado' || r === 'certificado_vencido') break; // o resto da fila esperaria igual
  }
  out.emissao = resultados;

  let emails = 0;
  for (const n of await p.banco.semEmail(p.ambiente)) if (await enviarEmail(p, n)) emails++;
  out.emails = emails;
  return out;
}

/**
 * O ciclo das faturas pagas das Revendas (F4). Roda depois do ciclo das Contas,
 * com as portas da Revenda (origem 'revenda'). A checagem diária, a liberação
 * da produção e a numeração são as mesmas; o que muda é a fonte (revenda_faturas),
 * o tomador (os dados fiscais da Revenda), o texto (taxa da marca e Contas
 * cobradas) e a espera pelos dados fiscais. Cancelamento por reembolso ainda
 * não existe para a Revenda (o reembolso dela não muda nada hoje).
 */
export async function rodarCicloDaRevenda(p: Portas, opts: { limite?: number } = {}): Promise<Record<string, unknown>> {
  if (p.origem !== 'revenda') throw new Error('rodarCicloDaRevenda: portas que não são da Revenda');
  const resultados: Record<string, number> = {};
  for (const { cobranca } of await p.banco.candidatas(p.ambiente, opts.limite ?? 10)) {
    if (!cobrancaNoEscopo(p.ambiente, cobranca.tenant_id, p.contasTeste)) continue;
    let r: Resultado;
    try {
      r = await processarCobranca(p, cobranca.id);
    } catch (e) {
      p.log('nfse: falha inesperada numa fatura da Revenda', { fatura: cobranca.id, erro: (e as Error).message });
      r = 'erro';
    }
    resultados[r] = (resultados[r] ?? 0) + 1;
    if (r === 'nao_liberada' || r === 'ambiente_nao_confirmado' || r === 'certificado_vencido') break;
  }
  let emails = 0;
  for (const n of await p.banco.semEmail(p.ambiente)) if (await enviarEmail(p, n)) emails++;
  return { emissao: resultados, emails };
}
