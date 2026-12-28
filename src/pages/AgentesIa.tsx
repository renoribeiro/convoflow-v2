/**
 * Agentes de IA (/dashboard/ai-agents), desde 2026-12-09.
 *
 * Os cartões dos agentes da Loja e o painel de passos para criar e editar,
 * tudo nesta página. Sem a IA ligada pelo administrador (Admin › Agentes de
 * IA) o agente é montado e salvo, mas não liga e não responde ninguém.
 *
 * Escondida até o piloto (registro de telas, `liberacao: 'agentes_ia'`):
 * aparece só para o superadmin e para a Loja liberada em agentes_ia_lojas.
 * Gerente e Gestor criam e mudam; o Atendente só vê. Quem garante é o banco.
 * Runbook: docs/RUNBOOK_agentes_ia.md.
 */
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { falhouSemDado } from '@/lib/query/estadoDaLista';
import { useState, type ReactNode } from 'react';
import { BrainCircuit, Plus, Store } from 'lucide-react';
import { PageHeader } from '@/components/shared/PageHeader';
import { EmptyState } from '@/components/shared/EmptyState';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { CartaoDoAgente } from '@/components/agentesIa/CartaoDoAgente';
import { PainelDoAgente } from '@/components/agentesIa/PainelDoAgente';
import { useCan, useTenant } from '@/contexts/TenantContext';
import { useAgentesDaLoja, useNumerosDaLoja } from '@/hooks/useAgentesIa';
import { useAgentesIaLiberado } from '@/hooks/useAgentesIaLiberado';
import { parseResponseRuleSettings } from '@/lib/conversations/responseRule';

/** null = painel fechado; 'novo' = criando; senão, o id do agente aberto. */
type Aberto = null | 'novo' | string;

const AgentesIa = () => {
  const { tenant } = useTenant();
  const podeEditar = useCan('store.admin');
  const ehLoja = tenant?.kind === 'store';
  const lojaId = ehLoja ? tenant.id : null;
  const liberacao = useAgentesIaLiberado(lojaId);
  const liberadaNaLoja = ehLoja && liberacao.liberado;
  const agentes = useAgentesDaLoja(lojaId, liberadaNaLoja);
  const numeros = useNumerosDaLoja(lojaId, liberadaNaLoja);
  const [aberto, setAberto] = useState<Aberto>(null);

  const lista = agentes.data ?? [];
  const agenteAberto = aberto && aberto !== 'novo' ? lista.find((a) => a.id === aberto) ?? null : null;
  const painelAberto = aberto === 'novo' || !!agenteAberto;

  const criarNovo = podeEditar && liberadaNaLoja && !painelAberto && (
    <Button onClick={() => setAberto('novo')}>
      <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
      Criar novo agente
    </Button>
  );

  let corpo: ReactNode;
  if (!ehLoja) {
    corpo = (
      <EmptyState
        icon={<Store className="h-8 w-8" aria-hidden="true" />}
        title="Escolha uma Loja"
        description="Cada Agente de IA é de uma Loja. Escolha a Loja no topo da tela para ver e montar os agentes dela."
      />
    );
  } else if (liberacao.carregando) {
    corpo = <Skeleton className="h-40 w-full rounded-md" />;
  } else if (liberacao.falhou) {
    corpo = (
      <ErroAoCarregar
        oQue="os Agentes de IA desta Loja"
        tentando={liberacao.tentando}
        onTentarDeNovo={() => liberacao.tentarDeNovo?.()}
      />
    );
  } else if (!liberadaNaLoja) {
    corpo = (
      <EmptyState
        icon={<BrainCircuit className="h-8 w-8" aria-hidden="true" />}
        title="Ainda não disponível nesta Loja"
        description="Os Agentes de IA estão em teste e foram liberados só em algumas Lojas. Escolha outra Loja no topo da tela."
      />
    );
  } else if (painelAberto) {
    corpo = (
      <PainelDoAgente
        key={aberto ?? 'fechado'}
        tenantId={tenant.id}
        nomeDaLoja={tenant.name}
        horarioDaLojaSalvo={parseResponseRuleSettings(tenant.settings).businessHoursSaved}
        agente={agenteAberto}
        podeEditar={podeEditar}
        onFechar={() => setAberto(null)}
        onCriado={(novo) => setAberto(novo.id)}
      />
    );
  } else if (agentes.isLoading) {
    corpo = (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-40 w-full rounded-md" />
        ))}
      </div>
    );
  } else if (falhouSemDado(agentes)) {
    // Nunca "Nenhum Agente de IA ainda" com o botão de criar quando a leitura falhou (lote E do checkup).
    corpo = (
      <ErroAoCarregar
        oQue="os Agentes de IA desta Loja"
        erro={agentes.error}
        tentando={agentes.isFetching}
        onTentarDeNovo={() => void agentes.refetch()}
      />
    );
  } else if (lista.length === 0) {
    corpo = (
      <EmptyState
        icon={<BrainCircuit className="h-8 w-8" aria-hidden="true" />}
        title="Nenhum Agente de IA ainda"
        description={
          podeEditar
            ? 'Monte o primeiro: diga quem ele é e o que ele sabe. Ele nasce desligado.'
            : 'O Gestor da Loja ainda não montou nenhum Agente de IA.'
        }
        action={podeEditar ? { label: 'Criar novo agente', onClick: () => setAberto('novo') } : undefined}
      />
    );
  } else {
    corpo = (
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="lista-de-agentes">
        {lista.map((a) => (
          <CartaoDoAgente key={a.id} agente={a} numeros={numeros.data ?? []} numerosFalharam={falhouSemDado(numeros)} podeEditar={podeEditar} onAbrir={() => setAberto(a.id)} />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Agentes de IA"
        description="Assistentes virtuais que respondem os clientes da Loja no WhatsApp, com o que você ensinar a eles."
        helpKey="page:ai-agents"
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Agentes de IA' },
        ]}
        actions={criarNovo || undefined}
      />

      {liberadaNaLoja && (
        <Alert>
          <BrainCircuit className="h-4 w-4" aria-hidden="true" />
          <AlertTitle>Em teste</AlertTitle>
          <AlertDescription>
            Monte o agente, ensine o que ele precisa saber e converse com ele no passo "Testar e ligar". Ele só responde clientes
            depois de ligado.
          </AlertDescription>
        </Alert>
      )}

      {corpo}
    </div>
  );
};

export default AgentesIa;
