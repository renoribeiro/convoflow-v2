// =============================================================================
// A ajuda do boleto na página de Ajuda (ligada em 2026-12-17)
// =============================================================================
// Sem dependências de propósito: featureHelp.ts importa daqui.
//
// O boleto vale para todos os clientes desde 2026-12-17: a entrada
// 'page:boleto' aparece na página de Ajuda (só para o Gerente, pela regra
// dela), e as entradas da assinatura e da tela de bloqueio falam dele.
//
// PARA DESLIGAR (docs/RUNBOOK_boleto.md): tire o secret BOLETO_LIGADO e, aqui,
// BOLETO_NA_AJUDA = false no mesmo dia. Quem já tem boleto continua vendo o
// quadro e o painel "?" da própria tela.
// =============================================================================

export const BOLETO_NA_AJUDA: boolean = true;
