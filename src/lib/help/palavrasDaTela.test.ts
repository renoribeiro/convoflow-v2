/**
 * Palavras que a pessoa vê na tela, conferidas com o glossário (checkup
 * 2026-12, recorte de C42, C43 e C45). Só o que aparece na tela: textos do
 * servidor, nomes de coluna do CSV e identificadores de código ficam fora.
 *
 * Cada caso diz o arquivo, a frase antiga, que não pode voltar, e a nova.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ler = (arquivo: string) => readFileSync(resolve(process.cwd(), arquivo), 'utf8');

const CASOS: Array<{ achado: string; arquivo: string; antiga: string; nova: string }> = [
  // C42: a mesma coisa com dois nomes
  { achado: 'C42 período', arquivo: 'src/components/automation/AutomationAnalytics.tsx', antiga: 'Último dia', nova: 'Últimas 24 horas' },
  { achado: 'C42 período', arquivo: 'src/components/reports/DeliveryLog.tsx', antiga: 'Último dia', nova: 'Últimas 24 horas' },
  { achado: 'C42 etapa', arquivo: 'src/components/automation/AutomationBuilder.tsx', antiga: 'Excluir passo', nova: 'confirmText="Excluir etapa"' },
  { achado: 'C42 etapa', arquivo: 'src/components/automation/StepCard.tsx', antiga: 'Excluir passo', nova: 'aria-label="Excluir etapa"' },
  ...[
    'AttendanceSettings',
    'BusinessHoursSettings',
    'FollowupSettings',
    'ResponseRuleSettings',
    'RotationSettings',
    'VisibilitySettings',
  ].map((tela) => ({
    achado: 'C42 seletor do topo',
    arquivo: `src/components/settings/${tela}.tsx`,
    antiga: 'Escolha uma Loja no seletor de Conta',
    nova: 'Escolha uma Loja no seletor do topo da tela',
  })),
  { achado: 'C42 autorização', arquivo: 'src/components/contacts/ContactsTable.tsx', antiga: 'Consentimento atualizado!', nova: 'Autorização de campanhas atualizada.' },
  // C43: palavras que o glossário proíbe
  { achado: 'C43 lead', arquivo: 'src/components/etiquetas/LeadTagsDialog.tsx', antiga: 'Etiquetar lead</DialogTitle>', nova: 'Etiquetar contato</DialogTitle>' },
  { achado: 'C43 lead', arquivo: 'src/components/etiquetas/LeadTagsDialog.tsx', antiga: 'Etiquetas do lead atualizadas!', nova: 'Etiquetas do contato atualizadas.' },
  { achado: 'C43 lead', arquivo: 'src/components/followups/SequencesManager.tsx', antiga: 'leads frios', nova: 'Ex.: Reativação de clientes parados' },
  { achado: 'C43 lead', arquivo: 'src/lib/help/featureHelp.ts', antiga: 'Reativação de leads frios', nova: 'Reativação de clientes parados' },
  { achado: 'C43 lead', arquivo: 'src/components/settings/ApiKeysSettings.tsx', antiga: 'Planilha de leads', nova: 'Ex.: Planilha de contatos' },
  { achado: 'C43 etapa', arquivo: 'src/components/campaigns/CampaignWizardNew.tsx', antiga: 'Todos os estágios', nova: 'Todas as etapas' },
  { achado: 'C43 cargo', arquivo: 'src/components/auth/AccountStatusScreen.tsx', antiga: 'administrador', nova: 'o Gestor da sua Loja ou o Gerente da Conta' },
  { achado: 'C43 cargo', arquivo: 'src/components/auth/PortaDeEntrada.tsx', antiga: 'Entre em contato com o administrador', nova: 'Fale com o Gestor da sua Loja ou com o Gerente da Conta.' },
  { achado: 'C43 cargo', arquivo: 'src/lib/instagram/reply.ts', antiga: 'Peça ao administrador', nova: 'Peça ao Gestor da Loja ou ao Gerente para reconectar' },
  // C45: inglês e jargão na tela
  { achado: 'C45 provider', arquivo: 'src/components/conversations/SendTemplateDialog.tsx', antiga: 'Este provider não suporta envio de template.', nova: 'Template só sai por número da API Oficial da Meta.' },
  { achado: 'C45 descendentes', arquivo: 'src/hooks/users/useManageUser.ts', antiga: '(descendentes suspensos)', nova: 'Usuário excluído. Quem estava abaixo dele na equipe foi suspenso.' },
  { achado: 'C45 tenant', arquivo: 'src/hooks/useTracking.ts', antiga: 'Tenant não encontrado', nova: 'Escolha uma Loja no seletor do topo.' },
  { achado: 'C45 alt', arquivo: 'src/components/conversations/MessageBubble.tsx', antiga: 'alt="Sticker"', nova: 'alt="Figurinha"' },
  { achado: 'C45 alt', arquivo: 'src/components/campaigns/CampaignWizardNew.tsx', antiga: 'alt="Preview"', nova: 'alt="Prévia da imagem"' },
];

describe('palavras da tela conferidas com o glossário', () => {
  for (const c of CASOS) {
    it(`${c.achado}: ${c.arquivo}`, () => {
      const texto = ler(c.arquivo);
      expect(texto).not.toContain(c.antiga);
      expect(texto).toContain(c.nova);
    });
  }
});
