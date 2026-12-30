/**
 * Os tipos de relatório que a aba "Criar" oferece. O modelo salvo guarda o
 * escolhido em config.reportType; a coluna type é sempre 'dashboard' e não
 * diz nada à pessoa (checkup 2026-12, T17). Lista, janela "Ver" e "Criar"
 * leem daqui.
 */
export const TIPOS_DE_RELATORIO = [
  { value: 'general', label: 'Geral' },
  { value: 'conversations', label: 'Conversas' },
  { value: 'campaigns', label: 'Campanhas' },
  { value: 'funnel', label: 'Funil de Vendas' },
] as const;

/** Nome do tipo de um modelo salvo. Sem tipo guardado vale Geral, como no "Gerar". */
export function nomeDoTipoDoModelo(config: unknown): string {
  const tipo = (config as { reportType?: unknown } | null | undefined)?.reportType;
  return TIPOS_DE_RELATORIO.find((t) => t.value === tipo)?.label ?? 'Geral';
}
