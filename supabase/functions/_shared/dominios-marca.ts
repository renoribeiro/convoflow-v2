// =============================================================================
// Domínios das marcas (Revenda, fase F2, 27/11/2026). Aprovada pelos donos em
// 16/12/2026; a trava da produção saiu em 18/12/2026.
//
// O que mora aqui (puro, sem Deno e sem import por URL: o Vitest testa em
// src/lib/marca/dominiosDaMarca.test.ts):
//   1. O cliente da API oficial do Vercel (adicionar, ler, provar, DNS, tirar).
//   2. Os registros de DNS que a Revenda cria (CNAME ou A, e o TXT em
//      _vercel quando o Vercel pede prova de dono).
//   3. A leitura do CAA (registro que diz quem pode emitir certificado).
//   4. A conferência do certificado: abrir https://<domínio> e ver se responde
//      pelo Vercel com cadeado válido. O Vercel não tem endpoint de
//      certificado por domínio de projeto; o navegador da pessoa faz o mesmo
//      teste.
//   5. A situação em pt-BR: aguardando_dns, dns_ok, emitindo_certificado,
//      pronto, erro (com o motivo).
//
// Só um domínio `pronto` serve a marca (public.marca_do_dominio filtra).
// =============================================================================

import { normalizarDominio, problemaDoDominio } from '../../../src/lib/marca/dominio.ts';
import { assertPublicUrl } from './safe-outbound-url.ts';

export { normalizarDominio, problemaDoDominio };

export const SITUACOES = ['aguardando_dns', 'dns_ok', 'emitindo_certificado', 'pronto', 'erro'] as const;
export type Situacao = (typeof SITUACOES)[number];

/** Prazo para o certificado sair depois de o DNS ficar certo. */
export const PRAZO_DO_CERTIFICADO_MS = 24 * 60 * 60 * 1000;

const CNAME_PADRAO = 'cname.vercel-dns.com';

// -----------------------------------------------------------------------------
// 1. API do Vercel
// -----------------------------------------------------------------------------

export interface DominioNoVercel {
  name: string;
  apexName: string;
  verified: boolean;
  verification?: Array<{ type: string; domain: string; value: string; reason?: string }>;
}

export interface DnsNoVercel {
  misconfigured: boolean;
  configuredBy?: string | null;
  recommendedCNAME?: Array<{ rank: number; value: string }>;
  recommendedIPv4?: Array<{ rank: number; value: string[] }>;
  conflicts?: unknown[];
}

export interface AcessoAoVercel {
  token: string;
  projeto: string;
  time: string;
}

export class ErroDoVercel extends Error {
  constructor(
    public readonly status: number,
    public readonly codigo: string | null,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'ErroDoVercel';
  }
}

/** Resposta do Vercel → frase para a tela. Nunca repete o texto cru do Vercel. */
export function mensagemDoVercel(status: number, codigo: string | null): string {
  if (status === 401 || status === 403) {
    return 'A chave do Vercel do servidor não vale ou não tem acesso ao projeto. Fale com o responsável técnico.';
  }
  if (status === 409) {
    return 'Este domínio já está ligado a outro projeto no Vercel. Ele precisa sair de lá antes de entrar aqui.';
  }
  if (status === 400) return 'O Vercel não aceitou este domínio. Confira se ele está escrito certo.';
  if (status === 429) return 'O Vercel pediu uma pausa. Tente de novo em um minuto.';
  if (status === 404) return 'O domínio não está no projeto do Vercel.';
  void codigo;
  return 'O Vercel não respondeu como esperado. Tente de novo em alguns minutos.';
}

export interface ClienteVercel {
  adicionar(dominio: string): Promise<DominioNoVercel>;
  /** `null` quando o domínio não está no projeto. */
  ler(dominio: string): Promise<DominioNoVercel | null>;
  /** Pede ao Vercel para conferir o TXT de prova. Falha de prova não é erro. */
  provar(dominio: string): Promise<void>;
  dns(dominio: string): Promise<DnsNoVercel>;
  /** Tira do projeto. Domínio que já não estava conta como tirado. */
  tirar(dominio: string): Promise<void>;
}

export function criarClienteVercel(acesso: AcessoAoVercel, fetchImpl: typeof fetch = fetch): ClienteVercel {
  const base = 'https://api.vercel.com';
  const projeto = encodeURIComponent(acesso.projeto);

  async function chamar(metodo: string, caminho: string, corpo?: unknown): Promise<{ status: number; json: any }> {
    const sep = caminho.includes('?') ? '&' : '?';
    const res = await fetchImpl(`${base}${caminho}${sep}teamId=${encodeURIComponent(acesso.time)}`, {
      method: metodo,
      headers: { Authorization: `Bearer ${acesso.token}`, 'Content-Type': 'application/json' },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: AbortSignal.timeout(10_000),
    });
    const texto = await res.text();
    let json: any = null;
    try {
      json = texto ? JSON.parse(texto) : null;
    } catch {
      json = null;
    }
    return { status: res.status, json };
  }

  const falha = (status: number, json: any): ErroDoVercel => {
    const codigo = typeof json?.error?.code === 'string' ? json.error.code : null;
    return new ErroDoVercel(status, codigo, mensagemDoVercel(status, codigo));
  };

  const dominioDaResposta = (json: any): DominioNoVercel => ({
    name: String(json?.name ?? ''),
    apexName: String(json?.apexName ?? json?.name ?? ''),
    verified: json?.verified === true,
    verification: Array.isArray(json?.verification) ? json.verification : [],
  });

  const cliente: ClienteVercel = {
    async adicionar(dominio) {
      const r = await chamar('POST', `/v10/projects/${projeto}/domains`, { name: dominio });
      if (r.status >= 200 && r.status < 300) return dominioDaResposta(r.json);
      if (r.status === 409) {
        // Já está NESTE projeto (tentativa anterior que caiu no meio): segue.
        const ja = await cliente.ler(dominio);
        if (ja) return ja;
      }
      throw falha(r.status, r.json);
    },
    async ler(dominio) {
      const r = await chamar('GET', `/v9/projects/${projeto}/domains/${encodeURIComponent(dominio)}`);
      if (r.status === 404) return null;
      if (r.status >= 200 && r.status < 300) return dominioDaResposta(r.json);
      throw falha(r.status, r.json);
    },
    async provar(dominio) {
      const r = await chamar('POST', `/v9/projects/${projeto}/domains/${encodeURIComponent(dominio)}/verify`);
      // 400 = o TXT ainda não está lá. Não é erro: a situação mostra o que falta.
      if (r.status === 400 || (r.status >= 200 && r.status < 300)) return;
      throw falha(r.status, r.json);
    },
    async dns(dominio) {
      const r = await chamar('GET', `/v6/domains/${encodeURIComponent(dominio)}/config?projectIdOrName=${projeto}`);
      if (r.status >= 200 && r.status < 300 && r.json) {
        return {
          misconfigured: r.json.misconfigured !== false,
          configuredBy: r.json.configuredBy ?? null,
          recommendedCNAME: Array.isArray(r.json.recommendedCNAME) ? r.json.recommendedCNAME : [],
          recommendedIPv4: Array.isArray(r.json.recommendedIPv4) ? r.json.recommendedIPv4 : [],
          conflicts: Array.isArray(r.json.conflicts) ? r.json.conflicts : [],
        };
      }
      throw falha(r.status, r.json);
    },
    async tirar(dominio) {
      const r = await chamar('DELETE', `/v9/projects/${projeto}/domains/${encodeURIComponent(dominio)}`);
      if (r.status === 404 || (r.status >= 200 && r.status < 300)) return;
      throw falha(r.status, r.json);
    },
  };
  return cliente;
}

// -----------------------------------------------------------------------------
// 2. Registros de DNS
// -----------------------------------------------------------------------------

export interface RegistroDns {
  tipo: 'CNAME' | 'A' | 'TXT';
  /** Como quase todo painel de DNS pede: relativo ao domínio raiz ("app", "_vercel", "@"). */
  nome: string;
  /** O nome inteiro, para os painéis que pedem assim. */
  nome_completo: string;
  valor: string;
  para_que: string;
}

/** "app.marca.com.br" com raiz "marca.com.br" → "app"; a própria raiz → "@". */
export function nomeRelativo(nomeCompleto: string, raiz: string): string {
  const n = normalizarDominio(nomeCompleto);
  const r = normalizarDominio(raiz);
  if (!r || n === r) return '@';
  return n.endsWith(`.${r}`) ? n.slice(0, -(r.length + 1)) : n;
}

const semPontoFinal = (v: string) => String(v ?? '').trim().replace(/\.+$/, '');

function primeiroPorRank<T extends { rank: number }>(lista: T[] | undefined): T | undefined {
  return [...(lista ?? [])].sort((a, b) => a.rank - b.rank)[0];
}

/** O que a Revenda cria no DNS dela, na ordem em que deve criar. */
export function registrosDoDns(dominio: DominioNoVercel, dns: DnsNoVercel | null): RegistroDns[] {
  const nome = normalizarDominio(dominio.name);
  const raiz = normalizarDominio(dominio.apexName || dominio.name);
  const registros: RegistroDns[] = [];

  if (nome === raiz) {
    const ips = primeiroPorRank(dns?.recommendedIPv4)?.value?.filter(Boolean) ?? [];
    // Sem endereço do Vercel, nenhum registro A inventado: a próxima conferência traz.
    for (const ip of ips) {
      registros.push({
        tipo: 'A',
        nome: '@',
        nome_completo: nome,
        valor: ip,
        para_que: 'Aponta o domínio raiz para o sistema.',
      });
    }
  } else {
    const alvo = semPontoFinal(primeiroPorRank(dns?.recommendedCNAME)?.value ?? '') || CNAME_PADRAO;
    registros.push({
      tipo: 'CNAME',
      nome: nomeRelativo(nome, raiz),
      nome_completo: nome,
      valor: alvo,
      para_que: 'Aponta o endereço para o sistema.',
    });
  }

  for (const v of dominio.verification ?? []) {
    if (String(v.type).toUpperCase() !== 'TXT' || !v.domain || !v.value) continue;
    registros.push({
      tipo: 'TXT',
      nome: nomeRelativo(v.domain, raiz),
      nome_completo: normalizarDominio(v.domain),
      valor: String(v.value),
      para_que: 'Prova que o domínio é seu. O Vercel pede quando o domínio já foi usado em outra conta dele.',
    });
  }
  return registros;
}

// -----------------------------------------------------------------------------
// 3. CAA
// -----------------------------------------------------------------------------

export interface LeituraDoCaa {
  bloqueia: boolean;
  /** O nome onde os CAA foram achados (o próprio domínio ou um acima dele). */
  onde: string | null;
  registros: string[];
}

/**
 * Um registro CAA em texto: `0 issue "letsencrypt.org"` ou o formato
 * genérico `\# 22 00 05 69 73 73 75 65 ...` (alguns resolvedores devolvem assim).
 */
export function lerRegistroCaa(dado: string): { tag: string; valor: string } | null {
  const texto = String(dado ?? '').trim();
  const generico = texto.match(/^\\#\s+\d+\s+([0-9a-f\s]+)$/i);
  if (generico) {
    const hex = (generico[1] ?? '').replace(/\s+/g, '');
    if (hex.length % 2 !== 0 || hex.length < 4) return null;
    const bytes = (hex.match(/../g) ?? []).map((b) => parseInt(b, 16));
    const tamanho = bytes[1] ?? 0;
    if (bytes.length < 2 + tamanho) return null;
    const tag = String.fromCharCode(...bytes.slice(2, 2 + tamanho)).toLowerCase();
    const valor = String.fromCharCode(...bytes.slice(2 + tamanho));
    return { tag, valor };
  }
  const m = texto.match(/^(\d+)\s+([a-z0-9]+)\s+"?([^"]*)"?\s*$/i);
  return m ? { tag: (m[2] ?? '').toLowerCase(), valor: m[3] ?? '' } : null;
}

/** Os CAA deixam a Let's Encrypt (que o Vercel usa) emitir para o domínio? */
export function caaBloqueiaLetsEncrypt(registros: string[]): boolean {
  const issue = registros.map(lerRegistroCaa).filter((r) => r?.tag === 'issue') as Array<{ tag: string; valor: string }>;
  if (issue.length === 0) return false; // sem "issue", qualquer emissora pode
  return !issue.some((r) => (r.valor.split(';')[0] ?? '').trim().toLowerCase() === 'letsencrypt.org');
}

export type ConsultaDns = (nome: string, tipo: 'CAA') => Promise<string[]>;

/** CAA pelo DNS público por HTTPS (o mesmo resolvedor de safe-outbound-url.ts). */
export function criarConsultaDns(fetchImpl: typeof fetch = fetch): ConsultaDns {
  return async (nome, tipo) => {
    const res = await fetchImpl(
      `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(nome)}&type=${tipo}`,
      { headers: { accept: 'application/dns-json' }, signal: AbortSignal.timeout(5000) },
    );
    if (!res.ok) throw new Error(`DoH ${res.status}`);
    const corpo = (await res.json()) as { Answer?: Array<{ type: number; data: string }> };
    return (corpo.Answer ?? []).filter((a) => a.type === 257).map((a) => a.data);
  };
}

/**
 * Sobe do domínio para a raiz (app.marca.com.br, marca.com.br, com.br) até
 * achar CAA, como a emissora faz. `null` quando o DNS não respondeu (aí o
 * CAA não decide nada).
 */
export async function lerCaa(dominio: string, consultar: ConsultaDns): Promise<LeituraDoCaa | null> {
  const partes = normalizarDominio(dominio).split('.');
  try {
    for (let i = 0; i < partes.length - 1; i++) {
      const nome = partes.slice(i).join('.');
      const registros = await consultar(nome, 'CAA');
      if (registros.length) return { bloqueia: caaBloqueiaLetsEncrypt(registros), onde: nome, registros };
    }
    return { bloqueia: false, onde: null, registros: [] };
  } catch {
    return null;
  }
}

// -----------------------------------------------------------------------------
// 4. Certificado
// -----------------------------------------------------------------------------

export type Certificado = 'ok' | 'invalido' | 'sem_resposta' | 'nao_e_vercel' | 'nao_testado';

/** Abre https://<domínio>/ como um navegador faria (sem seguir redirecionamento). */
export async function sondarCertificado(
  dominio: string,
  deps: { fetchImpl?: typeof fetch; conferirEndereco?: (url: string) => Promise<unknown> } = {},
): Promise<Certificado> {
  const url = `https://${normalizarDominio(dominio)}/`;
  try {
    // Nunca chama endereço interno, mesmo que o DNS mude no meio do caminho.
    await (deps.conferirEndereco ?? assertPublicUrl)(url);
  } catch {
    return 'sem_resposta';
  }
  try {
    const res = await (deps.fetchImpl ?? fetch)(url, {
      method: 'GET',
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
    });
    try {
      await res.body?.cancel();
    } catch {
      /* corpo já fechado */
    }
    const doVercel = !!res.headers.get('x-vercel-id') || /vercel/i.test(res.headers.get('server') ?? '');
    return doVercel ? 'ok' : 'nao_e_vercel';
  } catch (erro) {
    const nome = (erro as { name?: string })?.name ?? '';
    if (nome === 'TimeoutError' || nome === 'AbortError') return 'sem_resposta';
    return /certificate|cert|tls|ssl|handshake|issuer|notvalidforname/i.test(String(erro)) ? 'invalido' : 'sem_resposta';
  }
}

// -----------------------------------------------------------------------------
// 5. Situação
// -----------------------------------------------------------------------------

export interface EntradaDaSituacao {
  /** `null` = o domínio não está no projeto do Vercel. */
  dominio: DominioNoVercel | null;
  dns: DnsNoVercel | null;
  caa: LeituraDoCaa | null;
  certificado: Certificado;
  situacaoAnterior: Situacao | null;
  dnsOkEm: Date | null;
  agora: Date;
}

export interface DecisaoDaSituacao {
  situacao: Situacao;
  motivo: string | null;
  dnsOkEm: Date | null;
}

const ESPERA_DO_DNS = 'Mudança no DNS pode levar de alguns minutos a algumas horas para valer.';

export function decidirSituacao(e: EntradaDaSituacao): DecisaoDaSituacao {
  if (!e.dominio) {
    return {
      situacao: 'erro',
      motivo: 'O domínio não está mais no projeto do Vercel. Remova e adicione de novo.',
      dnsOkEm: null,
    };
  }
  if (e.caa?.bloqueia) {
    return {
      situacao: 'erro',
      motivo: `Um registro CAA em ${e.caa.onde} não deixa a Let's Encrypt emitir o certificado. Crie em ${e.caa.onde} um registro CAA com o valor 0 issue "letsencrypt.org", ou apague os registros CAA.`,
      dnsOkEm: null,
    };
  }

  const raiz = !e.dominio.apexName || normalizarDominio(e.dominio.name) === normalizarDominio(e.dominio.apexName);
  const dnsCerto = e.dominio.verified && e.dns !== null && !e.dns.misconfigured;
  if (!dnsCerto) {
    const faltas: string[] = [];
    if (e.dns === null || e.dns.misconfigured) {
      faltas.push(raiz ? 'O registro A ainda não aponta para o sistema.' : 'O CNAME ainda não aponta para o sistema.');
    }
    if (!e.dominio.verified) faltas.push('Falta o registro TXT que prova que o domínio é seu.');
    if ((e.dns?.conflicts ?? []).length > 0) {
      faltas.push('Há outro registro no mesmo nome atrapalhando: apague os registros A, AAAA ou CNAME antigos dele.');
    }
    faltas.push(ESPERA_DO_DNS);
    return { situacao: 'aguardando_dns', motivo: faltas.join(' '), dnsOkEm: null };
  }

  const dnsOkEm = e.dnsOkEm ?? e.agora;
  const passouDoPrazo = e.agora.getTime() - dnsOkEm.getTime() > PRAZO_DO_CERTIFICADO_MS;

  switch (e.certificado) {
    case 'ok':
      return { situacao: 'pronto', motivo: null, dnsOkEm };
    case 'nao_e_vercel':
      return {
        situacao: 'erro',
        motivo: 'O domínio responde, mas não pelo sistema. Se ele passa por um proxy (como a nuvem laranja da Cloudflare), deixe o registro só como DNS.',
        dnsOkEm,
      };
    case 'invalido':
      if (passouDoPrazo) {
        return {
          situacao: 'erro',
          motivo: 'O certificado não saiu em 24 horas. Confira se há registro CAA no domínio ou fale com o responsável técnico.',
          dnsOkEm,
        };
      }
      return {
        situacao: 'emitindo_certificado',
        motivo: 'O DNS está certo. O certificado de segurança (o cadeado do navegador) está sendo emitido; costuma levar poucos minutos.',
        dnsOkEm,
      };
    default:
      // Pronto que não respondeu uma vez continua pronto: uma queda de rede
      // não pode tirar a marca do ar.
      if (e.situacaoAnterior === 'pronto') return { situacao: 'pronto', motivo: null, dnsOkEm };
      if (passouDoPrazo) {
        return {
          situacao: 'erro',
          motivo: 'O DNS está certo, mas o site não responde pelo domínio há 24 horas. Fale com o responsável técnico.',
          dnsOkEm,
        };
      }
      return {
        situacao: 'dns_ok',
        motivo: 'O DNS está certo. O site ainda não respondeu pelo domínio; confira de novo em alguns minutos.',
        dnsOkEm,
      };
  }
}

// -----------------------------------------------------------------------------
// 6. Conferência completa (a edge function só grava o resultado)
// -----------------------------------------------------------------------------

export interface DependenciasDaConferencia {
  vercel: ClienteVercel;
  consultarDns: ConsultaDns;
  sondar: (dominio: string) => Promise<Certificado>;
  agora?: () => Date;
}

export interface ResultadoDaConferencia extends DecisaoDaSituacao {
  registros: RegistroDns[];
  noVercel: boolean;
}

/**
 * Lê o Vercel, pede a prova do TXT quando falta, lê o DNS, o CAA e o
 * certificado e decide. Erro da API do Vercel sobe (ErroDoVercel): a situação
 * gravada não muda por causa de uma falha do Vercel.
 */
export async function conferirDominio(
  dominio: string,
  anterior: { situacao: Situacao | null; dnsOkEm: Date | null },
  deps: DependenciasDaConferencia,
): Promise<ResultadoDaConferencia> {
  const agora = (deps.agora ?? (() => new Date()))();
  let noVercel = await deps.vercel.ler(dominio);
  if (noVercel && !noVercel.verified) {
    await deps.vercel.provar(dominio);
    noVercel = (await deps.vercel.ler(dominio)) ?? noVercel;
  }
  const dns = noVercel ? await deps.vercel.dns(dominio) : null;
  const caa = noVercel ? await lerCaa(dominio, deps.consultarDns) : null;
  const dnsCerto = !!noVercel?.verified && !!dns && !dns.misconfigured;
  const certificado: Certificado = dnsCerto && !caa?.bloqueia ? await deps.sondar(dominio) : 'nao_testado';
  const decisao = decidirSituacao({
    dominio: noVercel,
    dns,
    caa,
    certificado,
    situacaoAnterior: anterior.situacao,
    dnsOkEm: anterior.dnsOkEm,
    agora,
  });
  return {
    ...decisao,
    registros: noVercel ? registrosDoDns(noVercel, dns) : [],
    noVercel: !!noVercel,
  };
}

// -----------------------------------------------------------------------------
// 7. Incluir e remover (a edge function liga isto ao banco de verdade)
// -----------------------------------------------------------------------------

/** Recusa com frase para a tela e o status HTTP. */
export class RecusaDoDominio extends Error {
  constructor(
    public readonly status: number,
    public readonly codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = 'RecusaDoDominio';
  }
}

export interface LinhaDoDominio {
  dominio: string;
  marca_id: string;
  situacao: Situacao;
  dns_ok_em: string | null;
}

/** O que a inclusão e a remoção precisam do banco (a tabela marca_dominios). */
export interface BancoDosDominios {
  marcaExiste(marcaId: string): Promise<boolean>;
  /** Grava a linha nova. A chave da tabela decide: um domínio, uma marca. */
  reservar(dominio: string, marcaId: string): Promise<'ok' | 'repetido' | 'recusado'>;
  ler(dominio: string): Promise<LinhaDoDominio | null>;
  marcarNoVercel(dominio: string): Promise<void>;
  apagar(dominio: string): Promise<void>;
  gravar(dominio: string, r: ResultadoDaConferencia, anterior: Situacao | null): Promise<unknown>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Domínio do pedido, normalizado; recusa o que não serve (inclusive do ConvoFlow). */
export function dominioDoPedido(bruto: unknown): string {
  const d = normalizarDominio(typeof bruto === 'string' ? bruto : '');
  const problema = problemaDoDominio(d);
  if (problema) throw new RecusaDoDominio(400, 'dominio_invalido', problema);
  return d;
}

export async function conferirLinha(banco: BancoDosDominios, linha: LinhaDoDominio, deps: DependenciasDaConferencia) {
  const r = await conferirDominio(
    linha.dominio,
    { situacao: linha.situacao, dnsOkEm: linha.dns_ok_em ? new Date(linha.dns_ok_em) : null },
    deps,
  );
  return banco.gravar(linha.dominio, r, linha.situacao);
}

export async function lerLinhaOuRecusa(banco: BancoDosDominios, dominio: string): Promise<LinhaDoDominio> {
  const linha = await banco.ler(dominio);
  if (!linha) throw new RecusaDoDominio(404, 'nao_encontrado', 'Este domínio não está em nenhuma marca.');
  return linha;
}

/**
 * Inclui: reserva no banco (primeiro a chegar fica), põe no Vercel e confere.
 * Se o Vercel recusar, a linha sai: nada fica pela metade.
 */
export async function adicionarDominio(
  banco: BancoDosDominios,
  deps: DependenciasDaConferencia,
  marcaId: unknown,
  bruto: unknown,
) {
  if (typeof marcaId !== 'string' || !UUID.test(marcaId)) {
    throw new RecusaDoDominio(400, 'marca_invalida', 'Marca inválida.');
  }
  const dominio = dominioDoPedido(bruto);
  if (!(await banco.marcaExiste(marcaId))) {
    throw new RecusaDoDominio(404, 'marca_nao_encontrada', 'Marca não encontrada. Salve a marca antes de incluir domínios.');
  }

  const reserva = await banco.reservar(dominio, marcaId);
  if (reserva === 'repetido') {
    const dono = await banco.ler(dominio);
    throw new RecusaDoDominio(
      409,
      'dominio_repetido',
      dono?.marca_id === marcaId
        ? 'Este domínio já está nesta marca.'
        : 'Este domínio já é de outra marca. Um domínio serve a uma marca só.',
    );
  }
  if (reserva === 'recusado') {
    throw new RecusaDoDominio(400, 'dominio_recusado', 'Este domínio não pode ser de uma Revenda.');
  }

  try {
    await deps.vercel.adicionar(dominio);
  } catch (erro) {
    await banco.apagar(dominio);
    throw erro;
  }
  await banco.marcarNoVercel(dominio);
  return conferirLinha(banco, { dominio, marca_id: marcaId, situacao: 'aguardando_dns', dns_ok_em: null }, deps);
}

/**
 * Remove: só o que é de uma marca, primeiro do Vercel, depois do banco. Se o
 * Vercel falhar, nada é apagado (a linha fica e a tela diz).
 */
export async function removerDominio(banco: BancoDosDominios, vercel: ClienteVercel, bruto: unknown) {
  const dominio = dominioDoPedido(bruto);
  await lerLinhaOuRecusa(banco, dominio);
  await vercel.tirar(dominio);
  await banco.apagar(dominio);
  return { dominio, removido: true };
}
