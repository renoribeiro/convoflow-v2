// =============================================================================
// A chave de venda do complemento Agentes de IA (fase 5)
// =============================================================================
// DESLIGADA (false), que é o estado de hoje: o Gerente não vê o cartão "Agentes
// de IA" em Configurações › Assinatura. Quem liga o complemento é o superadmin,
// em Admin › Ajustes de IA.
//
// PARA LIGAR, as duas chaves juntas (docs/RUNBOOK_agentes_ia.md):
//   1. aqui, AGENTES_IA_ADDON_RELEASED = true;
//   2. no Supabase, o secret AGENTES_IA_ADDON_ENABLED = true (a função
//      agentes-ia-complemento é a trava de verdade).
// E o preço precisa estar salvo em Ajustes de IA: sem ele o cartão não aparece.
// =============================================================================

export const AGENTES_IA_ADDON_RELEASED = false;
