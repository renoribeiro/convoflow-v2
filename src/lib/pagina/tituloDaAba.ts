import { telaDoCaminho } from '@/lib/access/telas';
import { API_DOCS_PATH } from '@/lib/api/release';

/**
 * Título da aba do navegador (checkup T22): "Conversas · ConvoFlow", para a
 * pessoa saber qual aba é qual com várias abertas. A página inicial mantém o
 * título do index.html (é o que o Google mostra).
 *
 * O nome do site é configurável: a revenda (feat/revenda, lib/marca) chama
 * definirNomeDoSite(nome da marca) uma vez ao abrir, e todo título passa a
 * levar a marca dela.
 */
let nomeDoSite = 'ConvoFlow';
let telaAtual: string | null = null;
let tituloInicial: string | null = null;

const PUBLICAS: Record<string, string> = {
  '/auth': 'Entrar',
  '/login': 'Entrar',
  '/cadastro': 'Cadastro',
  '/definir-senha': 'Definir senha',
  '/terms-of-service': 'Termos de Uso',
  '/privacy-policy': 'Política de Privacidade',
  '/exclusao-de-dados': 'Exclusão de dados',
  [API_DOCS_PATH]: 'API e integrações',
};

/** Nome da tela de um caminho; null na página inicial. */
export function nomeDaTelaDoCaminho(pathname: string): string | null {
  const caminho = pathname.replace(/\/+$/, '') || '/';
  if (caminho === '/') return null;
  if (PUBLICAS[caminho]) return PUBLICAS[caminho];
  if (caminho === '/dashboard' || caminho.startsWith('/dashboard/')) {
    if (/^\/dashboard\/chatbots\/[^/]+\/builder$/.test(caminho)) return 'Construtor de chatbot';
    return telaDoCaminho(caminho)?.nome ?? 'Página não encontrada';
  }
  return 'Página não encontrada';
}

export function montarTitulo(tela: string | null): string {
  return tela ? `${tela} · ${nomeDoSite}` : tituloInicial ?? nomeDoSite;
}

/** O título que a aba deve ter agora (o aviso de mensagem nova volta para ele). */
export function tituloAtual(): string {
  return montarTitulo(telaAtual);
}

function aplicar() {
  if (typeof document !== 'undefined') document.title = tituloAtual();
}

export function definirTelaDoTitulo(tela: string | null) {
  if (tituloInicial === null && typeof document !== 'undefined') tituloInicial = document.title;
  telaAtual = tela;
  aplicar();
}

export function definirNomeDoSite(nome: string) {
  nomeDoSite = nome;
  aplicar();
}
