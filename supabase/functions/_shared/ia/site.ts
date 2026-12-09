// =============================================================================
// Lê o site da Loja, uma vez, quando ela aperta o botão
// =============================================================================
// Só o domínio que a Loja escreveu (com ou sem www), em http e https, nas portas
// comuns. Link, mapa do site e redirecionamento para qualquer outro endereço são
// deixados de lado. Todo pedido passa antes por assertPublicUrl: o endereço vem
// de quem usa o sistema, e o servidor nunca chama a rede interna.
//
// Limites: páginas (50 por padrão), tamanho e tempo por página, tempo total e as
// letras que ainda cabem no agente. Respeita o robots.txt. Sem Deno.* aqui: os
// testes rodam com um site de mentira (src/lib/agentesIa/site.test.ts).
// =============================================================================

import { assertPublicUrl, defaultResolver, OutboundUrlError, type Resolver } from '../safe-outbound-url.ts';

const ROBO = 'ConvoFlowBot/1.0';
const TEMPO_POR_PAGINA_MS = 8_000;
export const TEMPO_TOTAL_MS = 100_000;
/** A edge function tem 2 segundos de processador: transformar HTML em texto não pode passar disto. */
const PROCESSADOR_MS = 1_200;
const BYTES_POR_PAGINA = 1_500_000;
export const LETRAS_POR_PAGINA_DO_SITE = 20_000;
const MINIMO_DE_LETRAS = 50;
const AO_MESMO_TEMPO = 3;
const REDIRECIONAMENTOS = 3;
const ENDERECOS_DO_MAPA = 200;

export interface PaginaDoSite {
  url: string;
  titulo: string;
  texto: string;
}

export interface PedidoDeLeitura {
  /** Só o domínio: "exemplo.com.br". */
  dominio: string;
  maximoDePaginas: number;
  /** Quantas letras ainda cabem no agente (fora as páginas antigas do site). */
  maximoDeLetras: number;
}

export interface DependenciasDaLeitura {
  buscar?: typeof fetch;
  resolver?: Resolver;
  agora?: () => number;
  /** Chamada a cada grupo de páginas, com o total lido até agora. */
  aoLer?: (paginas: number) => void | Promise<void>;
}

export type ResultadoDaLeitura =
  | { ok: true; paginas: PaginaDoSite[]; aviso: string | null }
  | { ok: false; motivo: string };

export const FRASES = {
  invalido: 'Escreva só o endereço do site, como exemplo.com.br.',
  nao_achei: 'Não encontramos esse site. Confira o endereço.',
  nao_publico: 'Esse endereço não é de um site aberto na internet.',
  nao_abriu: 'O site não abriu. Tente de novo mais tarde.',
  proibido: 'O site não deixa programas lerem as páginas dele (arquivo robots.txt).',
  sem_texto: 'Não achamos texto nesse site. Copie o que importa e cole em Texto livre.',
  sem_espaco: 'O agente já está cheio. Apague algo que não serve mais antes de ler o site.',
  cheio: 'O agente ficou cheio antes do fim do site. Apague algo que não serve mais e leia de novo.',
  limite: 'O site tem mais páginas. Paramos no limite.',
  demorou: 'O site é grande ou lento, e paramos antes do fim.',
} as const;

const fraseDeFora = (dominio: string) => `Esse endereço leva para outro site (${dominio}). Se ele também é da Loja, escreva ele aqui.`;

/** Um domínio de verdade: com ponto, e que não é um número de IP. */
export function dominioValido(dominio: string): boolean {
  return dominio.length <= 100 && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(dominio) && /[a-z]/.test(dominio.split('.').pop() ?? '');
}

const semWww = (host: string) => host.toLowerCase().replace(/^www\./, '').replace(/\.+$/, '');

/** O mesmo site: domínio igual (com ou sem www), http ou https, porta comum. Subdomínio é outro site. */
export function mesmoSite(url: URL, dominio: string): boolean {
  return (url.protocol === 'https:' || url.protocol === 'http:') && url.port === '' && semWww(url.hostname) === semWww(dominio);
}

const NAO_E_PAGINA =
  /\.(?:jpe?g|png|gif|webp|avif|svg|ico|bmp|mp[34]|m4a|avi|mov|webm|wav|ogg|pdf|docx?|xlsx?|pptx?|zip|rar|7z|gz|css|js|mjs|json|xml|rss|txt|woff2?|ttf|eot|apk|exe|dmg)$/i;
const NAO_INTERESSA =
  /\/(?:carrinho|cart|checkout|login|entrar|logout|sair|conta|minha-conta|my-account|account|cadastro|register|signup|wp-admin|wp-login|wp-json|xmlrpc|feed|busca|search|pesquisa|cdn-cgi)(?:\/|\.|$)/i;

/** O endereço limpo para ler, ou null se não é página deste site que interesse. */
export function enderecoParaLer(bruto: string, base: string, dominio: string): string | null {
  let url: URL;
  try {
    url = new URL(bruto.trim(), base);
  } catch {
    return null;
  }
  if (!mesmoSite(url, dominio) || url.username || url.password) return null;
  if (NAO_E_PAGINA.test(url.pathname) || NAO_INTERESSA.test(url.pathname)) return null;
  for (const chave of [...url.searchParams.keys()]) {
    if (/^(?:utm_|gclid$|fbclid$|srsltid$)/i.test(chave)) url.searchParams.delete(chave);
  }
  // Filtro e ordenação de loja virtual: a mesma página mil vezes.
  if ([...url.searchParams.keys()].length > 1) return null;
  url.hash = '';
  return url.toString();
}

/** A mesma página escrita de outro jeito (http, www, barra no fim) conta uma vez. */
const chaveDe = (endereco: string): string => {
  const u = new URL(endereco);
  return `${semWww(u.hostname)}${u.pathname.replace(/\/+$/, '')}${u.search}`;
};

// ------------------------------------------------------------- HTML para texto

const LETRAS: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', trade: '™', ndash: '-', mdash: '-', hellip: '...', bull: '•', middot: '·', laquo: '"', raquo: '"', ldquo: '"', rdquo: '"', lsquo: "'", rsquo: "'", ordf: 'ª', ordm: 'º', deg: '°', euro: '€', frac12: '½', times: 'x' };
const ACENTOS: Readonly<Record<string, string>> = { acute: '́', grave: '̀', circ: '̂', tilde: '̃', uml: '̈', cedil: '̧' };

function entidades(texto: string): string {
  if (!texto.includes('&')) return texto;
  return texto.replace(/&(#x?[0-9a-f]{1,6}|[a-z][a-z0-9]{1,9});/gi, (tudo, e: string) => {
    if (e[0] === '#') {
      const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 31 && n < 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : ' ';
    }
    const letra = LETRAS[e] ?? LETRAS[e.toLowerCase()];
    if (letra) return letra;
    const m = /^([a-z])(acute|grave|circ|tilde|uml|cedil)$/i.exec(e);
    return m ? `${m[1]}${ACENTOS[(m[2] ?? '').toLowerCase()]}`.normalize('NFC') : tudo;
  });
}

const SOME = new Set(['script', 'style', 'noscript', 'svg', 'iframe', 'template', 'select', 'textarea', 'canvas', 'object', 'video', 'audio', 'math']);
const QUEBRA = new Set(['p', 'div', 'br', 'li', 'ul', 'ol', 'dl', 'dt', 'dd', 'tr', 'table', 'section', 'article', 'header', 'footer', 'nav', 'main', 'aside', 'form', 'fieldset', 'blockquote', 'pre', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'figure', 'figcaption', 'address', 'button', 'option', 'body', 'title']);

export interface HtmlLido {
  titulo: string;
  texto: string;
  links: string[];
}

/** O texto que uma pessoa lê na página. Percorre o HTML uma vez só: página gigante ou quebrada não trava. */
export function lerHtml(html: string): HtmlLido {
  // Minúsculas só de A a Z: o texto não muda de tamanho, e as posições valem nos dois.
  const min = html.replace(/[A-Z]+/g, (s) => s.toLowerCase());
  const partes: string[] = [];
  const links: string[] = [];
  const semFim = new Set<string>();
  let aspas = true;
  let titulo = '';
  let descricao = '';
  let i = 0;
  const n = html.length;

  const fimDaTag = (inicio: number): number => {
    if (aspas) {
      let dentro = '';
      for (let k = inicio + 1; k < n && k < inicio + 20_000; k++) {
        const c = html[k] ?? '';
        if (dentro) {
          if (c === dentro) dentro = '';
        } else if (c === '"' || c === "'") dentro = c;
        else if (c === '>') return k;
      }
      aspas = false; // aspas abertas e nunca fechadas: daqui em diante, só o sinal de maior
    }
    const k = html.indexOf('>', inicio);
    return k < 0 ? n : k;
  };

  while (i < n) {
    const abre = html.indexOf('<', i);
    if (abre < 0) {
      partes.push(html.slice(i));
      break;
    }
    if (abre > i) partes.push(html.slice(i, abre));
    if (html.startsWith('<!--', abre)) {
      const fim = html.indexOf('-->', abre + 4);
      i = fim < 0 ? n : fim + 3;
      continue;
    }
    const nome = /^<\/?([a-z][a-z0-9]*)/.exec(min.slice(abre, abre + 24))?.[1];
    if (!nome) {
      if (html[abre + 1] === '!' || html[abre + 1] === '?') {
        i = fimDaTag(abre) + 1;
      } else {
        partes.push('<');
        i = abre + 1;
      }
      continue;
    }
    const fecha = fimDaTag(abre);
    const fechando = html[abre + 1] === '/';
    i = fecha + 1;
    if (!fechando && (SOME.has(nome) || nome === 'title') && html[fecha - 1] !== '/' && !semFim.has(nome)) {
      const fim = min.indexOf(`</${nome}`, i);
      if (fim < 0) semFim.add(nome);
      else {
        if (nome === 'title' && !titulo) titulo = entidades(html.slice(i, Math.min(fim, i + 1000))).replace(/\s+/g, ' ').trim();
        const k = html.indexOf('>', fim);
        i = k < 0 ? n : k + 1;
        partes.push('\n');
        continue;
      }
    }
    if (!fechando && nome === 'a') {
      const m = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(html.slice(abre, Math.min(fecha, abre + 4000)));
      const href = entidades(m?.[1] ?? m?.[2] ?? m?.[3] ?? '').trim();
      if (href && links.length < 1000) links.push(href);
    } else if (!fechando && nome === 'meta' && !descricao) {
      const tag = html.slice(abre, Math.min(fecha, abre + 4000));
      if (/\sname\s*=\s*["']?description\b/i.test(tag)) {
        const m = /\scontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
        descricao = entidades(m?.[1] ?? m?.[2] ?? '').trim();
      }
    }
    if (QUEBRA.has(nome)) partes.push('\n');
    else if (nome === 'td' || nome === 'th') partes.push(' ');
  }

  const linhas: string[] = [];
  for (const crua of [descricao, ...entidades(partes.join('')).split(/[\r\n]+/)]) {
    const linha = semControle(crua).replace(/\s+/g, ' ').trim();
    if (linha && linha !== linhas[linhas.length - 1]) linhas.push(linha);
  }
  return { titulo: semControle(titulo).slice(0, 200), texto: linhas.join('\n'), links };
}

/** Tira o que o banco não aceita (caracteres de controle e o substituto). */
// eslint-disable-next-line no-control-regex
const semControle = (s: string): string => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b\ufeff\ufffd]/g, ' ');

/** Corta sem partir um emoji ao meio. */
export function cortar(texto: string, letras: number): string {
  if (texto.length <= letras) return texto;
  const t = texto.slice(0, letras);
  const ultima = t.charCodeAt(t.length - 1);
  return ultima >= 0xd800 && ultima <= 0xdbff ? t.slice(0, -1) : t;
}

// ----------------------------------------------------------------- robots.txt

type Regra = { permite: boolean; caminho: string };

/** As regras que valem para o nosso leitor: o grupo com o nome dele ou o de todos. */
export function lerRobots(texto: string): { regras: Regra[]; mapas: string[] } {
  const mapas: string[] = [];
  const todos: Regra[] = [];
  const nossos: Regra[] = [];
  let achouNosso = false;
  let nomes: string[] = [];
  let emRegras = false;
  for (const crua of texto.slice(0, 200_000).split(/\r?\n/)) {
    const linha = (crua.split('#')[0] ?? '').trim();
    const dois = linha.indexOf(':');
    if (dois < 0) continue;
    const campo = linha.slice(0, dois).trim().toLowerCase();
    const valor = linha.slice(dois + 1).trim();
    if (campo === 'sitemap') mapas.push(valor);
    else if (campo === 'user-agent') {
      if (emRegras) nomes = [];
      emRegras = false;
      nomes.push(valor.toLowerCase());
    } else if (campo === 'allow' || campo === 'disallow') {
      emRegras = true;
      const nosso = nomes.some((x) => x.length > 1 && 'convoflowbot'.startsWith(x));
      if (nosso) achouNosso = true;
      if (!valor) continue;
      const regra = { permite: campo === 'allow', caminho: valor };
      if (nosso) nossos.push(regra);
      else if (nomes.includes('*')) todos.push(regra);
    }
  }
  return { regras: achouNosso ? nossos : todos, mapas };
}

function casa(padrao: string, caminho: string): boolean {
  const ancorado = padrao.endsWith('$');
  const pedacos = (ancorado ? padrao.slice(0, -1) : padrao).split('*');
  let pos = 0;
  for (let k = 0; k < pedacos.length; k++) {
    const p = pedacos[k] ?? '';
    if (k === 0) {
      if (!caminho.startsWith(p)) return false;
      pos = p.length;
    } else if (ancorado && k === pedacos.length - 1) {
      return caminho.length - p.length >= pos && caminho.endsWith(p);
    } else {
      const achou = caminho.indexOf(p, pos);
      if (achou < 0) return false;
      pos = achou + p.length;
    }
  }
  return !ancorado || pos === caminho.length;
}

/** A regra mais comprida manda; no empate, deixa ler. */
export function podeLer(regras: Regra[], endereco: string): boolean {
  const u = new URL(endereco);
  const caminho = `${u.pathname}${u.search}`;
  let melhor: Regra | null = null;
  for (const r of regras) {
    if (!casa(r.caminho, caminho)) continue;
    if (!melhor || r.caminho.length > melhor.caminho.length || (r.caminho.length === melhor.caminho.length && r.permite)) melhor = r;
  }
  return melhor?.permite ?? true;
}

// -------------------------------------------------------------------- baixar

class ErroDaLeitura extends Error {}

interface Baixado {
  url: string;
  tipo: string;
  corpo: string;
}

async function lerCorpo(resposta: Response, tipo: string): Promise<string> {
  const leitor = resposta.body?.getReader();
  if (!leitor) return '';
  const pedacos: Uint8Array[] = [];
  let total = 0;
  while (total < BYTES_POR_PAGINA) {
    const { done, value } = await leitor.read();
    if (done || !value) break;
    pedacos.push(value.subarray(0, BYTES_POR_PAGINA - total));
    total += value.length;
  }
  await leitor.cancel().catch(() => undefined);
  const bytes = new Uint8Array(pedacos.reduce((s, p) => s + p.length, 0));
  let pos = 0;
  for (const p of pedacos) {
    bytes.set(p, pos);
    pos += p.length;
  }
  const comeco = String.fromCharCode(...bytes.subarray(0, 2048));
  const letras = /charset\s*=\s*["']?([\w-]+)/i.exec(tipo)?.[1] ?? /charset\s*=\s*["']?([\w-]+)/i.exec(comeco)?.[1] ?? 'utf-8';
  try {
    return new TextDecoder(letras).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

/** Um endereço do site. Segue redirecionamento só dentro dele. Lança se não der. */
async function baixar(endereco: string, dominio: string, deps: Required<Pick<DependenciasDaLeitura, 'buscar' | 'resolver'>>, prazo: number): Promise<Baixado> {
  let url = endereco;
  for (let k = 0; k <= REDIRECIONAMENTOS; k++) {
    const alvo = await assertPublicUrl(url, deps.resolver);
    if (!mesmoSite(alvo, dominio)) throw new ErroDaLeitura(fraseDeFora(semWww(alvo.hostname)));
    const resposta = await deps.buscar(alvo.toString(), {
      redirect: 'manual',
      headers: { 'User-Agent': ROBO, Accept: 'text/html,application/xhtml+xml,application/xml;q=0.8,*/*;q=0.5', 'Accept-Language': 'pt-BR,pt;q=0.9' },
      signal: AbortSignal.timeout(prazo),
    });
    if (resposta.status >= 300 && resposta.status < 400) {
      const para = resposta.headers.get('location');
      await resposta.body?.cancel().catch(() => undefined);
      if (!para) throw new ErroDaLeitura(FRASES.nao_abriu);
      url = new URL(para, alvo).toString();
      continue;
    }
    if (!resposta.ok) {
      await resposta.body?.cancel().catch(() => undefined);
      throw new ErroDaLeitura(`O site respondeu com o erro ${resposta.status}. Confira o endereço.`);
    }
    const tipo = resposta.headers.get('content-type') ?? '';
    return { url: alvo.toString(), tipo, corpo: await lerCorpo(resposta, tipo) };
  }
  throw new ErroDaLeitura(FRASES.nao_abriu);
}

const ehHtml = (b: Baixado) => /html/i.test(b.tipo) || (!b.tipo && /^\s*</.test(b.corpo));

function fraseDoErro(e: unknown): string {
  if (e instanceof ErroDaLeitura) return e.message;
  if (e instanceof OutboundUrlError) return e.reason === 'unresolved' ? FRASES.nao_achei : FRASES.nao_publico;
  return FRASES.nao_abriu;
}

/** Os <loc> de um mapa do site. */
function locais(xml: string): string[] {
  const saida: string[] = [];
  let i = 0;
  while (saida.length < ENDERECOS_DO_MAPA) {
    const a = xml.indexOf('<loc>', i);
    if (a < 0) break;
    const b = xml.indexOf('</loc>', a);
    if (b < 0) break;
    saida.push(entidades(xml.slice(a + 5, b).replace('<![CDATA[', '').replace(']]>', '')).trim());
    i = b + 6;
  }
  return saida;
}

/** A frase que aparece em quase toda página (menu, rodapé) fica só na primeira. */
export function tirarRepetidas(paginas: PaginaDoSite[]): PaginaDoSite[] {
  if (paginas.length < 3) return paginas;
  const vezes = new Map<string, number>();
  for (const p of paginas) for (const l of new Set(p.texto.split('\n'))) vezes.set(l, (vezes.get(l) ?? 0) + 1);
  const jaSaiu = new Set<string>();
  return paginas.map((p) => ({
    ...p,
    texto: p.texto
      .split('\n')
      .filter((l) => {
        if ((vezes.get(l) ?? 0) <= paginas.length / 2) return true;
        if (jaSaiu.has(l)) return false;
        jaSaiu.add(l);
        return true;
      })
      .join('\n'),
  }));
}

/** Lê o site. Nunca lança. */
export async function lerOSite(pedido: PedidoDeLeitura, deps: DependenciasDaLeitura = {}): Promise<ResultadoDaLeitura> {
  const { dominio, maximoDePaginas, maximoDeLetras } = pedido;
  const agora = deps.agora ?? Date.now;
  const rede = { buscar: deps.buscar ?? fetch, resolver: deps.resolver ?? defaultResolver };
  const fim = agora() + TEMPO_TOTAL_MS;
  const prazo = () => Math.max(1, Math.min(TEMPO_POR_PAGINA_MS, fim - agora()));
  if (!dominioValido(dominio)) return { ok: false, motivo: FRASES.invalido };
  if (maximoDeLetras < MINIMO_DE_LETRAS) return { ok: false, motivo: FRASES.sem_espaco };

  // 1. A página inicial.
  let inicio: Baixado | null = null;
  let erro = '';
  const base = semWww(dominio);
  for (const tentativa of [`https://${base}/`, `https://www.${base}/`, `http://${base}/`, `http://www.${base}/`]) {
    try {
      inicio = await baixar(tentativa, dominio, rede, prazo());
      break;
    } catch (e) {
      erro ||= fraseDoErro(e);
    }
  }
  if (!inicio) return { ok: false, motivo: erro || FRASES.nao_abriu };
  if (!ehHtml(inicio)) return { ok: false, motivo: FRASES.sem_texto };

  // 2. O que o site deixa ler, e o mapa dele.
  const origem = new URL(inicio.url).origin;
  let robots: ReturnType<typeof lerRobots> = { regras: [], mapas: [] };
  try {
    const r = await baixar(`${origem}/robots.txt`, dominio, rede, prazo());
    if (!ehHtml(r)) robots = lerRobots(r.corpo);
  } catch {
    // Sem robots.txt: pode ler.
  }
  if (!podeLer(robots.regras, inicio.url)) return { ok: false, motivo: FRASES.proibido };

  const doMapa: string[] = [];
  const mapas = [...robots.mapas, `${origem}/sitemap.xml`].slice(0, 3);
  for (let k = 0; k < mapas.length && k < 8 && doMapa.length < ENDERECOS_DO_MAPA; k++) {
    let endereco: URL;
    try {
      endereco = new URL(mapas[k] ?? '', origem);
    } catch {
      continue;
    }
    if (!mesmoSite(endereco, dominio) || mapas.indexOf(mapas[k] ?? '') !== k) continue;
    try {
      const { corpo } = await baixar(endereco.toString(), dominio, rede, prazo());
      if (corpo.includes('<sitemapindex')) mapas.push(...locais(corpo).slice(0, 5));
      else doMapa.push(...locais(corpo));
    } catch {
      // Sem mapa: os links das páginas bastam.
    }
  }

  // 3. As páginas, na ordem: inicial, links dela, mapa do site, links das outras.
  const vistas = new Set<string>();
  const fila: string[] = [];
  const entrar = (enderecos: string[], de: string) => {
    for (const bruto of enderecos) {
      const url = enderecoParaLer(bruto, de, dominio);
      if (!url) continue;
      const chave = chaveDe(url);
      if (vistas.has(chave)) continue;
      vistas.add(chave);
      if (podeLer(robots.regras, url)) fila.push(url);
    }
  };
  const paginas: PaginaDoSite[] = [];
  const textos = new Set<string>();
  let processador = 0;
  const guardar = (b: Baixado): HtmlLido | null => {
    if (!ehHtml(b)) return null;
    const antes = agora();
    const lido = lerHtml(b.corpo);
    processador += agora() - antes;
    const texto = cortar(lido.texto, LETRAS_POR_PAGINA_DO_SITE);
    if (texto.length >= MINIMO_DE_LETRAS && !textos.has(texto)) {
      textos.add(texto);
      paginas.push({ url: b.url, titulo: lido.titulo, texto });
    }
    return lido;
  };

  vistas.add(chaveDe(inicio.url));
  const home = guardar(inicio);
  entrar(home?.links ?? [], inicio.url);
  entrar(doMapa, origem);
  await deps.aoLer?.(paginas.length);

  let tentativas = 0;
  let demorou = false;
  while (fila.length > 0 && paginas.length < maximoDePaginas && tentativas < maximoDePaginas * 3) {
    if (agora() >= fim || processador > PROCESSADOR_MS) {
      demorou = true;
      break;
    }
    const grupo = fila.splice(0, Math.min(AO_MESMO_TEMPO, maximoDePaginas - paginas.length));
    tentativas += grupo.length;
    const baixados = await Promise.all(grupo.map((url) => baixar(url, dominio, rede, prazo()).catch(() => null)));
    for (const b of baixados) {
      if (!b) continue;
      vistas.add(chaveDe(b.url));
      entrar(guardar(b)?.links ?? [], b.url);
    }
    await deps.aoLer?.(paginas.length);
  }
  const sobrou = fila.length > 0;

  // 4. O que cabe no agente.
  const prontas: PaginaDoSite[] = [];
  let letras = 0;
  let cheio = false;
  for (const p of tirarRepetidas(paginas)) {
    if (p.texto.length < MINIMO_DE_LETRAS) continue;
    const cabem = maximoDeLetras - letras - p.titulo.length;
    if (p.texto.length > cabem) {
      cheio = true;
      if (cabem >= 500) prontas.push({ ...p, texto: cortar(p.texto, cabem) });
      break;
    }
    letras += p.titulo.length + p.texto.length;
    prontas.push(p);
  }
  if (prontas.length === 0) return { ok: false, motivo: cheio ? FRASES.sem_espaco : FRASES.sem_texto };
  const aviso = cheio ? FRASES.cheio : demorou ? FRASES.demorou : sobrou ? FRASES.limite : null;
  return { ok: true, paginas: prontas, aviso };
}
