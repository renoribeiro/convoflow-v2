/**
 * A leitura do site da Loja (supabase/functions/_shared/ia/site.ts) com um site
 * de mentira: só o domínio escrito, o limite de páginas, o robots.txt, o que
 * cabe no agente e o HTML virando texto. Nada sai para a internet.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  FRASES,
  dominioValido,
  enderecoParaLer,
  lerHtml,
  lerOSite,
  lerRobots,
  mesmoSite,
  podeLer,
  tirarRepetidas,
} from '../../../supabase/functions/_shared/ia/site.ts';

const CORPO = 'Texto da página com letras suficientes para entrar no que o agente sabe. ';
const html = (titulo: string, corpo = '', links: string[] = []) =>
  `<html><head><title>${titulo}</title></head><body><p>${titulo}: ${CORPO}${corpo}</p>${links.map((l) => `<a href="${l}">x</a>`).join('')}</body></html>`;

type Pagina = string | { status?: number; tipo?: string; para?: string; corpo?: string };

/** Um site de mentira: endereço completo → página. O que não está na lista dá 404. */
function site(paginas: Record<string, Pagina>) {
  const pedidos: string[] = [];
  const buscar = vi.fn(async (url: string, init?: RequestInit) => {
    pedidos.push(url);
    expect(init?.redirect).toBe('manual');
    const p = paginas[url];
    if (p === undefined) return new Response('não achei', { status: 404, headers: { 'content-type': 'text/html' } });
    if (typeof p === 'string') return new Response(p, { headers: { 'content-type': 'text/html; charset=utf-8' } });
    return new Response(p.corpo ?? '', { status: p.status ?? 200, headers: { 'content-type': p.tipo ?? 'text/html', ...(p.para ? { location: p.para } : {}) } });
  });
  return { buscar: buscar as unknown as typeof fetch, pedidos };
}
const publico = async () => ['8.8.8.8'];
const ler = (s: ReturnType<typeof site>, mudar: Partial<Parameters<typeof lerOSite>[0]> = {}, deps: Parameters<typeof lerOSite>[1] = {}) =>
  lerOSite({ dominio: 'loja.example', maximoDePaginas: 50, maximoDeLetras: 600_000, ...mudar }, { buscar: s.buscar, resolver: publico, ...deps });

describe('só o domínio que a Loja escreveu', () => {
  it.each([
    ['https://loja.example/x', true],
    ['http://www.loja.example/', true],
    ['https://LOJA.example/', true],
    ['https://blog.loja.example/', false],
    ['https://loja.example.mal.example/', false],
    ['https://malloja.example/', false],
    ['https://loja.example:8443/', false],
    ['ftp://loja.example/', false],
  ])('%s: %s', (url, esperado) => {
    expect(mesmoSite(new URL(url), 'loja.example')).toBe(esperado);
  });

  it('não segue link, mapa nem redirecionamento para fora', async () => {
    const s = site({
      'https://loja.example/': html('Início', '', [
        'https://outro.example/a', '//outro.example/b', 'https://blog.loja.example/c', 'http://169.254.169.254/', 'https://loja.example:9000/d', '/sai', '/fica',
      ]),
      'https://loja.example/sai': { status: 302, para: 'https://outro.example/z' },
      'https://loja.example/fica': html('Fica'),
      'https://loja.example/robots.txt': { tipo: 'text/plain', corpo: 'Sitemap: https://outro.example/mapa.xml' },
      'https://loja.example/sitemap.xml': { tipo: 'application/xml', corpo: '<urlset><url><loc>https://outro.example/q</loc></url><url><loc>https://loja.example/mapa</loc></url></urlset>' },
      'https://loja.example/mapa': html('Do mapa'),
      'https://outro.example/z': html('FORA'),
    });
    const r = await ler(s);
    expect(r.ok && r.paginas.map((p) => p.titulo)).toEqual(['Início', 'Fica', 'Do mapa']);
    expect(s.pedidos.filter((u) => new URL(u).host !== 'loja.example')).toEqual([]);
  });

  it('a página inicial que leva para outro site: diz qual, e não lê', async () => {
    const s = site({ 'https://loja.example/': { status: 301, para: 'https://outra.example/' } });
    const r = await ler(s);
    expect(r).toEqual({ ok: false, motivo: 'Esse endereço leva para outro site (outra.example). Se ele também é da Loja, escreva ele aqui.' });
    expect(s.pedidos.some((u) => u.includes('outra.example'))).toBe(false);
  });

  it('redirecionamento dentro do site (http para https, com www) segue', async () => {
    const s = site({
      'https://loja.example/': { status: 301, para: 'https://www.loja.example/inicio' },
      'https://www.loja.example/inicio': html('Início'),
    });
    const r = await ler(s);
    expect(r.ok && r.paginas.map((p) => p.url)).toEqual(['https://www.loja.example/inicio']);
  });

  it('roda sem parar de redirecionar: desiste', async () => {
    const s = site(Object.fromEntries(['https://', 'https://www.', 'http://', 'http://www.'].map((b) => [`${b}loja.example/`, { status: 302, para: '/' }])));
    expect((await ler(s)).ok).toBe(false);
    expect(s.pedidos.length).toBeLessThanOrEqual(16);
  });

  it('endereço da rede interna: nada é pedido', async () => {
    const s = site({});
    for (const ip of ['10.0.0.1', '127.0.0.1', '169.254.169.254', '::1']) {
      expect(await ler(s, {}, { resolver: async () => [ip] })).toEqual({ ok: false, motivo: FRASES.nao_publico });
    }
    expect(await ler(s, {}, { resolver: async () => [] })).toEqual({ ok: false, motivo: FRASES.nao_achei });
    expect(s.pedidos).toEqual([]);
  });

  it('endereço que não é domínio', async () => {
    for (const d of ['', 'loja', '127.0.0.1', 'loja example', 'http://loja.example', `${'a'.repeat(100)}.example`]) {
      expect(dominioValido(d)).toBe(false);
      expect(await ler(site({}), { dominio: d })).toEqual({ ok: false, motivo: FRASES.invalido });
    }
    expect(dominioValido('loja.com.br')).toBe(true);
  });
});

describe('os limites', () => {
  const grande = (n: number) =>
    site(Object.fromEntries([
      ['https://loja.example/', html('Início', '', Array.from({ length: n }, (_, i) => `/p${i}`))],
      ...Array.from({ length: n }, (_, i) => [`https://loja.example/p${i}`, html(`Página ${i}`)] as const),
    ]));

  it('para em 50 páginas e avisa', async () => {
    const s = grande(80);
    const andou: number[] = [];
    const r = await ler(s, {}, { aoLer: (n) => void andou.push(n) });
    expect(r.ok && r.paginas.length).toBe(50);
    expect(r.ok && r.aviso).toBe(FRASES.limite);
    expect(andou[0]).toBe(1);
    expect(andou.at(-1)).toBe(50);
    expect(Math.max(...andou)).toBe(50);
  });

  it('site pequeno: lê tudo, sem aviso', async () => {
    const r = await ler(grande(4));
    expect(r.ok && r.paginas.length).toBe(5);
    expect(r.ok && r.aviso).toBeNull();
  });

  it('páginas que não abrem não prendem a leitura para sempre', async () => {
    const s = site({ 'https://loja.example/': html('Início', '', Array.from({ length: 400 }, (_, i) => `/sumiu${i}`)) });
    const r = await ler(s, { maximoDePaginas: 5 });
    expect(r.ok && r.paginas.length).toBe(1);
    expect(s.pedidos.length).toBeLessThan(30);
  });

  it('para quando o agente fica cheio', async () => {
    const r = await ler(grande(30), { maximoDeLetras: 500 });
    expect(r.ok && r.aviso).toBe(FRASES.cheio);
    expect(r.ok && r.paginas.reduce((s, p) => s + p.titulo.length + p.texto.length, 0)).toBeLessThanOrEqual(500);
    expect(await ler(grande(3), { maximoDeLetras: 10 })).toEqual({ ok: false, motivo: FRASES.sem_espaco });
  });

  it('para quando demora demais, e fica com o que leu', async () => {
    let t = 0;
    const r = await ler(grande(60), {}, { agora: () => (t += 1500) });
    expect(r.ok && r.paginas.length).toBeGreaterThan(0);
    expect(r.ok && r.paginas.length).toBeLessThan(50);
    expect(r.ok && r.aviso).toBe(FRASES.demorou);
  });

  it('a mesma página com outro endereço conta uma vez', async () => {
    const s = site({
      'https://loja.example/': html('Início', '', ['/a', '/a/', '/a#x', 'http://www.loja.example/a', '/a?utm_source=x', '/']),
      'https://loja.example/a': html('A'),
    });
    const r = await ler(s);
    expect(r.ok && r.paginas.length).toBe(2);
    expect(s.pedidos.filter((u) => u.includes('/a')).length).toBe(1);
  });
});

describe('o que não interessa', () => {
  it.each([
    ['/sobre', 'https://loja.example/sobre'],
    ['/produto?id=3', 'https://loja.example/produto?id=3'],
    ['/produto?id=3&utm_source=x#topo', 'https://loja.example/produto?id=3'],
    ['/foto.JPG', null],
    ['/cardapio.pdf', null],
    ['/carrinho', null],
    ['/minha-conta/pedidos', null],
    ['/wp-admin/', null],
    ['/lista?cor=azul&ordem=preco', null],
    ['mailto:a@example.com', null],
    ['tel:+5585999990201', null],
    ['javascript:void(0)', null],
    ['https://user:senha@loja.example/x', null],
    ['http://[', null],
  ])('%s', (bruto, esperado) => {
    expect(enderecoParaLer(bruto, 'https://loja.example/', 'loja.example')).toBe(esperado);
  });

  it('robots.txt: respeita, com a regra mais comprida mandando', () => {
    const { regras, mapas } = lerRobots('User-agent: *\nDisallow: /privado\nAllow: /privado/ok\nDisallow: /*.php$\n# x\nSitemap: https://loja.example/m.xml');
    const pode = (p: string) => podeLer(regras, `https://loja.example${p}`);
    expect(mapas).toEqual(['https://loja.example/m.xml']);
    expect(pode('/')).toBe(true);
    expect(pode('/privado/x')).toBe(false);
    expect(pode('/privado/ok/y')).toBe(true);
    expect(pode('/a/b.php')).toBe(false);
    expect(pode('/a/b.php?x=1')).toBe(true);
    const nosso = lerRobots('User-agent: OutroBot\nDisallow: /\n\nUser-agent: ConvoFlowBot\nDisallow: /nao\n\nUser-agent: *\nDisallow: /').regras;
    expect(podeLer(nosso, 'https://loja.example/sim')).toBe(true);
    expect(podeLer(nosso, 'https://loja.example/nao/x')).toBe(false);
  });

  it('site que não deixa ler: não lê e explica', async () => {
    const s = site({ 'https://loja.example/': html('Início'), 'https://loja.example/robots.txt': { tipo: 'text/plain', corpo: 'User-agent: *\nDisallow: /' } });
    expect(await ler(s)).toEqual({ ok: false, motivo: FRASES.proibido });
  });

  it.each<[string, Record<string, Pagina>, string]>([
    ['erro do site', { 'https://loja.example/': { status: 503 } }, 'O site respondeu com o erro 503. Confira o endereço.'],
    ['página sem texto', { 'https://loja.example/': '<html><body><div id="root"></div><script>app()</script></body></html>' }, FRASES.sem_texto],
    ['não é página', { 'https://loja.example/': { tipo: 'application/pdf', corpo: '%PDF' } }, FRASES.sem_texto],
  ])('%s', async (_n, paginas, motivo) => {
    expect(await ler(site(paginas))).toEqual({ ok: false, motivo });
  });

  it('nenhuma frase tem hífen ou travessão, fora o endereço', () => {
    for (const f of Object.values(FRASES)) expect(f).not.toMatch(/[-‐‑‒–—―]/);
  });
});

describe('HTML vira o texto que a pessoa lê', () => {
  it('tira código, junta o resto em linhas e decifra os acentos', () => {
    const r = lerHtml(`<!doctype html><HTML><head><title>Sal&atilde;o &amp; Cia</title>
      <meta name="description" content="Corte e escova"><style>p{color:red}</style><script>var a = "<p>não</p>";</script></head>
      <body><!-- comentário <p>não</p> --><h1>Hor&aacute;rio</h1><ul><li>Seg a sex: 9h &#224;s 18h</li><li>S&Aacute;bado</li></ul>
      <p>Um&nbsp;texto   com <b>negrito</b> e 3 < 5</p><noscript>ligue o JavaScript</noscript><svg><title>ícone</title></svg>
      <a href="/a?x=1&amp;y=2">link</a><a href='b.html'>b</a><a href=c>c</a></body></html>`);
    expect(r.titulo).toBe('Salão & Cia');
    expect(r.texto).toBe('Corte e escova\nHorário\nSeg a sex: 9h às 18h\nSÁbado\nUm texto com negrito e 3 < 5\nlinkbc');
    expect(r.links).toEqual(['/a?x=1&y=2', 'b.html', 'c']);
  });

  it('HTML quebrado ou malicioso não trava', () => {
    const antes = Date.now();
    for (const ruim of ['<'.repeat(300_000), '<script>'.repeat(50_000), '<a href="'.repeat(50_000), '<!--'.repeat(80_000), '<p title=\'"'.repeat(50_000), '&#xD800;&#0;&amp'.repeat(20_000)]) {
      expect(typeof lerHtml(ruim).texto).toBe('string');
    }
    expect(Date.now() - antes).toBeLessThan(5_000);
    // eslint-disable-next-line no-control-regex
    expect(lerHtml('<p>a\u0000b&#0;c&#xD800;</p>').texto).not.toMatch(/[\u0000\ud800]/);
  });

  it('página grande é rápida: cabe no tempo de processador do servidor', () => {
    const pagina = html('Grande', '<div class="x"><span>Produto novo</span> <a href="/p">ver</a></div>'.repeat(10_000));
    const antes = performance.now();
    lerHtml(pagina);
    expect(performance.now() - antes).toBeLessThan(1_500);
  });

  it('menu e rodapé que repetem em toda página ficam uma vez só', () => {
    const p = (n: number) => ({ url: `u${n}`, titulo: `T${n}`, texto: `Menu\nAssunto ${n}\nRua das Flores` });
    expect(tirarRepetidas([p(1), p(2), p(3)]).map((x) => x.texto)).toEqual(['Menu\nAssunto 1\nRua das Flores', 'Assunto 2', 'Assunto 3']);
    expect(tirarRepetidas([p(1), p(2)]).map((x) => x.texto)).toEqual([p(1).texto, p(2).texto]);
  });

  it('lê site antigo em latin1', async () => {
    const bytes = Uint8Array.from([...`<html><head><meta charset="iso-8859-1"><title>Promoção</title></head><body><p>${CORPO.normalize('NFC')}</p></body></html>`].map((c) => c.charCodeAt(0)));
    const buscar = (async (url: string) =>
      url === 'https://loja.example/' ? new Response(bytes, { headers: { 'content-type': 'text/html' } }) : new Response('', { status: 404 })) as unknown as typeof fetch;
    const r = await ler({ buscar, pedidos: [] });
    expect(r.ok && r.paginas[0]?.titulo).toBe('Promoção');
  });
});
