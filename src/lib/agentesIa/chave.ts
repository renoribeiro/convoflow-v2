// =============================================================================
// A chave dos Agentes de IA no site
// =============================================================================
// Fase 1 (2026-12-09): só o cadastro, sem IA. A página "Agentes de IA" aparece
// SÓ para quem as duas chaves deixam:
//
//   1. esta, a chave do site (AGENTES_IA_LIGADO). Desligada (false), a página
//      some para todo mundo, superadmin inclusive: menu, busca rápida, rota e
//      ajuda;
//   2. a lista de Lojas liberadas no banco (public.agentes_ia_lojas, só o
//      superadmin muda, por SQL: docs/RUNBOOK_agentes_ia.md). Ligada aqui, a
//      página aparece para o superadmin e para quem é de uma Loja liberada (o
//      Gerente, quando a Conta dele tem alguma Loja liberada).
//
// O banco é a trava de verdade: Loja fora da lista não lê nem grava agente,
// mesmo chamando o servidor direto (public.agentes_ia_alcance).
//
// Enquanto a IA não for escolhida, nenhum agente liga: o botão "Ligar" fica
// desligado e o banco recusa (agentes_ia_desligado_ate_o_piloto).
// =============================================================================

export const AGENTES_IA_LIGADO = true;

/** Nome da coisa, como o glossário escreve (docs/GLOSSARIO_UX.md). Nunca "agente" sozinho: agente é o Atendente. */
export const NOME_DO_RECURSO = 'Agentes de IA';
