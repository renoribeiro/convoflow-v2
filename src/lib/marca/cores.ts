/**
 * Cores da marca de uma Revenda nas variáveis do CSS (src/index.css).
 *
 * A Revenda escolhe duas cores: a principal (no lugar da lima: botões,
 * destaques, item ativo do menu) e a secundária (no lugar do lilás). Cada uma
 * é usada de dois jeitos, e cada jeito passa pela mesma regra de contraste das
 * etiquetas (src/lib/cores/tintaLegivel.ts, mínimo 4,6:1):
 *
 * - FUNDO cheio, com texto por cima: o texto é escuro ou branco, o que der
 *   mais contraste. Se nenhum dos dois passa, a cor do fundo é escurecida ou
 *   clareada só até passar (o que mudar menos).
 * - TEXTO na cor da marca (`text-primary`, `text-accent`): a cor é escurecida
 *   no tema claro e clareada no escuro só até passar sobre o fundo mais
 *   difícil de cada tema.
 *
 * Toda cor usada diferente da escolhida vira um aviso para o Superadmin, na
 * tela de marcas. A marca padrão (ConvoFlow) não passa por aqui: o CSS dela
 * fica exatamente como está.
 *
 * Arquivo puro, com import relativo e extensão: o servidor também importa
 * (supabase/functions/_shared/marca-do-servidor.ts, cores dos emails da F3).
 */
import {
  ajustarAteContraste,
  contrasteEntre,
  CONTRASTE_MINIMO,
  deslocarLuz,
  hexParaTrioHsl,
  misturarHex,
  normalizarHex,
  trioHslParaHex,
} from '../cores/tintaLegivel.ts';

const hex = (trio: string) => trioHslParaHex(trio) as string;

/** Texto escuro da marca padrão (--foreground do tema claro). */
const TEXTO_ESCURO = hex('52 50% 9%');
const BRANCO = '#ffffff';
const CREME = hex('60 50% 95%');
/** O fundo claro mais difícil para texto colorido (--muted do tema claro). */
const FUNDO_DIFICIL_CLARO = hex('69 24% 90%');
/** O fundo escuro mais claro (--muted do tema escuro). */
const FUNDO_DIFICIL_ESCURO = hex('60 12% 16%');
/** Cartão do tema escuro (--card). */
const CARTAO_ESCURO = hex('55 18% 11%');

export type QualCor = 'primaria' | 'secundaria';

export interface AvisoDeCor {
  cor: QualCor;
  /** Onde a cor ajustada aparece, em palavras da tela. */
  onde: string;
  escolhida: string;
  usada: string;
  /** `true` quando o próprio fundo mudou (a marca fica visivelmente diferente). */
  fundo: boolean;
}

interface Pintura {
  fundo: string;
  textoSobreFundo: string;
  tintaClara: string;
  tintaEscura: string;
}

export interface CoresDaMarca {
  /** Variáveis para `:root` (tema claro). Valores em trio HSL. */
  claro: Record<string, string>;
  /** Variáveis para `.dark`. */
  escuro: Record<string, string>;
  /** Variáveis para `.superficie-lima` (a faixa na cor principal nos dois temas). */
  superficie: Record<string, string>;
  /** Cor da barra do navegador (meta theme-color). */
  corDoTema: string;
  avisos: AvisoDeCor[];
  /** As cores finais, para a prévia. */
  primaria: Pintura;
  secundaria: Pintura;
}

/** Fundo cheio: escolhe o texto e, se preciso, ajusta o fundo. */
function fundoComTexto(cor: string): { fundo: string; texto: string } {
  const comEscuro = contrasteEntre(cor, TEXTO_ESCURO) ?? 0;
  const comBranco = contrasteEntre(cor, BRANCO) ?? 0;
  if (Math.max(comEscuro, comBranco) >= CONTRASTE_MINIMO) {
    return { fundo: cor, texto: comEscuro >= comBranco ? TEXTO_ESCURO : BRANCO };
  }
  // Nenhum passa: clareia até o escuro passar, ou escurece até o branco passar.
  const clareado = ajustarAteContraste(cor, TEXTO_ESCURO, 0.02) as string;
  const escurecido = ajustarAteContraste(cor, BRANCO, -0.02) as string;
  // O que mudar menos: o mais parecido com a cor escolhida.
  const distancia = (a: string) => contrasteEntre(a, cor) ?? Number.POSITIVE_INFINITY;
  return distancia(clareado) <= distancia(escurecido)
    ? { fundo: clareado, texto: TEXTO_ESCURO }
    : { fundo: escurecido, texto: BRANCO };
}

function pintar(cor: string): Pintura {
  const { fundo, texto } = fundoComTexto(cor);
  return {
    fundo,
    textoSobreFundo: texto,
    tintaClara: ajustarAteContraste(cor, FUNDO_DIFICIL_CLARO, -0.02) as string,
    tintaEscura: ajustarAteContraste(cor, FUNDO_DIFICIL_ESCURO, 0.02) as string,
  };
}

const trio = (c: string) => hexParaTrioHsl(c) as string;

/**
 * Variáveis do CSS e avisos para as duas cores escolhidas. Devolve `null`
 * quando alguma não é código de cor (#rrggbb).
 */
export function calcularCoresDaMarca(primariaEscolhida: string, secundariaEscolhida: string): CoresDaMarca | null {
  const p0 = normalizarHex(primariaEscolhida);
  const s0 = normalizarHex(secundariaEscolhida);
  if (!p0 || !s0) return null;
  const p = pintar(p0);
  const s = pintar(s0);

  const avisos: AvisoDeCor[] = [];
  const conferir = (cor: QualCor, escolhida: string, usada: string, onde: string, fundo = false) => {
    if (usada !== escolhida) avisos.push({ cor, onde, escolhida, usada, fundo });
  };
  conferir('primaria', p0, p.fundo, 'Fundo dos botões e do item ativo do menu', true);
  conferir('primaria', p0, p.tintaClara, 'Texto na cor principal, tema claro');
  conferir('primaria', p0, p.tintaEscura, 'Texto na cor principal, tema escuro');
  conferir('secundaria', s0, s.fundo, 'Fundo dos destaques secundários', true);
  conferir('secundaria', s0, s.tintaClara, 'Texto na cor secundária, tema claro');
  conferir('secundaria', s0, s.tintaEscura, 'Texto na cor secundária, tema escuro');

  // Degradê da marca: a segunda parada se afasta do texto (mais contraste).
  const segundaParada = deslocarLuz(p.fundo, p.textoSobreFundo === BRANCO ? -0.06 : 0.06) as string;
  const degrade = `linear-gradient(135deg, hsl(${trio(p.fundo)}), hsl(${trio(segundaParada)}))`;

  // Faixas suaves na cor principal (fundo claro de destaque, item do menu).
  const suaveClaro = misturarHex(p0, BRANCO, 0.18) as string;
  const textoNoSuaveClaro = ajustarAteContraste(p0, suaveClaro, -0.02) as string;
  const secundariaClara = misturarHex(s0, BRANCO, 0.12) as string;
  const textoNaSecundariaClara = ajustarAteContraste(s0, secundariaClara, -0.02) as string;
  const secundariaEscura = misturarHex(s0, CARTAO_ESCURO, 0.25) as string;
  const textoNaSecundariaEscura =
    (contrasteEntre(CREME, secundariaEscura) ?? 0) >= CONTRASTE_MINIMO ? CREME : BRANCO;

  const comuns = {
    '--primary': trio(p.fundo),
    '--brand-primary': trio(p.fundo),
    '--sidebar-primary': trio(p.fundo),
    '--primary-foreground': trio(p.textoSobreFundo),
    '--sidebar-primary-foreground': trio(p.textoSobreFundo),
    '--accent': trio(s.fundo),
    '--brand-secondary': trio(s.fundo),
    '--accent-foreground': trio(s.textoSobreFundo),
    '--gradient-primary': degrade,
  };

  const claro: Record<string, string> = {
    ...comuns,
    '--primary-ink': trio(p.tintaClara),
    '--brand-light': trio(misturarHex(p0, BRANCO, 0.22) as string),
    '--brand-dark': trio(p.tintaClara),
    '--sidebar-accent': trio(suaveClaro),
    '--sidebar-accent-foreground': trio(textoNoSuaveClaro),
    '--accent-ink': trio(s.tintaClara),
    '--info-ink': trio(s.tintaClara),
    '--secondary': trio(secundariaClara),
    '--secondary-foreground': trio(textoNaSecundariaClara),
    '--ring': trio(s.tintaClara),
    '--sidebar-ring': trio(s.tintaClara),
  };

  const escuro: Record<string, string> = {
    ...comuns,
    '--primary-ink': trio(p.tintaEscura),
    '--brand-light': trio(misturarHex(p0, CARTAO_ESCURO, 0.3) as string),
    '--brand-dark': trio(misturarHex(p0, CARTAO_ESCURO, 0.45) as string),
    '--accent-ink': trio(s.tintaEscura),
    '--info-ink': trio(s.tintaEscura),
    '--secondary': trio(secundariaEscura),
    '--secondary-foreground': trio(textoNaSecundariaEscura),
    '--ring': trio(p.fundo),
    '--sidebar-ring': trio(p.fundo),
  };

  // Dentro da faixa na cor principal, todo texto usa a cor do texto sobre ela
  // (a lima pedia tintas escuras; uma cor escura pede texto branco).
  const mudo = misturarHex(p.textoSobreFundo, p.fundo, 0.78) as string;
  const textoMudo = (contrasteEntre(mudo, p.fundo) ?? 0) >= CONTRASTE_MINIMO ? mudo : p.textoSobreFundo;
  const t = trio(p.textoSobreFundo);
  const superficie: Record<string, string> = {
    '--foreground': t,
    '--muted-foreground': trio(textoMudo),
    '--primary-ink': t,
    '--accent-ink': t,
    '--info-ink': t,
    '--success-ink': t,
    '--warning-ink': t,
    '--destructive-ink': t,
  };

  return { claro, escuro, superficie, corDoTema: p.fundo, avisos, primaria: p, secundaria: s };
}

/**
 * Fundo e texto de cada tema, para a prévia da tela de marcas ficar igual
 * nos dois temas do próprio Superadmin (os valores do src/index.css).
 */
export const BASE_DA_PREVIA: Record<'claro' | 'escuro', Record<string, string>> = {
  claro: {
    '--background': '60 50% 95%',
    '--foreground': '52 50% 9%',
    '--card': '0 0% 100%',
    '--card-foreground': '52 50% 9%',
    '--muted': '69 24% 90%',
    '--muted-foreground': '69 28% 32%',
    '--border': '60 16% 84%',
    '--sidebar-background': '60 45% 97%',
    '--sidebar-foreground': '52 30% 20%',
  },
  escuro: {
    '--background': '60 22% 7%',
    '--foreground': '60 50% 95%',
    '--card': '55 18% 11%',
    '--card-foreground': '60 50% 95%',
    '--muted': '60 12% 16%',
    '--muted-foreground': '60 16% 66%',
    '--border': '60 12% 20%',
    '--sidebar-background': '55 18% 11%',
    '--sidebar-foreground': '60 40% 90%',
  },
};

/** Exemplos dos campos de cor (o placeholder do formulário). */
export const EXEMPLO_COR_PRIMARIA = '#1e6fd9';
export const EXEMPLO_COR_SECUNDARIA = '#f59e0b';

/** O bloco de CSS que o site injeta para a marca. */
export function cssDaMarca(cores: CoresDaMarca): string {
  const bloco = (seletor: string, vars: Record<string, string>) =>
    `${seletor}{${Object.entries(vars).map(([k, v]) => `${k}:${v};`).join('')}}`;
  return [
    bloco(':root', cores.claro),
    bloco('.dark', cores.escuro),
    bloco('.superficie-lima', cores.superficie),
  ].join('\n');
}
