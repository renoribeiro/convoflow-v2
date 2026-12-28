/**
 * Mover um cartão de etapa no Funil: UMA regra para os três caminhos.
 *
 * Arrastar com o mouse, arrastar com o dedo (toque longo), arrastar com o
 * teclado (espaço, setas, espaço) e o item "Mover para etapa" do menu do
 * cartão passam todos por `decidirMovimento`. Quem decide se a pessoa PODE
 * mover é o banco (RLS de `contacts`); a tela só não oferece o que não faz
 * sentido (mesma etapa, etapa que não existe mais, cartão que sumiu).
 */

export interface EtapaComLeads {
  id: string;
  name: string;
  leads: ReadonlyArray<{ id: string; name?: string }>;
}

/** Etapa em que o cartão está hoje (ou null se ele não está no quadro). */
export function etapaDoLead(etapas: ReadonlyArray<EtapaComLeads>, leadId: string): string | null {
  for (const etapa of etapas) {
    if (etapa.leads.some((l) => l.id === leadId)) return etapa.id;
  }
  return null;
}

/**
 * Etapa de um alvo de soltura: a própria coluna, ou a coluna do cartão sobre
 * o qual o cartão foi solto (soltar em cima de outro cartão = ir para a etapa
 * dele).
 */
export function etapaDoAlvo(etapas: ReadonlyArray<EtapaComLeads>, alvoId: string): string | null {
  if (etapas.some((e) => e.id === alvoId)) return alvoId;
  return etapaDoLead(etapas, alvoId);
}

export interface Movimento {
  leadId: string;
  de: string;
  para: string;
}

/**
 * O movimento que vale, ou null quando não há o que gravar: cartão fora do
 * quadro, etapa de destino que não existe, ou destino igual à etapa atual.
 */
export function decidirMovimento(
  etapas: ReadonlyArray<EtapaComLeads>,
  leadId: string,
  destinoId: string | null | undefined,
): Movimento | null {
  if (!destinoId) return null;
  if (!etapas.some((e) => e.id === destinoId)) return null;
  const de = etapaDoLead(etapas, leadId);
  if (!de || de === destinoId) return null;
  return { leadId, de, para: destinoId };
}

/** Nome da etapa para texto na tela e para o leitor de tela. */
export function nomeDaEtapa(etapas: ReadonlyArray<EtapaComLeads>, etapaId: string | null): string | null {
  if (!etapaId) return null;
  return etapas.find((e) => e.id === etapaId)?.name ?? null;
}
