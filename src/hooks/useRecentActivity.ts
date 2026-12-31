import { useSupabaseQuery } from './useSupabaseQuery';
import { useTenant } from '@/contexts/TenantContext';
import { subDays } from 'date-fns';
import { contactChannel, contactLabel, instagramNameWithHandle } from '@/lib/contacts/identity';
import { erroDasLeituras, falhouSemDado } from '@/lib/query/estadoDaLista';

interface RecentActivityItem {
  id: string;
  type: 'message' | 'contact' | 'campaign' | 'automation' | 'conversion';
  title: string;
  description: string;
  timestamp: string;
  status: 'success' | 'pending' | 'warning' | 'error';
  user?: {
    name: string;
    avatar?: string;
  };
  metadata?: {
    contactName?: string;
    campaignName?: string;
    automationName?: string;
    messageCount?: number;
    value?: number;
  };
}

interface RecentActivityData {
  activities: RecentActivityItem[];
  isLoading: boolean;
  error: any;
  /**
   * Alguma das quatro leituras falhou sem dado anterior (lote D do checkup).
   * Sem nenhuma atividade lida, o cartão mostra o erro; com alguma, mostra o
   * que veio e avisa que falta parte.
   */
  algumaFalhou: boolean;
  tentarDeNovo: () => void;
  tentando: boolean;
}

export const useRecentActivity = (limit: number = 10): RecentActivityData => {
  const { tenant } = useTenant();
  const last7Days = subDays(new Date(), 7);
  
  // Buscar mensagens recentes
  const messagesQ = useSupabaseQuery({
    table: 'messages',
    queryKey: ['recent-messages'],
    select: `
      id,
      content,
      created_at,
      direction,
      status,
      contacts!messages_contact_id_fkey(
        id,
        name,
        phone,
        channel,
        username
      )
    `,
    filters: [
      { column: 'created_at', operator: 'gte', value: last7Days.toISOString() }
    ],
    orderBy: [{ column: 'created_at', ascending: false }],
    limit: Math.ceil(limit * 0.4), // 40% das atividades
    enabled: !!tenant,
    silent: true
  });
  
  // Buscar contatos recentes
  const contactsQ = useSupabaseQuery({
    table: 'contacts',
    queryKey: ['recent-contacts'],
    select: `
      id,
      name,
      phone,
      channel,
      username,
      created_at,
      current_stage_id,
      funnel_stages!contacts_current_stage_id_fkey(
        name,
        color
      )
    `,
    // Contato criado por mensagem que a Loja mandou do celular só vira
    // "novo contato" quando a pessoa escreve (aguarda_cliente).
    filters: [
      { column: 'aguarda_cliente', operator: 'eq', value: false },
      { column: 'created_at', operator: 'gte', value: last7Days.toISOString() }
    ],
    orderBy: [{ column: 'created_at', ascending: false }],
    limit: Math.ceil(limit * 0.3), // 30% das atividades
    enabled: !!tenant,
    silent: true
  });
  
  // Buscar campanhas recentes
  const campaignsQ = useSupabaseQuery({
    table: 'mass_message_campaigns',
    queryKey: ['recent-campaigns'],
    select: `
      id,
      name,
      status,
      created_at,
      scheduled_at,
      sent_count,
      total_recipients
    `,
    filters: [
      { column: 'created_at', operator: 'gte', value: last7Days.toISOString() }
    ],
    orderBy: [{ column: 'created_at', ascending: false }],
    limit: Math.ceil(limit * 0.2), // 20% das atividades
    enabled: !!tenant,
    silent: true
  });
  
  // Buscar automações recentes
  const automationsQ = useSupabaseQuery({
    table: 'chatbots',
    queryKey: ['recent-automations'],
    select: `
      id,
      name,
      is_active,
      created_at,
      updated_at
    `,
    filters: [
      { column: 'updated_at', operator: 'gte', value: last7Days.toISOString() }
    ],
    orderBy: [{ column: 'updated_at', ascending: false }],
    limit: Math.ceil(limit * 0.1), // 10% das atividades
    enabled: !!tenant,
    silent: true
  });
  
  const recentMessages = messagesQ.data ?? [];
  const recentContacts = contactsQ.data ?? [];
  const recentCampaigns = campaignsQ.data ?? [];
  const recentAutomations = automationsQ.data ?? [];
  const leituras = [messagesQ, contactsQ, campaignsQ, automationsQ];

  // Processar e combinar todas as atividades
  const processActivities = (): RecentActivityItem[] => {
    const activities: RecentActivityItem[] = [];
    
    // Processar mensagens
    recentMessages?.forEach((message: any) => {
      // WhatsApp: o nome, ou "Contato" (como sempre). Instagram sem nome: o @.
      const who =
        message.contacts && contactChannel(message.contacts) === 'instagram'
          ? contactLabel(message.contacts)
          : message.contacts?.name || 'Contato';
      activities.push({
        id: `message-${message.id}`,
        type: 'message',
        title: message.direction === 'inbound' ? 'Nova mensagem recebida' : 'Mensagem enviada',
        description: `${message.direction === 'inbound' ? 'De' : 'Para'} ${who}: ${message.content?.substring(0, 50)}${message.content?.length > 50 ? '...' : ''}`,
        timestamp: message.created_at,
        status: message.status === 'sent' ? 'success' :
                message.status === 'pending' ? 'pending' :
                message.status === 'failed' ? 'error' : 'warning',
        metadata: {
          contactName: message.contacts?.name,
        }
      });
    });
    
    // Processar contatos
    recentContacts?.forEach((contact: any) => {
      activities.push({
        id: `contact-${contact.id}`,
        type: 'contact',
        title: 'Novo contato',
        // WhatsApp: "Nome (telefone)", ou só o telefone sem nome. Instagram:
        // "Nome (@usuario)", ou só o @. Nunca "null" (checkup C36.2). Contato
        // novo entra nos contatos; o funil só quando alguém põe numa etapa.
        description: `${
          contactChannel(contact) === 'instagram'
            ? instagramNameWithHandle(contact)
            : contact.name?.trim()
              ? `${contact.name.trim()} (${contact.phone ?? ''})`
              : contact.phone ?? ''
        } entrou nos contatos`,
        timestamp: contact.created_at,
        status: 'success',
        metadata: {
          contactName: contact.name,
        }
      });
    });
    
    // Processar campanhas
    recentCampaigns?.forEach((campaign: any) => {
      const getStatusFromCampaign = (status: string) => {
        switch (status) {
          case 'completed': return 'success';
          case 'running': return 'pending';
          case 'failed': return 'error';
          default: return 'warning';
        }
      };
      
      activities.push({
        id: `campaign-${campaign.id}`,
        type: 'campaign',
        title: 'Campanha de mensagens',
        description: `${campaign.name} - ${campaign.sent_count || 0}/${campaign.total_recipients || 0} enviadas`,
        timestamp: campaign.created_at,
        status: getStatusFromCampaign(campaign.status),
        metadata: {
          campaignName: campaign.name,
          messageCount: campaign.sent_count || 0,
        }
      });
    });
    
    // Processar automações
    recentAutomations?.forEach((automation: any) => {
      activities.push({
        id: `automation-${automation.id}`,
        type: 'automation',
        // A leitura é da tabela chatbots e pega qualquer mudança dos últimos 7
        // dias, não só ligar e desligar: "Automação ativada" para um chatbot
        // apenas editado era falso (checkup C36.2).
        title: 'Chatbot atualizado',
        description: `${automation.name} (${automation.is_active ? 'ativo' : 'inativo'})`,
        timestamp: automation.updated_at,
        status: automation.is_active ? 'success' : 'warning',
        metadata: {
          automationName: automation.name,
        }
      });
    });
    
    // Ordenar por timestamp (mais recente primeiro) e limitar
    return activities
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, limit);
  };
  
  const activities = processActivities();
  const isLoading = leituras.some((q) => q.isLoading);
  const erro = erroDasLeituras(leituras);
  
  return {
    activities,
    isLoading,
    error: leituras.find(falhouSemDado)?.error ?? null,
    algumaFalhou: erro.falhou,
    tentarDeNovo: erro.tentarDeNovo,
    tentando: erro.tentando,
  };
};

// Hook auxiliar para buscar atividades por tipo específico
export const useRecentActivityByType = (type: RecentActivityItem['type'], limit: number = 5) => {
  const { activities, isLoading, error } = useRecentActivity(50); // Buscar mais para filtrar
  
  const filteredActivities = activities.filter(activity => activity.type === type).slice(0, limit);
  
  return {
    activities: filteredActivities,
    isLoading,
    error
  };
};