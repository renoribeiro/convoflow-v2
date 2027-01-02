
import { comMarca } from '@/lib/marca/atual';
import { EmailQuebravel } from '@/components/shared/EmailQuebravel';
import { EmptyState } from '@/components/shared/EmptyState';
import { ResponsiveTable, type ResponsiveColumn } from '@/components/shared/ResponsiveTable';
import { Badge } from '@/components/ui/badge';
import { corDaEtapa } from '@/lib/funnel/corDaEtapa';
import { TagBadge } from '@/components/etiquetas/TagBadge';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { TableSkeleton, Skeleton } from '@/components/shared/Skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { MoreHorizontal, MessageCircle, Edit, Trash2, AlertCircle, Users, Link2, Unlink } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useSupabaseQuery } from '@/hooks/useSupabaseQuery';
import { useSupabaseMutation } from '@/hooks/useSupabaseMutation';
import { Link } from 'react-router-dom';
import React, { useState, useMemo } from 'react';
import { ConfirmationDialog } from '@/components/shared/ConfirmationDialog';
import { DicaDoCampo } from '@/components/shared/DicaDoCampo';
import { Pagination } from '@/components/shared/Pagination';
import { usePagination } from '@/hooks/usePagination';
import { logger } from '@/lib/logger';
import { ChannelLogo } from '@/components/conversations/ChannelLogo';
import { LinkContactDialog } from '@/components/contacts/LinkContactDialog';
import { useCan } from '@/contexts/TenantContext';
import { useContactLinkIndex, useUnlinkContact } from '@/hooks/useContactLinks';
import { CHANNEL_LABEL, otherChannel } from '@/lib/conversations/channel';
import { contactDisplayName } from '@/lib/instagram/contactProfile';
import {
  contactChannel,
  contactIdentifier,
  contactMatchesSearch,
  type ContactChannelFilter,
} from '@/lib/contacts/identity';

interface Contact {
  id: string;
  name: string | null;
  /** Nulo no Instagram — a linha de identificação usa o @ (ver contactIdentifier). */
  phone: string | null;
  channel?: string | null;
  username?: string | null;
  email?: string;
  current_stage_id?: string;
  lead_source_id?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
  is_blocked?: boolean;
  opt_in_mass_message?: boolean | null;
  opt_out_mass_message?: boolean | null;
  stage?: {
    name: string;
    color: string;
  };
  lead_source?: {
    name: string;
  };
  conversations?: {
    last_message_at: string;
  }[];
  contact_tags?: {
    tag_id: string;
    tags?: {
      id: string;
      name: string;
      color: string;
    };
  }[];
}

interface ContactsTableProps {
  filters: {
    search: string;
    stage: string;
    source: string;
    tags: string[];
  };
  whatsappInstanceId?: string | null;
  /** Canal: filtrado no servidor e parte da chave do cache. */
  channel?: ContactChannelFilter;
  /** A Loja tem Instagram: só então o menu oferece vincular WhatsApp ↔ Instagram. */
  canLinkChannels?: boolean;
  onEdit: (id: string) => void;
  /** Primeira ação do vazio sem filtro (B13). */
  onNovoContato?: () => void;
  /** Primeira ação do vazio com filtro: volta à lista inteira (B13). */
  onLimparFiltros?: () => void;
}




/**
 * O vazio da lista (lote 6c, B13). Com filtro, a ação é "Limpar filtros", e o
 * texto diz o que filtrou (antes, só com etiqueta, a tela mandava "adicionar o
 * primeiro contato" numa Loja cheia de contatos). Sem filtro, "Novo contato".
 */
export function vazioDosContatos(
  filters: ContactsTableProps['filters'],
  channel: string,
  whatsappInstanceId: string | null | undefined,
  onNovoContato?: () => void,
  onLimparFiltros?: () => void,
) {
  const temEtiqueta = filters.tags.length > 0;
  const temOutroFiltro =
    !!filters.search?.trim() || !!filters.stage || !!filters.source || channel !== 'all' || !!whatsappInstanceId;
  const limpar = onLimparFiltros ? { label: 'Limpar filtros', onClick: onLimparFiltros } : undefined;

  if (temEtiqueta && !temOutroFiltro) {
    const uma = filters.tags.length === 1;
    return {
      title: uma ? 'Nenhum contato com esta etiqueta' : 'Nenhum contato com estas etiquetas',
      description: uma
        ? 'Nenhum contato tem a etiqueta escolhida nos filtros. Limpe o filtro para ver todos.'
        : 'Nenhum contato tem alguma das etiquetas escolhidas nos filtros. Limpe o filtro para ver todos.',
      action: limpar,
    };
  }
  if (temEtiqueta || temOutroFiltro) {
    return {
      title: 'Nenhum contato encontrado',
      description: 'Nenhum contato combina com a busca e os filtros escolhidos.',
      action: limpar,
    };
  }
  return {
    title: 'Nenhum contato ainda',
    description: 'Os contatos chegam sozinhos quando alguém escreve para o número da Loja. Para cadastrar um à mão, use Novo Contato.',
    action: onNovoContato ? { label: 'Novo Contato', onClick: onNovoContato } : undefined,
  };
}

export const ContactsTable = ({ filters, whatsappInstanceId, channel = 'all', canLinkChannels = false, onEdit, onNovoContato, onLimparFiltros }: ContactsTableProps) => {
  const [deleteConfirmation, setDeleteConfirmation] = useState<{
    isOpen: boolean;
    contactId: string | null;
    contactName: string;
  }>({ isOpen: false, contactId: null, contactName: '' });
  // Vínculo WhatsApp ↔ Instagram (migração 20261009000001): a linha vinculada
  // ganha a marca, e o menu oferece vincular ou desvincular.
  const linkIndex = useContactLinkIndex();
  const canManageContacts = useCan('contacts.manage');
  // Excluir: Gestor, Gerente e Superadmin (migração 20270102000001). O banco
  // confere de novo; o Atendente nem vê a opção.
  const canDeleteContacts = useCan('contacts.delete');
  const unlinkMutation = useUnlinkContact();
  const [linkSource, setLinkSource] = useState<Contact | null>(null);
  const [unlinkTarget, setUnlinkTarget] = useState<Contact | null>(null);
  // Construir query dinâmica baseada nos filtros
  const buildQuery = () => {
    const query = {
      select: `
        *,
        stage:funnel_stages!contacts_current_stage_id_fkey (
          name,
          color
        ),
        lead_source:lead_sources!contacts_lead_source_id_fkey (
          name
        ),
        conversations (
          last_message_at
        ),
        contact_tags (
          tag_id,
          tags (
            id,
            name,
            color
          )
        )
      `,
      orderBy: [{ column: 'created_at', ascending: false }]
    };

    // Aplicar filtros
    const filters_array: { column: string; operator: 'eq'; value: string }[] = [];

    // Filtro de estágio
    if (filters.stage && filters.stage !== 'all' && filters.stage !== '') {
      filters_array.push({
        column: 'current_stage_id',
        operator: 'eq',
        value: filters.stage
      });
    }

    // Filtro de fonte
    if (filters.source && filters.source !== 'all' && filters.source !== '') {
      filters_array.push({
        column: 'lead_source_id',
        operator: 'eq',
        value: filters.source
      });
    }

    // Filtro por instância (escopo per-instance — contatos são separados por instância)
    if (whatsappInstanceId) {
      filters_array.push({
        column: 'whatsapp_instance_id',
        operator: 'eq',
        value: whatsappInstanceId
      });
    }

    // Filtro de canal — no servidor. A mesma pessoa no WhatsApp e no Instagram
    // são duas linhas, mesmo vinculadas (o vínculo só as marca).
    if (channel !== 'all') {
      filters_array.push({
        column: 'channel',
        operator: 'eq',
        value: channel
      });
    }

    return { ...query, filter: filters_array };
  };

  const { data: allContactsRaw = [], isLoading, error, refetch, isFetching } = useSupabaseQuery({
    table: 'contacts',
    queryKey: ['contacts', filters.stage, filters.source, filters.tags, whatsappInstanceId ?? 'all', channel],
    ...buildQuery()
  });

  // `useSupabaseQuery` devolve um tipo genérico que não conhece o `select` com
  // joins acima, então todo acesso a campo caía em `GenericStringError`. A
  // interface `Contact` deste arquivo é o contrato real da consulta.
  const allContacts = allContactsRaw as unknown as Contact[];

  // Aplicar filtros de busca e tags no lado do cliente
  const filteredContacts = useMemo(() => {
    let filteredContacts = allContacts;
    
    // Filtro por tags
    if (filters.tags && filters.tags.length > 0) {
      filteredContacts = filteredContacts.filter(contact => {
        const contactTagIds = contact.contact_tags?.map(ct => ct.tags?.id) || [];
        return filters.tags.some(tagId => contactTagIds.includes(tagId));
      });
    }
    
    // Filtro de busca
    if (!filters.search || !filters.search.trim()) {
      return filteredContacts;
    }
    
    // Nome, telefone, e-mail e @ do Instagram (com ou sem o "@").
    return filteredContacts.filter(contact => contactMatchesSearch(contact, filters.search));
  }, [allContacts, filters.search, filters.tags]);

  // Configurar paginação
  const pagination = usePagination({
    totalItems: filteredContacts.length,
    initialItemsPerPage: 10
  });

  // Aplicar paginação aos contatos filtrados
  const paginatedContacts = useMemo(() => {
    const startIndex = pagination.startIndex;
    const endIndex = startIndex + pagination.itemsPerPage;
    return filteredContacts.slice(startIndex, endIndex);
  }, [filteredContacts, pagination.startIndex, pagination.itemsPerPage]);

  const deleteMutation = useSupabaseMutation({
    table: 'contacts',
    operation: 'delete',
    invalidateQueries: [['contacts']],
    successMessage: 'Contato excluído com sucesso!',
    errorMessage: 'Não foi possível excluir o contato. Tente de novo em instantes.',
    // Nenhuma linha apagada: quem não tem contacts.delete (o Atendente, com a
    // tela antiga) ou contato fora do alcance (checkup C20 e lote F).
    semLinhaMessage: 'Você não tem permissão para excluir este contato. Quem exclui é o Gestor da Loja ou o Gerente da Conta.',
    // 23503: o contato já tem mensagens. messages.contact_id e
    // messages.conversation_id não apagam em cascata, então o banco recusa
    // para todos, sempre (checkup 2026-12, A3). "Tente de novo" nunca daria certo.
    mensagemPorCodigo: {
      '23503': comMarca('Este contato já tem mensagens e não pode ser excluído por aqui. Para apagar o contato e o histórico dele, escreva para contato@convoflow.com.br.'),
    },
  });

  const consentMutation = useSupabaseMutation({
    table: 'contacts',
    operation: 'update',
    invalidateQueries: [['contacts']],
    successMessage: 'Autorização de campanhas atualizada.',
    errorMessage: 'Não foi possível mudar a autorização de campanhas. Tente de novo.',
  });

  // Mudar o consentimento de campanha pede confirmação (achado 51 do
  // checkup: um clique trocava quem recebe campanha em massa).
  const [consentAlvo, setConsentAlvo] = useState<{
    contactId: string;
    nome: string;
    campo: 'opt_in' | 'opt_out';
    atual: boolean;
  } | null>(null);

  const textoDoConsentimento = (alvo: NonNullable<typeof consentAlvo>) => {
    const { nome, campo, atual } = alvo;
    if (campo === 'opt_in' && !atual) {
      return {
        title: `Marcar que ${nome} aceita campanhas?`,
        description: `${nome} passa a poder receber campanhas em massa. Só marque se a pessoa autorizou, por exemplo num formulário ou pedindo pelo WhatsApp.`,
        confirmText: 'Marcar que aceita',
      };
    }
    if (campo === 'opt_in') {
      return {
        title: `Tirar a autorização de campanhas de ${nome}?`,
        description: `${nome} deixa de entrar nas campanhas que exigem autorização.`,
        confirmText: 'Tirar autorização',
      };
    }
    if (!atual) {
      return {
        title: `Marcar que ${nome} pediu para parar de receber mensagens automáticas?`,
        description: `${nome} fica fora das campanhas, das automações, das sequências e dos follow ups agendados, até alguém desmarcar. Se a pessoa escrever por conta própria, o chatbot ainda responde.`,
        confirmText: 'Marcar que pediu para parar',
      };
    }
    return {
      title: `Voltar a mandar mensagens automáticas para ${nome}?`,
      description: `Só faça isso se ${nome} pediu para voltar a receber. Quem pediu para sair e continua recebendo pode denunciar o número.`,
      confirmText: 'Voltar a mandar',
    };
  };

  const handleToggleOptIn = async (contactId: string, current: boolean | null | undefined) => {
    try {
      await consentMutation.mutateAsync({
        data: { opt_in_mass_message: !current },
        options: { filter: { column: 'id', operator: 'eq', value: contactId } },
      });
    } catch (err) {
      logger.error('Erro ao alterar opt-in do contato', { contactId, error: (err as Error).message });
    }
  };

  const handleToggleOptOut = async (contactId: string, current: boolean | null | undefined) => {
    try {
      await consentMutation.mutateAsync({
        data: { opt_out_mass_message: !current },
        options: { filter: { column: 'id', operator: 'eq', value: contactId } },
      });
    } catch (err) {
      logger.error('Erro ao alterar opt-out do contato', { contactId, error: (err as Error).message });
    }
  };

  const handleDeleteClick = (contactId: string, contactName: string) => {
    setDeleteConfirmation({
      isOpen: true,
      contactId,
      contactName
    });
  };

  const handleDeleteConfirm = async () => {
    if (!deleteConfirmation.contactId) return;

    try {
      logger.info('Iniciando exclusão de contato', {
        category: 'contact_management',
        action: 'delete_contact',
        contactId: deleteConfirmation.contactId,
        contactName: deleteConfirmation.contactName
      });

      await deleteMutation.mutateAsync({
        data: {},
        options: {
          filter: { column: 'id', operator: 'eq', value: deleteConfirmation.contactId }
        }
      });

      logger.info('Contato excluído com sucesso', {
        category: 'contact_management',
        action: 'delete_contact',
        contactId: deleteConfirmation.contactId,
        contactName: deleteConfirmation.contactName,
        status: 'success'
      });

      setDeleteConfirmation({ isOpen: false, contactId: null, contactName: '' });
    } catch (error) {
      logger.error('Erro ao excluir contato', {
        category: 'contact_management',
        action: 'delete_contact',
        contactId: deleteConfirmation.contactId,
        contactName: deleteConfirmation.contactName,
        error: error instanceof Error ? error.message : 'Erro desconhecido'
      });
    }
  };

  const handleDeleteCancel = () => {
    setDeleteConfirmation({ isOpen: false, contactId: null, contactName: '' });
  };

  const displayName = (contact: Contact) => contactDisplayName(contact, contactChannel(contact));

  const renderContato = (contact: Contact, showSourceInline: boolean) => (
    <div className="flex items-center gap-3">
      <Avatar className="w-8 h-8">
        <AvatarFallback>
          {(contact.name?.trim()
            ? contact.name.trim().split(' ').map(n => n[0]).join('').slice(0, 2)
            : '?'
          ).slice(0, 2).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <p className="font-medium text-foreground flex items-center gap-1.5">
          <span title={CHANNEL_LABEL[contactChannel(contact)]} className="flex-shrink-0">
            <ChannelLogo channel={contactChannel(contact)} className="h-3.5 w-3.5" />
            <span className="sr-only">{CHANNEL_LABEL[contactChannel(contact)]}: </span>
          </span>
          <span className="min-w-0">{displayName(contact)}</span>
          {linkIndex.byContact.has(contact.id) && (
            <span
              title={`Vinculado ao contato do ${CHANNEL_LABEL[otherChannel(contactChannel(contact))]}`}
              className="flex-shrink-0 text-muted-foreground"
              data-contact-linked
            >
              <Link2 className="h-3.5 w-3.5" aria-hidden />
              <span className="sr-only">
                (vinculado ao contato do {CHANNEL_LABEL[otherChannel(contactChannel(contact))]})
              </span>
            </span>
          )}
        </p>
        <p className="text-sm text-muted-foreground whitespace-nowrap">{contactIdentifier(contact)}</p>
        {contact.email && (
          <p className="text-xs text-muted-foreground"><EmailQuebravel email={contact.email} /></p>
        )}
        {/* Enquanto a coluna Fonte está escondida (abaixo de 2xl), a fonte mora aqui. */}
        {showSourceInline && contact.lead_source?.name && (
          <p className="text-xs text-muted-foreground 2xl:hidden">Fonte: {contact.lead_source.name}</p>
        )}
      </div>
    </div>
  );

  const renderConsentimento = (contact: Contact) => (
    <div className="flex flex-col gap-1">
      {contact.is_blocked ? (
        <Badge variant="secondary" className="bg-destructive/10 text-destructive w-fit">
          Bloqueado
        </Badge>
      ) : contact.opt_out_mass_message ? (
        // Pedido para parar vem antes da autorização: é o que o servidor obedece
        // (automação, sequência, follow up e campanha não enviam).
        <button
          type="button"
          title="Pediu para não receber mensagens automáticas (campanhas, automações, sequências e follow ups agendados). Clique para voltar a incluir."
          onClick={() => setConsentAlvo({ contactId: contact.id, nome: contact.name || 'este contato', campo: 'opt_out', atual: !!contact.opt_out_mass_message })}
          disabled={consentMutation.isPending}
          className="w-fit"
        >
          <Badge variant="secondary" className="bg-warning/10 text-warning hover:bg-warning/20 cursor-pointer w-fit">
            Pediu para parar
          </Badge>
        </button>
      ) : contact.opt_in_mass_message ? (
        <button
          type="button"
          title="Aceita receber campanhas. Clique para tirar a autorização."
          onClick={() => setConsentAlvo({ contactId: contact.id, nome: contact.name || 'este contato', campo: 'opt_in', atual: !!contact.opt_in_mass_message })}
          disabled={consentMutation.isPending}
          className="w-fit"
        >
          <Badge className="bg-success/10 text-success hover:bg-success/20 cursor-pointer w-fit">
            Aceita campanhas
          </Badge>
        </button>
      ) : (
        <div className="flex flex-wrap gap-1">
          <button
            type="button"
            title="Marcar que aceita receber campanhas"
            onClick={() => setConsentAlvo({ contactId: contact.id, nome: contact.name || 'este contato', campo: 'opt_in', atual: false })}
            disabled={consentMutation.isPending}
          >
            <Badge variant="outline" className="hover:bg-success/10 cursor-pointer text-xs">
              + Aceita campanhas
            </Badge>
          </button>
          <button
            type="button"
            title="Marcar que pediu para não receber mensagens automáticas (campanhas, automações, sequências e follow ups agendados)"
            onClick={() => setConsentAlvo({ contactId: contact.id, nome: contact.name || 'este contato', campo: 'opt_out', atual: false })}
            disabled={consentMutation.isPending}
          >
            <Badge variant="outline" className="hover:bg-warning/10 cursor-pointer text-xs">
              Pediu para parar
            </Badge>
          </button>
        </div>
      )}
    </div>
  );

  const contactColumns: ResponsiveColumn<Contact>[] = [
    {
      key: 'contato',
      header: 'Contato',
      card: 'title',
      cell: (contact) => renderContato(contact, true),
      cardCell: (contact) => renderContato(contact, false),
    },
    {
      key: 'estagio',
      header: 'Etapa',
      card: 'badge',
      cell: (contact) =>
        contact.stage ? (
          <Badge
            className={corDaEtapa(contact.stage.color).className}
            style={corDaEtapa(contact.stage.color).style}
            variant="outline"
          >
            {contact.stage.name}
          </Badge>
        ) : (
          <Badge variant="secondary">Sem etapa</Badge>
        ),
    },
    {
      key: 'fonte',
      header: 'Fonte',
      hideBelow: '2xl',
      cell: (contact) =>
        contact.lead_source?.name ? (
          <Badge variant="outline" className="max-w-[220px] truncate" title={contact.lead_source.name}>
            {contact.lead_source.name}
          </Badge>
        ) : (
          <span className="text-muted-foreground text-sm">-</span>
        ),
    },
    {
      key: 'etiquetas',
      header: 'Etiquetas',
      card: 'badge',
      cell: (contact) => (
        <div className="flex flex-wrap gap-1">
          {contact.contact_tags && contact.contact_tags.length > 0 ? (
            contact.contact_tags.map((contactTag) => (
              contactTag.tags && (
                <TagBadge
                  key={contactTag.tag_id}
                  name={contactTag.tags.name}
                  color={contactTag.tags.color}
                />
              )
            ))
          ) : (
            <span className="text-muted-foreground text-sm">-</span>
          )}
        </div>
      ),
    },
    {
      // Fica sempre visível na tabela: é o único lugar onde o consentimento
      // se marca/desmarca. O que some abaixo de 2xl é informação (Fonte,
      // Última Interação), nunca um controle.
      key: 'consentimento',
      header: (
        <span className="inline-flex items-center gap-1.5">
          Consentimento
          <DicaDoCampo rotulo="Consentimento" texto="Aceita campanhas: autorizou receber. Pediu para parar: fica fora de campanhas, automações, sequências e follow ups agendados. Só marque Aceita campanhas com a autorização da pessoa." />
        </span>
      ),
      cardFull: true,
      cell: renderConsentimento,
    },
    {
      key: 'ultima',
      header: 'Última Interação',
      hideBelow: '2xl',
      cell: (contact) =>
        contact.conversations && contact.conversations.length > 0 && contact.conversations[0]!.last_message_at ? (
          <span className="text-sm text-muted-foreground">
            {formatDistanceToNow(new Date(contact.conversations[0]!.last_message_at), {
              locale: ptBR,
              addSuffix: true
            })}
          </span>
        ) : (
          <span className="text-sm text-muted-foreground">Nunca</span>
        ),
    },
  ];

  if (isLoading) {
    return (
      <div className="bg-card border border-border rounded-lg">
        <div className="p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-lg font-semibold text-foreground">Contatos</h3>
              <Skeleton className="h-4 w-32 mt-1" />
            </div>
          </div>
          <TableSkeleton />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-card border border-border rounded-lg">
        <div className="p-6">
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
              <span>Não foi possível carregar os contatos.</span>
              <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
                {isFetching ? 'Tentando...' : 'Tentar de novo'}
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-card border border-border rounded-lg">
      <div className="p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold text-foreground">Contatos</h3>
            <p className="text-sm text-muted-foreground">{filteredContacts.length} contatos encontrados</p>
          </div>
        </div>

        {filteredContacts.length === 0 ? (
          <EmptyState icon={<Users />} {...vazioDosContatos(filters, channel, whatsappInstanceId, onNovoContato, onLimparFiltros)} />
        ) : (
          // Uma coluna, dois modos (ver ResponsiveTable). No cartão: nome/telefone
          // lideram, etapa e etiquetas vêm como chips, fonte e última interação
          // como campos, e o consentimento — que tem botões — ocupa a linha toda.
          // Na tabela, Fonte e Última Interação somem abaixo de 2xl (1536px):
          // com a coluna de filtros ao lado, sete colunas não cabem a 1280 (a
          // tabela ficava 182px mais larga que o cartão). A fonte continua
          // visível, embaixo do nome, enquanto a coluna dela está escondida;
          // Consentimento nunca some, porque é um controle.
          <ResponsiveTable
            ariaLabel="Contatos"
            rows={paginatedContacts}
            rowKey={(contact) => contact.id}
            columns={contactColumns}
            actions={(contact) => (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" className="h-8 w-8 p-0" aria-label={`Ações de ${contact.name?.trim() || (contactChannel(contact) === 'instagram' ? displayName(contact) : 'contato sem nome')}`}>
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <Link to={`/dashboard/conversations?contact=${contact.id}`}>
                      <MessageCircle className="mr-2 h-4 w-4" />
                      Conversar
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => onEdit(contact.id)}>
                    <Edit className="mr-2 h-4 w-4" />
                    Editar
                  </DropdownMenuItem>
                  {linkIndex.byContact.has(contact.id) ? (
                    linkIndex.byContact.get(contact.id)?.can_unlink && (
                      <DropdownMenuItem onClick={() => setUnlinkTarget(contact)}>
                        <Unlink className="mr-2 h-4 w-4" />
                        Desvincular
                      </DropdownMenuItem>
                    )
                  ) : (
                    canManageContacts && canLinkChannels && (
                      <DropdownMenuItem onClick={() => setLinkSource(contact)}>
                        <Link2 className="mr-2 h-4 w-4" />
                        {contactChannel(contact) === 'whatsapp'
                          ? 'Vincular a contato do Instagram'
                          : 'Vincular a contato do WhatsApp'}
                      </DropdownMenuItem>
                    )
                  )}
                  {canDeleteContacts && (
                    <DropdownMenuItem
                      onClick={() => handleDeleteClick(contact.id, displayName(contact))}
                      className="text-destructive"
                      disabled={deleteMutation.isPending}
                    >
                      <Trash2 className="mr-2 h-4 w-4" />
                      Excluir
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          />
        )}
        
        {/* Paginação */}
        {filteredContacts.length > 0 && (
          <div className="mt-4 border-t pt-4">
            <Pagination
              currentPage={pagination.currentPage}
              totalPages={pagination.totalPages}
              totalItems={filteredContacts.length}
              itemsPerPage={pagination.itemsPerPage}
              onPageChange={pagination.goToPage}
              onItemsPerPageChange={pagination.setItemsPerPage}
              showItemsPerPage={true}
              itemsPerPageOptions={[5, 10, 20, 50]}
            />
          </div>
        )}
      </div>
      
      <ConfirmationDialog
        isOpen={deleteConfirmation.isOpen}
        onClose={handleDeleteCancel}
        onConfirm={handleDeleteConfirm}
        title="Excluir Contato"
        description={`Tem certeza que deseja excluir o contato "${deleteConfirmation.contactName}"? Saem junto as etiquetas, os follow ups e as inscrições em sequências dele. Esta ação não pode ser desfeita. Contato que já trocou mensagens não pode ser excluído por aqui.`}
        confirmText="Excluir"
        cancelText="Cancelar"
        variant="destructive"
        isLoading={deleteMutation.isPending}
        icon={<Trash2 className="h-5 w-5 text-destructive" />}
      />

      {consentAlvo && (
        <ConfirmationDialog
          isOpen
          onClose={() => setConsentAlvo(null)}
          onConfirm={async () => {
            if (consentAlvo.campo === 'opt_in') await handleToggleOptIn(consentAlvo.contactId, consentAlvo.atual);
            else await handleToggleOptOut(consentAlvo.contactId, consentAlvo.atual);
          }}
          {...textoDoConsentimento(consentAlvo)}
          reversivel
          comoDesfazer="clique de novo no selo de campanhas deste contato."
          isLoading={consentMutation.isPending}
        />
      )}

      <LinkContactDialog
        open={!!linkSource}
        onOpenChange={(open) => {
          if (!open) setLinkSource(null);
        }}
        source={linkSource}
      />

      <ConfirmationDialog
        isOpen={!!unlinkTarget}
        onClose={() => setUnlinkTarget(null)}
        onConfirm={() => {
          if (!unlinkTarget) return;
          unlinkMutation.mutate({ contactId: unlinkTarget.id }, { onSettled: () => setUnlinkTarget(null) });
        }}
        title="Desvincular contatos?"
        description="Os dois contatos voltam a ser independentes, cada um no seu canal. O que foi gravado no contato do WhatsApp ao vincular continua lá."
        confirmText="Desvincular"
        cancelText="Cancelar"
        variant="destructive"
        isLoading={unlinkMutation.isPending}
        icon={<Unlink className="h-5 w-5 text-destructive" />}
      />
    </div>
  );
};
