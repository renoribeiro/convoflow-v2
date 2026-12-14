// =============================================================================
// A ajuda do boleto na página de Ajuda (sessão 3 de 4)
// =============================================================================
// Sem dependências de propósito: featureHelp.ts importa daqui.
//
// A página de Ajuda é a mesma para todos os clientes, então a entrada do boleto
// ('page:boleto') fica oculta nela até a sessão 4 ligar o boleto para todos. O
// painel "?" da própria tela do boleto mostra a ajuda sempre: só quem vê o
// boleto (Conta de teste, hoje) chega a ele.
//
// PARA LIGAR NA SESSÃO 4 (docs/RUNBOOK_boleto.md): o secret BOLETO_LIGADO=true
// e, aqui, BOLETO_NA_AJUDA = true no mesmo dia.
// =============================================================================

export const BOLETO_NA_AJUDA = false;
