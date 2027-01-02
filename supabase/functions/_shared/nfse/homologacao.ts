// =============================================================================
// nfse/homologacao.ts — projeto de teste só fala com a HOMOLOGAÇÃO da NFS-e
// =============================================================================
// Sem Deno e sem rede: o Vitest importa (src/lib/nfse/revendaNota.test.ts).
//
// Regra (Revenda, 01/12/2026): fora do Supabase da produção, a nota fiscal só
// pode usar a homologação do Sistema Nacional (produção restrita). Qualquer
// tentativa de usar o ambiente de produção é recusada AQUI, no código, antes
// de qualquer chamada:
//   - NFSE_AMBIENTE tem de ser 'restrita';
//   - NFSE_FUNCAO_URL não pode ser o site da produção (que fala com a Sefin de
//     produção) nem um endereço da Sefin ou do ADN de produção;
//   - a leitura diária dos dados de Fortaleza em produção (ação
//     parametros_producao, que vai ao ADN de produção) não é feita.
// No Supabase da produção nada disto vale: o comportamento é o de sempre.
// A função da Vercel tem a trava dela (api/_lib/nfse/acoes.js, soHomologacao).
// =============================================================================

/** O projeto do Supabase da produção. Só nele a nota pode ir para a produção. */
export const REF_DA_PRODUCAO = 'pqjkuwyshybxldzpfbbs';

/** Endereços que levam à produção da NFS-e: o site da produção e a Sefin/ADN de produção. */
const HOSTS_DA_PRODUCAO = ['convoflow.com.br', 'sefin.nfse.gov.br', 'adn.nfse.gov.br'];

export function projetoDeProducao(supabaseUrl: string | null | undefined): boolean {
  return typeof supabaseUrl === 'string' && supabaseUrl.includes(REF_DA_PRODUCAO);
}

function hostDe(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** Endereço que leva à produção da NFS-e (o host ou qualquer subdomínio dele). */
export function enderecoDaProducao(url: string): boolean {
  const host = hostDe(url);
  if (!host) return true; // sem saber para onde vai, conta como produção
  return HOSTS_DA_PRODUCAO.some((h) => host === h || host.endsWith(`.${h}`));
}

/**
 * Motivo da recusa num projeto que só pode usar a homologação; null = pode
 * seguir. Quem chama decide se o projeto é de teste (projetoDeProducao).
 */
export function recusaDaHomologacao(cfg: { ambiente: string | null | undefined; funcaoUrl: string }): string | null {
  if (cfg.ambiente !== 'restrita') {
    return 'projeto de teste: NFSE_AMBIENTE tem de ser restrita (homologação); a produção é recusada';
  }
  if (enderecoDaProducao(cfg.funcaoUrl)) {
    return 'projeto de teste: NFSE_FUNCAO_URL aponta para a produção; só a função do site de teste é aceita';
  }
  return null;
}
