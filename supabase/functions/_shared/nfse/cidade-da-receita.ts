// =============================================================================
// nfse/cidade-da-receita.ts — a cidade do tomador tem de ser a do cadastro na
// Receita (regras E0244 e E0245 da NT 009, recusa a partir de 07/12/2026)
// =============================================================================
// Sem Deno e sem rede própria: o fetch entra por parâmetro, para o Vitest.
// Quem usa: o worker da nota (antes de mandar a DPS), a função
// dados-fiscais-receita (quando o Gerente salva os dados) e o script que
// conferiu as Contas que já existiam.
//
// CNPJ: a cidade vem da cópia pública dos dados abertos da Receita. Primeiro a
// BrasilAPI, depois a Minha Receita (a mesma base, outro servidor). As duas
// devolvem `codigo_municipio_ibge` pronto. A base sai mais ou menos uma vez por
// mês: empresa que mudou há pouco pode aparecer na cidade antiga. Por isso a
// consulta vale 30 dias e o superadmin pode mandar a nota sem a conferência
// ("Emitir de novo").
// CPF: não existe consulta grátis da cidade de um CPF. A pessoa confirma que a
// cidade é a do cadastro dela (tenant_billing_details.cpf_cidade_confirmada_em).
//
// PRIVACIDADE: o CNPJ sai para a BrasilAPI e a Minha Receita (decisão do dono,
// 2026-12-02). O CPF nunca sai. Nada aqui registra o documento em log ou
// mensagem.
// =============================================================================

export type FonteDaReceita = 'brasilapi' | 'minhareceita';

/** O endereço do CNPJ na Receita, já no formato dos dados para a nota. */
export interface EnderecoDaReceita {
  cep: string;
  street: string;
  number: string;
  complement: string | null;
  district: string;
  city: string;
  state: string;
  city_ibge_code: string;
}

export type ResultadoDaReceita =
  | { ok: true; fonte: FonteDaReceita; cidadeIbge: string; endereco: EnderecoDaReceita }
  | { ok: false; motivo: 'cnpj_invalido' | 'sem_resposta' };

type Fetch = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

/** Quanto tempo uma consulta do CNPJ vale antes de consultar de novo. */
export const VALIDADE_DA_CONSULTA_DIAS = 30;
/** Os códigos do governo para "cidade diferente do cadastro". */
export const CODIGOS_DA_CIDADE = ['E0244', 'E0245'] as const;
/** O código da parada antes do envio (nossa conferência). */
export const CIDADE_DIFERENTE = 'CIDADE_DIFERENTE';
/** Nota parada pela cidade espera a correção do cliente: não tenta de novo sozinha. */
export const ESPERA_DA_NOTA_PARADA_DIAS = 3650;

export const TEMPO_LIMITE_MS = 8_000;
/**
 * Nome genérico do cliente. Sem ele a BrasilAPI recusa (429/403) o agente
 * padrão do Node; o do Deno passa, mas não dependemos disso (medido em 2026-12-02).
 */
export const AGENTE = 'ConvoFlow/1.0 (nota fiscal)';

const FONTES: Array<{ fonte: FonteDaReceita; url: (cnpj: string) => string }> = [
  { fonte: 'brasilapi', url: (c) => `https://brasilapi.com.br/api/cnpj/v1/${c}` },
  { fonte: 'minhareceita', url: (c) => `https://minhareceita.org/${c}` },
];

const texto = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : typeof v === 'number' ? String(v) : '');
const digitos = (v: unknown) => texto(v).replace(/\D/g, '');

/** Os mesmos limites do gatilho do banco (tenant_billing_details_guard). */
const LIMITE = { street: 150, number: 20, complement: 80, district: 80, city: 80 } as const;

/** "SAO PAULO" → "Sao Paulo" (só quando o IBGE não deu o nome com acento). */
function capitalizar(s: string): string {
  return s.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase());
}

/**
 * A resposta da BrasilAPI ou da Minha Receita (mesmos campos) no formato dos
 * dados para a nota. Null quando falta o código IBGE de 7 algarismos.
 */
export function enderecoDaResposta(j: unknown, nomeDaCidade?: string | null): EnderecoDaReceita | null {
  if (!j || typeof j !== 'object') return null;
  const r = j as Record<string, unknown>;
  const ibge = digitos(r.codigo_municipio_ibge);
  const uf = texto(r.uf).toUpperCase();
  if (!/^[0-9]{7}$/.test(ibge) || !/^[A-Z]{2}$/.test(uf)) return null;
  const tipo = texto(r.descricao_tipo_de_logradouro);
  const logradouro = texto(r.logradouro);
  const rua = logradouro.toUpperCase().startsWith(tipo.toUpperCase()) ? logradouro : [tipo, logradouro].filter(Boolean).join(' ');
  const numero = texto(r.numero);
  const cidade = (nomeDaCidade && nomeDaCidade.trim()) || capitalizar(texto(r.municipio));
  return {
    cep: digitos(r.cep).padStart(8, '0').slice(-8),
    street: capitalizar(rua).slice(0, LIMITE.street),
    number: (!numero || /^S\.?\/?N\.?$/i.test(numero) ? 'S/N' : numero).slice(0, LIMITE.number),
    complement: texto(r.complemento) ? capitalizar(texto(r.complemento)).slice(0, LIMITE.complement) : null,
    district: capitalizar(texto(r.bairro)).slice(0, LIMITE.district),
    city: cidade.slice(0, LIMITE.city),
    state: uf,
    city_ibge_code: ibge,
  };
}

async function pegar(fetchImpl: Fetch, url: string, limiteMs: number): Promise<unknown | null> {
  const controle = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const relogio = controle ? setTimeout(() => controle.abort(), limiteMs) : null;
  try {
    const r = await fetchImpl(url, { ...(controle ? { signal: controle.signal } : {}), headers: { Accept: 'application/json', 'User-Agent': AGENTE } });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  } finally {
    if (relogio) clearTimeout(relogio);
  }
}

/** O nome oficial da cidade (com acento) pelo código, no IBGE. Null se não responder. */
export async function nomeDaCidadeNoIbge(codigo: string, fetchImpl: Fetch, limiteMs = TEMPO_LIMITE_MS): Promise<string | null> {
  if (!/^[0-9]{7}$/.test(codigo)) return null;
  const j = await pegar(fetchImpl, `https://servicodados.ibge.gov.br/api/v1/localidades/municipios/${codigo}`, limiteMs);
  const nome = j && typeof j === 'object' ? texto((j as Record<string, unknown>).nome) : '';
  return nome || null;
}

/**
 * A cidade do CNPJ na Receita: BrasilAPI, e a Minha Receita se a primeira não
 * responder. CNPJ com letras (novo, desde 07/2026) as duas ainda não conhecem:
 * volta sem_resposta, e a nota segue sem a conferência.
 */
export async function consultarCnpjNaReceita(cnpj: string, fetchImpl: Fetch, limiteMs = TEMPO_LIMITE_MS): Promise<ResultadoDaReceita> {
  const doc = (cnpj ?? '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
  if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(doc)) return { ok: false, motivo: 'cnpj_invalido' };
  for (const f of FONTES) {
    const j = await pegar(fetchImpl, f.url(doc), limiteMs);
    const sem = enderecoDaResposta(j);
    if (!sem) continue;
    const nome = await nomeDaCidadeNoIbge(sem.city_ibge_code, fetchImpl, limiteMs);
    const endereco = nome ? { ...sem, city: nome.slice(0, LIMITE.city) } : sem;
    return { ok: true, fonte: f.fonte, cidadeIbge: endereco.city_ibge_code, endereco };
  }
  return { ok: false, motivo: 'sem_resposta' };
}

// -----------------------------------------------------------------------------
// A conferência antes de mandar a nota
// -----------------------------------------------------------------------------

/** O que a conferência precisa da linha dos dados para a nota. */
export interface DadosParaConferir {
  person_type: 'cpf' | 'cnpj';
  tax_id: string;
  cpf_cidade_confirmada_em?: string | null;
  receita_city_ibge_code?: string | null;
  receita_consultada_em?: string | null;
  receita_endereco?: Partial<EnderecoDaReceita> | null;
}

export type DecisaoDaCidade =
  | { seguir: true; consulta?: Extract<ResultadoDaReceita, { ok: true }>; semConferencia?: 'sem_resposta' }
  | { seguir: false; motivo: 'cnpj_em_outra_cidade'; cidadeNaReceita: string | null; consulta?: Extract<ResultadoDaReceita, { ok: true }> }
  | { seguir: false; motivo: 'cpf_sem_confirmacao' };

/** A consulta guardada ainda vale (até 30 dias)? */
export function consultaValida(consultadaEm: string | null | undefined, agora: Date): boolean {
  if (!consultadaEm) return false;
  const t = new Date(consultadaEm).getTime();
  return Number.isFinite(t) && agora.getTime() - t <= VALIDADE_DA_CONSULTA_DIAS * 86_400_000;
}

function cidadeUf(e: Partial<EnderecoDaReceita> | null | undefined): string | null {
  return e?.city && e?.state ? `${e.city}/${e.state}` : null;
}

/**
 * Pode mandar a nota com esta cidade (cMun)? CNPJ: compara com a cidade da
 * Receita (a guardada, se tem até 30 dias; senão consulta de novo). Se a
 * consulta falhar, segue: quem decide é o governo. CPF: só segue com a cidade
 * confirmada pela pessoa.
 */
export async function conferirCidade(
  dados: DadosParaConferir,
  cMun: string,
  agora: Date,
  consultar: (cnpj: string) => Promise<ResultadoDaReceita>,
): Promise<DecisaoDaCidade> {
  if (dados.person_type === 'cpf') {
    return dados.cpf_cidade_confirmada_em ? { seguir: true } : { seguir: false, motivo: 'cpf_sem_confirmacao' };
  }
  if (dados.receita_city_ibge_code && consultaValida(dados.receita_consultada_em, agora)) {
    return dados.receita_city_ibge_code === cMun
      ? { seguir: true }
      : { seguir: false, motivo: 'cnpj_em_outra_cidade', cidadeNaReceita: cidadeUf(dados.receita_endereco) };
  }
  const r = await consultar(dados.tax_id);
  if (!r.ok) return { seguir: true, semConferencia: 'sem_resposta' };
  return r.cidadeIbge === cMun
    ? { seguir: true, consulta: r }
    : { seguir: false, motivo: 'cnpj_em_outra_cidade', cidadeNaReceita: cidadeUf(r.endereco), consulta: r };
}

/** A recusa do governo foi pela cidade (E0244 ou E0245)? Devolve o código. */
export function recusaPelaCidade(erros: Array<{ codigo?: string }> | undefined): 'E0244' | 'E0245' | null {
  for (const e of erros ?? []) {
    if (e?.codigo === 'E0244' || e?.codigo === 'E0245') return e.codigo;
  }
  return null;
}

// -----------------------------------------------------------------------------
// Os avisos (Gerente: sino e Assinatura; superadmin: sino e e-mail)
// -----------------------------------------------------------------------------

export type CodigoDaParada = 'E0244' | 'E0245' | typeof CIDADE_DIFERENTE;

/** O que fica gravado na linha dos dados (nota_parada_pela_cidade), para a tela. */
export interface NotaParadaPelaCidade {
  codigo: CodigoDaParada;
  /** Data do pagamento (AAAA-MM-DD, Fortaleza). */
  pagamento: string;
  em: string;
  /** Só na parada por CPF sem confirmação. */
  motivo?: 'cpf_sem_confirmacao';
}

const doc = (tipo: 'cpf' | 'cnpj') => (tipo === 'cpf' ? 'CPF' : 'CNPJ');

/** O aviso do Gerente. `dataPagamento` já vem como dd/mm/aaaa. */
export function avisoAoGerente(opts: { tipo: 'cpf' | 'cnpj'; dataPagamento: string; cpfSemConfirmacao?: boolean }): { titulo: string; mensagem: string } {
  if (opts.cpfSemConfirmacao) {
    return {
      titulo: 'Nota fiscal não saiu',
      mensagem: `A nota fiscal do pagamento de ${opts.dataPagamento} não saiu: falta confirmar que a cidade do endereço é a do cadastro do seu CPF na Receita. Confirme em Dados para a nota fiscal e ela sai sozinha.`,
    };
  }
  return {
    titulo: 'Nota fiscal não saiu',
    mensagem: `A nota fiscal do pagamento de ${opts.dataPagamento} não saiu: a cidade do endereço não é a mesma do cadastro do seu ${doc(opts.tipo)} na Receita. Corrija em Dados para a nota fiscal e ela sai sozinha.`,
  };
}

/** O aviso do superadmin. */
export function avisoAoSuperadmin(opts: {
  codigo: CodigoDaParada;
  tipo: 'cpf' | 'cnpj';
  dataPagamento: string;
  cpfSemConfirmacao?: boolean;
  cidadeNaReceita?: string | null;
}): { titulo: string; mensagem: string } {
  const fim = 'O cliente foi avisado; a nota sai sozinha depois da correção.';
  if (opts.codigo !== CIDADE_DIFERENTE) {
    return {
      titulo: 'Nota fiscal recusada pela cidade',
      mensagem: `Nota recusada (${opts.codigo}): cidade diferente do cadastro na Receita. ${fim} Cobrança de ${opts.dataPagamento}.`,
    };
  }
  if (opts.cpfSemConfirmacao) {
    return {
      titulo: 'Nota fiscal parada antes do envio',
      mensagem: `Nota parada antes do envio (${CIDADE_DIFERENTE}): o cliente ainda não confirmou que a cidade é a do cadastro do CPF na Receita. ${fim} Cobrança de ${opts.dataPagamento}.`,
    };
  }
  const onde = opts.cidadeNaReceita ? ` (na Receita: ${opts.cidadeNaReceita})` : '';
  return {
    titulo: 'Nota fiscal parada antes do envio',
    mensagem: `Nota parada antes do envio (${CIDADE_DIFERENTE}): a cidade do endereço não é a do cadastro do ${doc(opts.tipo)} na Receita${onde}. ${fim} Se a Receita já estiver certa e a cópia pública atrasada, use Emitir de novo: a nota vai ao governo sem a nossa conferência. Cobrança de ${opts.dataPagamento}.`,
  };
}
