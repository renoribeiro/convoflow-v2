/**
 * Caminho da página que pode ir para um registro de erro (checkup 2026-12,
 * S11). Só o caminho: o endereço completo leva `?code=`, `#access_token=` e
 * outros códigos de acesso (a tela de definir senha recebe o link do email).
 * Pedaço do caminho que parece email, id, chave ou código vira um marcador.
 */
const EMAIL = /@|%40/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const NUMERO_LONGO = /^\+?\d{6,}$/;
const PARECE_CHAVE = /^(sb_|sk_|pk_|rk_|whsec_|eyJ)|[A-Za-z0-9_-]{24,}/;

function limparPedaco(pedaco: string): string {
  if (!pedaco) return pedaco;
  if (EMAIL.test(pedaco)) return ':email';
  if (UUID.test(pedaco)) return ':id';
  if (NUMERO_LONGO.test(pedaco)) return ':numero';
  if (PARECE_CHAVE.test(pedaco)) return ':codigo';
  return pedaco;
}

export function caminhoLimpo(endereco: string | null | undefined): string {
  if (!endereco) return '/';
  let caminho = endereco;
  try {
    caminho = new URL(endereco, 'https://exemplo.invalid').pathname;
  } catch {
    caminho = endereco.split(/[?#]/)[0] ?? '/';
  }
  const limpo = caminho
    .split('/')
    .map(limparPedaco)
    .join('/');
  return limpo.length > 200 ? `${limpo.slice(0, 200)}…` : limpo || '/';
}
