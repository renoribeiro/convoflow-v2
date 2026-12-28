/**
 * Erro de leitura nunca vira lista vazia, 0 ou "nenhum" (lotes B e E do
 * checkup 2026-12, achado T02).
 *
 * Varre o src (fora testes) atrás de três jeitos de esconder uma falha:
 *
 *   A. `const { data: x = [] } = useAlgo(...)` sem `isError`, `error` nem
 *      `falhou` na mesma desestruturação: a tela recebe [] quando a leitura
 *      falha e não tem como saber.
 *   B. `if (error) { ... return [] }` (ou 0, {}, Map/Set vazio) sem `throw`:
 *      a função de leitura engole o erro e devolve "vazio".
 *   C. `catch { ... return [] }` sem `throw`: o mesmo, por exceção.
 *
 * Como consertar: a leitura lança (`throw error`), a tela guarda a consulta
 * inteira (`const leitura = useAlgo()`) e mostra `<ErroAoCarregar />` quando
 * `falhouSemDado(leitura)`, na ordem carregando, erro, vazio, lista.
 *
 * `catch` de `JSON.parse` não conta: é leitura de texto, não do servidor.
 * O que sobra e é de propósito está em EXCECOES, com o motivo. Exceção nova
 * passa por revisão no PR, como qualquer código.
 *
 * Limite conhecido: `consulta.data ?? []` sem olhar `isError` não é pego
 * aqui (precisaria seguir a variável). A revisão de tela cobre esse caso.
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

type Regra = 'A' | 'B' | 'C';
interface Achado {
  regra: Regra;
  arquivo: string;
  linha: number;
  trecho: string;
}

/** Arquivo + regra + um pedaço do trecho que identifica o caso sem número de linha. */
interface Excecao {
  arquivo: string;
  regra: Regra;
  contem: string;
  motivo: string;
}

const EXCECOES: Excecao[] = [
  {
    arquivo: 'src/hooks/useContactLinks.ts',
    regra: 'B',
    contem: 'Vínculos de contato indisponíveis',
    motivo:
      'Degradação de propósito: sem os vínculos, cada contato aparece sozinho na lista, que continua inteira e verdadeira. Nenhuma tela mostra "nenhum vínculo" por causa disso.',
  },
  {
    arquivo: 'src/pages/Contacts.tsx',
    regra: 'A',
    contem: 'useContactLinks',
    motivo: 'Mesma leitura de cima (useContactLinks), que já devolve [] de propósito quando falha.',
  },
];

const VAZIO = /return\s+(?:\[\]|0|\{\s*\}|new Map\(\)|new Set\(\)|\{\s*\w+\s*:\s*\[\]\s*[,}])/;

function bloco(texto: string, inicio: number): string {
  let profundidade = 0;
  for (let j = inicio; j < texto.length; j++) {
    const c = texto[j];
    if (c === '{') profundidade++;
    else if (c === '}') {
      profundidade--;
      if (profundidade === 0) return texto.slice(inicio, j + 1);
    }
  }
  return texto.slice(inicio);
}

const linhaDe = (texto: string, indice: number) => texto.slice(0, indice).split('\n').length;
const resumo = (s: string) => s.replace(/\s+/g, ' ').slice(0, 120);

/** O detector. As amostras no fim do arquivo provam que ele acusa. */
function procurar(textoBruto: string, arquivo: string): Achado[] {
  const texto = textoBruto.replace(/\r\n/g, '\n');
  const achados: Achado[] = [];

  const reA = /const\s*\{([^}]*\bdata\s*(?::\s*\w+)?\s*=\s*(?:\[\]|\{\}|0)[^}]*)\}\s*=\s*(use\w+)\s*(?:<[^>]*>)?\(/g;
  for (let m = reA.exec(texto); m; m = reA.exec(texto)) {
    if (/isError|\berror\b|falhou/.test(m[1] ?? '')) continue;
    achados.push({ regra: 'A', arquivo, linha: linhaDe(texto, m.index), trecho: resumo(m[0]) });
  }

  const reB = /if\s*\(\s*[\w.?]*\b(?:error|err|\w+Error)\b[\w.?]*\s*\)\s*/g;
  for (let m = reB.exec(texto); m; m = reB.exec(texto)) {
    const k = m.index + m[0].length;
    const corpo = texto[k] === '{' ? bloco(texto, k) : texto.slice(k, texto.indexOf('\n', k));
    if (VAZIO.test(corpo) && !/\bthrow\b/.test(corpo)) {
      achados.push({ regra: 'B', arquivo, linha: linhaDe(texto, m.index), trecho: resumo(m[0] + corpo) });
    }
  }

  const reC = /catch\s*(?:\(\s*\w*\s*\))?\s*\{/g;
  for (let m = reC.exec(texto); m; m = reC.exec(texto)) {
    const corpo = bloco(texto, m.index + m[0].length - 1);
    if (!VAZIO.test(corpo) || /\bthrow\b/.test(corpo)) continue;
    // Fallback de JSON.parse logo antes: leitura de texto, não falha do servidor.
    if (/JSON\.parse\(/.test(texto.slice(Math.max(0, m.index - 250), m.index))) continue;
    achados.push({ regra: 'C', arquivo, linha: linhaDe(texto, m.index), trecho: resumo(corpo) });
  }

  return achados;
}

const RAIZ = process.cwd();

function arquivosDoSrc(dir: string, lista: string[] = []): string[] {
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) {
      if (nome === 'test') continue;
      arquivosDoSrc(caminho, lista);
    } else if (/\.(ts|tsx)$/.test(nome) && !/\.(test|spec)\.tsx?$/.test(nome) && !nome.endsWith('.d.ts')) {
      lista.push(caminho);
    }
  }
  return lista;
}

const ehExcecao = (a: Achado) =>
  EXCECOES.some((e) => e.arquivo === a.arquivo && e.regra === a.regra && a.trecho.includes(e.contem));

describe('erro de leitura nunca vira vazio', () => {
  const achados = arquivosDoSrc(join(RAIZ, 'src')).flatMap((caminho) =>
    procurar(readFileSync(caminho, 'utf8'), relative(RAIZ, caminho).split(sep).join('/')),
  );

  it('nenhum lugar do src esconde a falha de uma leitura', () => {
    const novos = achados.filter((a) => !ehExcecao(a)).map((a) => `${a.regra} ${a.arquivo}:${a.linha}  ${a.trecho}`);
    expect(novos, 'Leitura que falha virou vazio. Lance o erro e mostre <ErroAoCarregar />, ou registre a exceção com o motivo.').toEqual([]);
  });

  it('toda exceção ainda existe e tem motivo (exceção velha sai da lista)', () => {
    for (const e of EXCECOES) {
      expect(e.motivo.length, `${e.arquivo}: motivo curto demais`).toBeGreaterThan(30);
      const casou = achados.some((a) => a.arquivo === e.arquivo && a.regra === e.regra && a.trecho.includes(e.contem));
      expect(casou, `Exceção sem uso: ${e.arquivo} (${e.regra}, "${e.contem}"). Tire da lista.`).toBe(true);
    }
  });
});

describe('o detector acusa os jeitos antigos (amostras de antes do lote E)', () => {
  it('A: desestruturação que joga fora o erro', () => {
    const antes = "const { data: usersWithEmails = [], isLoading } = useAdminUsersList(true);";
    expect(procurar(antes, 'x.tsx').map((a) => a.regra)).toEqual(['A']);
    const depois = "const { data: tags = [], isLoading, isError } = useTags();";
    expect(procurar(depois, 'x.tsx')).toEqual([]);
  });

  it('B: if (error) que devolve lista vazia, mesmo com objeto no meio', () => {
    const antes = `
      const { data, error } = await supabase.from('report_executions').select('*');
      if (error) {
        logger.warn('Histórico indisponível', { code: error.code });
        return [];
      }`;
    expect(procurar(antes, 'x.ts').map((a) => a.regra)).toEqual(['B']);
    const curto = "if (error) return [];";
    expect(procurar(curto, 'x.ts').map((a) => a.regra)).toEqual(['B']);
    const depois = "if (error) { logger.warn('x', { code: error.code }); throw error; }";
    expect(procurar(depois, 'x.ts')).toEqual([]);
  });

  it('C: catch que devolve vazio, mas não o fallback de JSON.parse', () => {
    const antes = "try { const r = await buscar(); return r; } catch (error) { console.error(error); return []; }";
    expect(procurar(antes, 'x.ts').map((a) => a.regra)).toEqual(['C']);
    const parse = "try { return JSON.parse(texto); } catch { return {}; }";
    expect(procurar(parse, 'x.ts')).toEqual([]);
    const nulo = "try { return await buscar(); } catch { return null; }";
    expect(procurar(nulo, 'x.ts')).toEqual([]);
  });
});
