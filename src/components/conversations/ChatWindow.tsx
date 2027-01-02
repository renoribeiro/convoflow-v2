import { nomeDaMarca } from '@/lib/marca/atual';
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { falhouSemDado } from '@/lib/query/estadoDaLista';
import React, { useState, useEffect, useLayoutEffect, useMemo, useRef, Suspense, lazy } from 'react';
import { useIsMobile } from '@/hooks/use-mobile';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Send,
  Paperclip,
  Smile,
  MoreVertical,
  AlertCircle,
  Edit,
  Tag,
  Archive,
  EyeOff,
  X,
  Image as ImageIcon,
  FileText as FileTextIcon,
  FileAudio as FileAudioIcon,
  MessageCircle,
  Search,
  PanelRightOpen,
  PanelRightClose,
  ArrowLeft,
  SquareX,
  MapPin,
} from 'lucide-react';
import { format, isToday, differenceInMinutes } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { useSupabaseQuery } from '@/hooks/useSupabaseQuery';
import { useSupabaseMutation } from '@/hooks/useSupabaseMutation';
import { useMessages, useSendMessage, useMarkMessagesAsRead, getAllMessages } from '@/hooks/useMessages';
import { useInView } from 'react-intersection-observer';
import { useTenant } from '@/contexts/TenantContext';
import { toast } from 'sonner';
import { EmptyState } from '@/components/shared/EmptyState';
import { Link } from 'react-router-dom';
import { tutorialKey } from '@/lib/help/tutorials';
import {
  useConversation,
  useMarkConversationAsRead,
  useArchiveConversation,
} from '@/hooks/useConversations';
import { useEndChatbotSession, SESSION_END_FORBIDDEN_MESSAGE } from '@/hooks/useEndChatbotSession';
import { invalidateConversationCounts } from '@/lib/conversations/countKeys';
import {
  asChannel,
  initialsOf,
  nameInitials,
  type ConversationChannel,
} from '@/lib/conversations/channel';
import { contactDisplayName, instagramHandle } from '@/lib/instagram/contactProfile';
import { useInstagramContactProfiles } from '@/hooks/useInstagramContactProfiles';
import { useConversationBotSession } from '@/hooks/useChatbotSessions';
import { useRealtimeMessages } from '@/hooks/useRealtimeMessages';
import { useWhatsAppInstancesWithAdapter, pickActiveInstance } from '@/hooks/useWhatsAppApi';
import { resolveConversationInstance } from '@/lib/conversations/instanceForConversation';
import { useInstagramReplyWindow } from '@/hooks/useInstagramReplyWindow';
import {
  INSTAGRAM_COMPOSER_TEXT,
  INSTAGRAM_TEXT_MAX_BYTES,
  INSTAGRAM_TEXT_WARN_BYTES,
  isInstagramConnectionExpired,
  utf8ByteLength,
} from '@/lib/instagram/reply';
import { sendInstagramReply } from '@/services/instagram/sendInstagramReply';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { WhatsAppAdapterError } from '@/services/whatsapp';
import { uploadWhatsAppMedia, detectMediaTypeFromMime } from '@/services/whatsapp/media-upload';
import { motivoDocumentoGrande } from '@/lib/whatsapp/limiteDocumento';
import { useMediaLinks } from '@/hooks/useMediaLinks';
import { ehArquivoDeAudio, validarAudioAnexado } from '@/lib/audio/audioFile';
import { MOTIVOS_AUDIO_BLOQUEADO, motivoAudioBloqueado } from '@/lib/conversations/audioBlock';
import { logger } from '@/lib/logger';
import { camposDaFalha } from '@/lib/whatsapp/failureFields';
import { SendLocationDialog } from './SendLocationDialog';
import { textoDaLocalizacao, type PontoDoMapa } from '@/lib/conversations/localizacao';
import { reenvioDaMensagem } from '@/lib/conversations/falhaDaMensagem';
import { idsParaMarcarComoLidas, naoLidasDoCliente } from '@/lib/conversations/lidaAoAbrir';
import { usePaginaVisivel } from '@/hooks/usePaginaVisivel';
import { cn, formatPhoneBR } from '@/lib/utils';
import { MessageBubble, citacaoLimpa, type RenderableMessage } from './MessageBubble';
import { DicaDoCampo } from '@/components/shared/DicaDoCampo';
import { LeadTagsDialog } from '@/components/etiquetas/LeadTagsDialog';
import { ContactPanel } from './ContactPanel';
import { ChatSearchBar } from './ChatSearchBar';
import { QuickRepliesPopover } from './QuickRepliesPopover';
import { SaveQuickReplyDialog } from './SaveQuickReplyDialog';
import { shouldOpenQuickReplies } from './quickReplyContext';
import { AudioRecorder } from './AudioRecorder';
import { SendTemplateDialog } from './SendTemplateDialog';
import { ConversationOwnerControl } from './ConversationOwnerControl';
import { BotSessionBadge } from './BotSessionBadge';
import { AgenteIaNaConversa } from './AgenteIaNaConversa';
import { decidirSugestao } from '@/hooks/useAgenteNaConversa';
import { insertAtSelection } from './composerInsert';
import ErrorBoundary from '@/components/ErrorBoundary';

/** Rótulo do tipo da mensagem citada, quando ela não tem texto. */
function rotuloDoTipo(tipo: string | null | undefined): string {
  switch (tipo) {
    case 'image': return 'Foto';
    case 'video': return 'Vídeo';
    case 'audio': return 'Áudio';
    case 'document': return 'Documento';
    case 'sticker': return 'Figurinha';
    case 'location': return 'Localização';
    default: return 'Mensagem';
  }
}

// O seletor de emoji (biblioteca + lista em português) só baixa no primeiro clique.
const EmojiPickerPanel = lazy(() => import('./EmojiPickerPanel'));

interface ChatWindowProps {
  conversationId?: string;
  /** Controlled in-conversation search visibility (driven by the page shortcut hook). */
  searchOpen?: boolean;
  onSearchOpenChange?: (open: boolean) => void;
  /** Controlled contact panel visibility (driven by the page + persisted to localStorage). */
  panelOpen?: boolean;
  onPanelOpenChange?: (open: boolean) => void;
  /** When provided (mobile), shows a back arrow in the header to return to the list. */
  onBack?: () => void;
  /**
   * Avisa o canal da conversa aberta, para a chave WhatsApp/Instagram da página
   * acompanhar (link direto para uma conversa do outro canal, por exemplo).
   */
  onChannelDetected?: (channel: ConversationChannel) => void;
  /**
   * Abre outra conversa na mesma tela — o atalho do painel do contato para a
   * conversa do outro canal quando os contatos estão vinculados.
   */
  onOpenConversation?: (conversationId: string) => void;
}

/** Max auto-grow height for the message textarea (~5 rows). */
const MAX_TEXTAREA_HEIGHT = 120;

/** API Oficial fora da janela de 24 horas: uma linha, no lugar do campo de mensagem. */
export const TEXTO_FORA_DA_JANELA =
  'Mais de 24 horas sem mensagem do cliente: pela regra da Meta, só um template aprovado reabre a conversa.';

/**
 * Ponteiro grosso = dedo (celular/tablet). Serve para NÃO puxar o foco de volta
 * ao campo nesses aparelhos: puxar abriria o teclado virtual sem o usuário pedir.
 */
function isCoarsePointer(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return false;
  }
}

/** Parses webhook metadata that some providers store as JSON inside `content`. */
function parseContentMeta(content: string | null): Record<string, any> {
  if (typeof content === 'string' && content.startsWith('{')) {
    try {
      return JSON.parse(content);
    } catch {
      return {};
    }
  }
  return {};
}

/** Best-effort extraction of a quoted/reply reference from parsed metadata.
 *  NOTE: the `messages` table has no quoted column — this only resolves when a
 *  provider webhook embedded the reference inside the JSON content. */
function extractQuoted(meta: Record<string, any>): RenderableMessage['quoted'] {
  const q = meta?.quoted ?? meta?.context?.quoted ?? meta?.quotedMessage ?? null;
  if (q && typeof q === 'object') {
    return {
      id: String(q.id ?? q.stanzaId ?? ''),
      content: q.content ?? q.text ?? q.body ?? null,
      sender: q.sender ?? q.author ?? q.participant ?? null,
    };
  }
  return null;
}

function lastSeenLabel(iso?: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  const mins = differenceInMinutes(new Date(), d);
  if (mins < 1) return 'Última interação agora há pouco';
  if (mins < 60) return `Última interação há ${mins} min`;
  if (isToday(d)) return `Última interação às ${format(d, 'HH:mm', { locale: ptBR })}`;
  return `Última interação em ${format(d, 'dd/MM', { locale: ptBR })} às ${format(d, 'HH:mm', { locale: ptBR })}`;
}

export const ChatWindow = ({
  conversationId,
  searchOpen = false,
  onSearchOpenChange,
  panelOpen = false,
  onPanelOpenChange,
  onBack,
  onChannelDetected,
  onOpenConversation,
}: ChatWindowProps) => {
  // Celular: cabeçalho numa linha (busca e detalhes vão para o menu ⋮) e
  // campo de digitar sem o botão de emoji (o teclado do celular já tem).
  const celular = useIsMobile();
  const [message, setMessage] = useState('');
  const [isSending, setIsSending] = useState(false);
  // Sugestão do Agente de IA que a pessoa pôs no campo para mudar ("Editar").
  // Vale só nesta conversa e até o campo ficar vazio.
  const [sugestaoNoCampo, setSugestaoNoCampo] = useState<{ conversationId: string; id: string } | null>(null);
  const sugestaoEmEdicao = sugestaoNoCampo && sugestaoNoCampo.conversationId === conversationId ? sugestaoNoCampo.id : null;
  useEffect(() => {
    if (message === '') setSugestaoNoCampo(null);
  }, [message]);
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  // "Localização", no clipe (lote 6f, B5, decisão D4).
  const [locationOpen, setLocationOpen] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [quickRepliesOpen, setQuickRepliesOpen] = useState(false);
  // Salvar uma mensagem já enviada como resposta rápida. O texto fica em estado
  // próprio: o diálogo é montado uma vez e reaproveitado a cada mensagem.
  const [saveQuickReplyOpen, setSaveQuickReplyOpen] = useState(false);
  const [quickReplyDraft, setQuickReplyDraft] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingFilePreview, setPendingFilePreview] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<RenderableMessage | null>(null);
  // A bolha que está sendo reenviada (só uma por vez).
  const [reenviandoId, setReenviandoId] = useState<string | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isTagDialogOpen, setIsTagDialogOpen] = useState(false);
  const [isEndSessionOpen, setIsEndSessionOpen] = useState(false);
  // Contact is "typing" — no provider currently emits inbound typing to the client,
  // so this stays false. The UI slot below the name is ready for when it does.
  const [isContactTyping] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    phone: '',
    lead_source_id: '',
    current_stage_id: '',
  });

  // In-conversation search.
  const [searchTerm, setSearchTerm] = useState('');
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // Onde o cursor deve ficar depois de um emoji. Ao trocar o valor do campo o
  // navegador joga o cursor para o fim; o efeito devolve, e o próximo emoji cai
  // logo depois do anterior.
  const pendingCaretRef = useRef<number | null>(null);
  useLayoutEffect(() => {
    const caret = pendingCaretRef.current;
    if (caret === null) return;
    pendingCaretRef.current = null;
    textareaRef.current?.setSelectionRange(caret, caret);
  }, [message]);
  const typingTimerRef = useRef<number | null>(null);
  const lastTypingSentRef = useRef<number>(0);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const { tenant } = useTenant();
  const queryClient = useQueryClient();

  const { instances } = useWhatsAppInstancesWithAdapter();

  // Buscar conversa por ID da conversa para obter contact_id e dados do contato
  const { data: conversation, isLoading: conversationLoading, error: conversationError } = useConversation(conversationId || '');
  const contact = conversation?.contacts;
  const contactId = conversation?.contact_id;
  const contactTagIds = useMemo(
    () =>
      ((contact as any)?.contact_tags ?? [])
        .map((ct: any) => ct.tags?.id)
        .filter(Boolean) as string[],
    [contact],
  );
  const conversationInstanceId = (conversation as any)?.whatsapp_instance_id ?? null;
  // Canal da conversa (fatia 1 do Instagram). A conversa carrega o seu; o do
  // contato é a rede para dado sem a coluna.
  const conversationChannel: string | null =
    (conversation as any)?.channel ?? (contact as any)?.channel ?? null;
  const isInstagram = conversationChannel === 'instagram';

  // A chave da página segue o canal da conversa aberta.
  useEffect(() => {
    if (!conversationId || !conversation) return;
    onChannelDetected?.(asChannel(conversationChannel));
  }, [conversationId, conversationChannel]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Nome no cabeçalho. Instagram: nome, senão @, senão "Cliente do Instagram". WhatsApp: o de sempre. */
  const headerName = isInstagram
    ? contactDisplayName(contact, 'instagram')
    : contact?.name || 'Contato';
  /** O @ embaixo do nome — só quando o nome já não é o próprio @. */
  const igHandle = isInstagram ? instagramHandle((contact as any)?.username) : null;
  const igHandleLine = igHandle && igHandle !== headerName ? igHandle : null;

  // Active instance + adapter. WhatsApp: o escolhedor de sempre. Qualquer
  // outro canal: SÓ a instância da própria conversa — nunca cai no WhatsApp da
  // Conta (ver instanceForConversation.ts).
  const active = useMemo(
    () =>
      resolveConversationInstance({
        list: instances,
        preferredInstanceId: conversationInstanceId,
        channel: conversationChannel,
        contactPhone: contact?.phone,
        legacyPick: pickActiveInstance,
      }),
    [instances, conversationInstanceId, conversationChannel, contact?.phone],
  );
  const capabilities = active?.adapter.getCapabilities();

  // Conversa do Instagram aberta sem nome ainda: pede o perfil agora (a lista
  // também pede; a marca do servidor garante uma busca só).
  useInstagramContactProfiles({
    contacts: contact ? [contact as any] : [],
    instances,
    enabled: isInstagram,
    onUpdated: () => {
      queryClient.invalidateQueries({ queryKey: ['conversation', conversationId, tenant?.id] });
      queryClient.invalidateQueries({ queryKey: ['conversations', tenant?.id] });
    },
  });

  const messagesQuery = useMessages({
    contactId: contactId || '',
    pageSize: 50,
    enabled: !!contactId,
  });

  const messages = getAllMessages(messagesQuery);
  const messagesLoading = messagesQuery.isLoading;
  const messagesError = messagesQuery.error;

  // ---- Instagram: janela de 24 h, conexão vencida, limite em bytes ---------
  // A última mensagem recebida refaz a consulta da janela quando o cliente
  // escreve de novo.
  const lastInboundMessageId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i]!.direction === 'inbound') return messages[i]!.id as string;
    }
    return null;
  }, [messages]);
  const igWindow = useInstagramReplyWindow(contactId, isInstagram, lastInboundMessageId);
  const igConnectionExpired =
    isInstagram && !!active && isInstagramConnectionExpired(active.row.connection_config, new Date());
  const igBytes = isInstagram ? utf8ByteLength(message.trim()) : 0;
  const igTooLong = igBytes > INSTAGRAM_TEXT_MAX_BYTES;
  /** Por que o compositor do Instagram está travado (null = não está). */
  const igBlockedReason: string | null = !isInstagram
    ? null
    : !active
      ? INSTAGRAM_COMPOSER_TEXT.noConnection
      : igConnectionExpired
        ? INSTAGRAM_COMPOSER_TEXT.connectionExpired
        : !igWindow.isLoading && !igWindow.isError && !igWindow.open
          ? INSTAGRAM_COMPOSER_TEXT.windowClosed
          : null;
  const igSendDisabled = isInstagram && (!!igBlockedReason || igWindow.isLoading || igTooLong);

  useRealtimeMessages({
    contactId: contactId || undefined,
    enabled: !!contactId,
  });

  const syncedContactRef = useRef<string | null>(null);

  // Foto de perfil ao abrir a conversa, uma vez por contato (pelo servidor no
  // Evolution e no WAHA). O histórico antigo não é puxado: as mensagens chegam
  // pelo webhook do provedor (desde 2026-10-26 nada fala com o Evolution pelo
  // navegador, ver docs/RUNBOOK_segredos_das_instancias.md).
  useEffect(() => {
    // Instagram: nada de foto de perfil (o adapter também não faz nada).
    if (!contactId || !contact?.phone || !active || isInstagram) return;
    if (syncedContactRef.current === contactId) return;
    syncedContactRef.current = contactId;

    if (!(contact as any)?.avatar_url) {
      active.adapter
        .getProfilePicture(contact.phone)
        .then(async (url) => {
          if (url) {
            await supabase.from('contacts').update({ avatar_url: url }).eq('id', contactId);
            queryClient.invalidateQueries({ queryKey: ['conversation', conversationId, tenant?.id] });
          }
        })
        .catch(() => {});
    }
  }, [contactId, contact?.phone, (contact as any)?.avatar_url, active, isInstagram, conversationId, tenant?.id, queryClient]);

  const { ref: loadMoreRef, inView } = useInView({
    threshold: 0,
    rootMargin: '100px 0px 0px 0px',
  });

  // Listas de escolha da janela "Editar contato": se não carregarem, a janela
  // diz isso embaixo do campo (lote E do checkup 2026-12).
  const leituraFontes = useSupabaseQuery({
    table: 'lead_sources',
    select: 'id, name',
    filters: tenant?.id ? [{ column: 'tenant_id', operator: 'eq', value: tenant.id }] : [],
    enabled: !!tenant?.id,
  });
  const leadSources = leituraFontes.data ?? [];

  const leituraEtapas = useSupabaseQuery({
    table: 'funnel_stages',
    select: 'id, name',
    filters: tenant?.id ? [{ column: 'tenant_id', operator: 'eq', value: tenant.id }] : [],
    enabled: !!tenant?.id,
  });
  const funnelStages = leituraEtapas.data ?? [];

  const sendMessageMutation = useSendMessage();
  const markAsReadMutation = useMarkMessagesAsRead();
  const markConversationAsReadMutation = useMarkConversationAsRead();
  const archiveConversationMutation = useArchiveConversation();
  const endChatbotSessionMutation = useEndChatbotSession();
  // Sessão ativa de chatbot neste contato (lida do mapa da Loja, o mesmo cache
  // da lista). null = nenhum bot conduzindo; o selo e o item do menu seguem isso.
  const { session: botSession, botName } = useConversationBotSession(contactId, conversationInstanceId);

  const updateContactMutation = useSupabaseMutation({
    table: 'contacts',
    operation: 'update',
    onSuccess: () => {
      toast.success('Contato atualizado com sucesso!');
      setIsEditModalOpen(false);
    },
    onError: () => {
      toast.error('Não foi possível salvar o contato. Tente de novo em instantes.');
    },
  });

  useEffect(() => {
    if (inView && messagesQuery.hasNextPage && !messagesQuery.isFetchingNextPage) {
      messagesQuery.fetchNextPage();
    }
  }, [inView, messagesQuery]);

  useEffect(() => {
    // Don't yank the scroll while the user is navigating search results.
    if (searchOpen) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, searchOpen]);

  useEffect(() => {
    // O seletor fica aberto para vários emojis seguidos: clicar nele, no botão
    // que o abre (é o próprio botão que fecha) ou no campo de mensagem (para
    // digitar entre um emoji e outro) não o fecha. Qualquer outro clique fecha.
    const handleClickOutside = (event: MouseEvent) => {
      if (!showEmojiPicker) return;
      const target = event.target as Element;
      if (target.closest('.emoji-picker, [data-emoji-toggle]') || target === textareaRef.current) return;
      setShowEmojiPicker(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showEmojiPicker]);

  // ESC closes the emoji picker / quick replies FIRST (highest priority). Capture
  // phase + stopPropagation prevents the page-level ESC chain from also firing.
  useEffect(() => {
    if (!showEmojiPicker && !quickRepliesOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const wasEmojiOpen = showEmojiPicker;
        setShowEmojiPicker(false);
        setQuickRepliesOpen(false);
        e.stopPropagation();
        // O foco estava na busca do seletor, que some: devolve ao campo.
        if (wasEmojiOpen) refocusComposer();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [showEmojiPicker, quickRepliesOpen]);

  // Abrir a conversa marca como lida: aqui e, desde o lote 6d (decisão D4),
  // no WhatsApp do cliente (os dois riscos azuis), como o próprio WhatsApp
  // faz. Só a conversa ABERTA e só com a aba à vista: mensagem que chega com a
  // aba escondida espera a pessoa voltar. Conversa que ninguém abriu nunca
  // manda recibo. Os ids do WhatsApp ficam guardados até o número estar
  // pronto, e cada um sai uma vez só.
  const paginaVisivel = usePaginaVisivel();
  // Cada id guarda o número por onde a mensagem chegou: o recibo só sai pelo
  // número da conversa, para as mensagens que chegaram por ele.
  const recibosRef = useRef<{
    contactId: string | null;
    pendentes: Array<{ id: string; numero: string | null }>;
    enviados: Set<string>;
  }>({
    contactId: null,
    pendentes: [],
    enviados: new Set(),
  });
  useEffect(() => {
    if (!contactId || !paginaVisivel) return;
    if (recibosRef.current.contactId !== contactId) {
      recibosRef.current = { contactId, pendentes: [], enviados: new Set() };
    }
    const recibos = recibosRef.current;
    const unreadMessages = naoLidasDoCliente(messages);
    if (unreadMessages.length > 0) {
      markAsReadMutation.mutate({
        contactId,
        messageIds: unreadMessages.map((msg) => msg.id),
      });
      for (const m of unreadMessages) {
        const [id] = idsParaMarcarComoLidas([m]);
        if (id && !recibos.enviados.has(id) && !recibos.pendentes.some((x) => x.id === id)) {
          recibos.pendentes.push({ id, numero: (m as any).whatsapp_instance_id ?? null });
        }
      }
    }
    const phone = phoneOf(contact);
    if (recibos.pendentes.length === 0 || !active || !phone || isInstagram || !active.adapter.isReadyToSend()) return;
    const doNumero = recibos.pendentes.filter((x) => !x.numero || x.numero === active.row.id);
    recibos.pendentes = [];
    const ids = doNumero.map((x) => x.id).slice(-50);
    ids.forEach((id) => recibos.enviados.add(id));
    if (ids.length) active.adapter.markRead(phone, ids).catch(() => {});
  }, [contactId, messages.length, paginaVisivel, active?.row.id, active?.row.status, contact?.phone]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!paginaVisivel) return;
    if (conversationId && conversation?.unread_count && conversation.unread_count > 0) {
      markConversationAsReadMutation.mutate(conversationId);
    }
  }, [conversationId, conversation?.unread_count, paginaVisivel]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cálculo da janela de 24h (Meta)
  const lastInboundAt = useMemo(() => {
    const inbound = messages.filter((m) => m.direction === 'inbound');
    if (!inbound.length) return null;
    return new Date(inbound[inbound.length - 1]!.created_at);
  }, [messages]);
  const outsideMetaWindow = useMemo(() => {
    if (!capabilities?.requiresTemplateOutsideWindow) return false;
    if (!lastInboundAt) return true;
    const ms = Date.now() - lastInboundAt.getTime();
    return ms > 24 * 60 * 60 * 1000;
  }, [capabilities?.requiresTemplateOutsideWindow, lastInboundAt]);

  // Collect unique campaign_ids from messages so we can resolve their names.
  const campaignIds = useMemo(() => {
    const ids = new Set<string>();
    messages.forEach((m: any) => {
      if (m.campaign_id) ids.add(m.campaign_id as string);
    });
    return [...ids];
  }, [messages]);

  const { data: campaignNames } = useQuery({
    queryKey: ['campaign-names', ...campaignIds],
    queryFn: async () => {
      if (campaignIds.length === 0) return {} as Record<string, string>;
      const { data } = await supabase
        .from('mass_message_campaigns')
        .select('id, name')
        .in('id', campaignIds);
      const map: Record<string, string> = {};
      (data ?? []).forEach((row: { id: string; name: string }) => {
        map[row.id] = row.name;
      });
      return map;
    },
    enabled: campaignIds.length > 0,
    staleTime: 5 * 60 * 1000,
  });

  // Mídia: o bucket é privado; a bolha recebe o link temporário (1 h) que a
  // função media-links entrega a quem vê a mensagem. Ver useMediaLinks.
  const resolverMidia = useMediaLinks(messages);

  // Hook precisa ficar ANTES dos early returns para manter contagem estável.
  const renderable: RenderableMessage[] = useMemo(() => {
    return messages.map((m: any) => {
      const meta = parseContentMeta(m.content ?? null);
      const midia = resolverMidia(m.id, m.media_url ?? null);
      return {
        id: m.id,
        content: m.content ?? null,
        created_at: m.created_at,
        direction: m.direction,
        status: m.status,
        message_type: m.message_type ?? 'text',
        media_url: midia.url,
        media_state: midia.state,
        metadata: Object.keys(meta).length ? meta : null,
        quoted: extractQuoted(meta),
        source: m.source ?? null,
        sugestao_ia: !!m.metadata?.agente_ia_sugestao,
        campaign_id: m.campaign_id ?? null,
        campaign_name: m.campaign_id && campaignNames ? (campaignNames[m.campaign_id] ?? null) : null,
        is_from_bot: m.is_from_bot ?? null,
        ad_referral: (m.ad_referral as RenderableMessage['ad_referral']) ?? null,
        provider_message_id: m.evolution_message_id ?? null,
        error_code: m.error_code ?? null,
        error_message: m.error_message ?? null,
      };
    });
  }, [messages, campaignNames, resolverMidia]);

  // ---- In-conversation search (client-side over loaded messages) ----
  const matchIds = useMemo(() => {
    const t = searchTerm.trim().toLowerCase();
    if (!searchOpen || t.length === 0) return [] as string[];
    return renderable.filter((m) => (m.content || '').toLowerCase().includes(t)).map((m) => m.id);
  }, [renderable, searchTerm, searchOpen]);

  const activeMatchId = matchIds[activeMatchIndex];

  useEffect(() => {
    setActiveMatchIndex(0);
  }, [searchTerm, searchOpen]);

  useEffect(() => {
    if (activeMatchId) {
      messageRefs.current[activeMatchId]?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [activeMatchId]);

  // Server-side total (older, not-yet-loaded history) — informational only.
  const { data: serverMatchCount } = useQuery({
    queryKey: ['chat-search-count', contactId, tenant?.id, searchTerm.trim()],
    enabled: searchOpen && searchTerm.trim().length >= 2 && !!contactId && !!tenant?.id,
    queryFn: async () => {
      const { count } = await supabase
        .from('messages')
        .select('id', { count: 'exact', head: true })
        .eq('tenant_id', tenant!.id)
        .eq('contact_id', contactId!)
        .ilike('content', `%${searchTerm.trim()}%`);
      return count ?? 0;
    },
    staleTime: 30 * 1000,
  });

  const hasMoreServerMatches = (serverMatchCount ?? 0) > matchIds.length;

  // Early returns APÓS todos os hooks
  if (!conversationId) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center h-full bg-card">
        <EmptyState
          icon={<MessageCircle className="w-full h-full" />}
          title="Nenhuma conversa selecionada"
          description="Selecione uma conversa da lista para começar a conversar"
        />
        {/* Entrada do tutorial do dia a dia para quem não é novo: a lista
            "Primeiros passos" do Dashboard só aparece para quem chegou depois
            de 2026-10-21 (ou pediu "Ver tutorial de novo" na Ajuda). */}
        <Link
          to={`/dashboard/help#${tutorialKey('atender-conversas')}`}
          className="-mt-8 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-primary hover:underline"
        >
          Primeira vez por aqui? Veja como atender conversas no dia a dia.
        </Link>
      </div>
    );
  }

  // Só troca a conversa pelo erro quando não há nada na tela: releitura que
  // falha em segundo plano não apaga as mensagens (lote E do checkup 2026-12).
  if ((conversationError && conversation === undefined) || (messagesError && messagesQuery.data === undefined)) {
    return (
      <div className="flex-1 flex items-center justify-center p-4 h-full bg-card">
        <ErroAoCarregar
          oQue="a conversa"
          tentando={messagesQuery.isFetching}
          onTentarDeNovo={() => {
            void messagesQuery.refetch();
            void queryClient.invalidateQueries({ queryKey: ['conversation', conversationId] });
          }}
        />
      </div>
    );
  }

  const handleEditContact = () => {
    if (contact) {
      setEditForm({
        name: contact.name || '',
        phone: contact.phone || '',
        lead_source_id: (contact as any).lead_source_id || '',
        current_stage_id: (contact as any).current_stage_id || '',
      });
      setIsEditModalOpen(true);
    }
  };

  const handleSaveContact = () => {
    if (!contact?.id) return;
    updateContactMutation.mutate({
      data: {
        name: editForm.name?.trim() || null,
        // Contato do Instagram não tem telefone: mandar o campo gravaria '' no
        // lugar de NULL. O identificador dele é o do Instagram (external_id).
        ...(isInstagram ? {} : { phone: editForm.phone }),
        lead_source_id: editForm.lead_source_id || null,
        current_stage_id: editForm.current_stage_id || null,
      },
      options: { filter: { column: 'id', operator: 'eq', value: contact.id } },
    });
  };

  const handleArchive = () => {
    if (!conversationId) return;
    archiveConversationMutation.mutate({ conversationId, isArchived: !(conversation as any)?.is_archived });
    if (active) {
      active.adapter.archiveChat(contact?.phone || '', !(conversation as any)?.is_archived).catch(() => {
        // Provider não suportar archive (ex.: Meta) é tratado em-tela; o estado local persiste.
      });
    }
  };

  const handleMarkUnread = async () => {
    if (!conversationId || !tenant?.id) return;
    const { error } = await supabase
      .from('conversations')
      .update({ unread_count: 1, updated_at: new Date().toISOString() })
      .eq('id', conversationId)
      .eq('tenant_id', tenant.id);
    if (error) {
      toast.error('Falha ao marcar conversa como não lida.');
    } else {
      toast.success('Conversa marcada como não lida.');
      queryClient.invalidateQueries({ queryKey: ['conversations', tenant.id] });
      invalidateConversationCounts(queryClient);
    }
  };

  const handleEndChatbotSession = async () => {
    if (!contactId) return;
    try {
      // Mira a sessão que o selo mostrou; a instância dela pode não ser a da
      // conversa (contato antigo), por isso vai a da sessão quando existe.
      const { ended } = await endChatbotSessionMutation.mutateAsync({
        contactId,
        whatsappInstanceId: botSession?.whatsapp_instance_id ?? conversationInstanceId,
        sessionId: botSession?.id ?? null,
      });
      if (ended) {
        toast.success('Sessão do bot encerrada. A partir daqui é você quem responde.');
      } else {
        toast.info('Nenhuma sessão do bot ativa neste contato.');
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      toast.error(
        msg === SESSION_END_FORBIDDEN_MESSAGE
          ? msg
          : 'Falha ao encerrar a sessão do bot. Tente novamente.',
      );
    } finally {
      setIsEndSessionOpen(false);
    }
  };

  /**
   * Shared media sender used by the attachment flow and the audio recorder.
   * Devolve false quando uma guarda barrou ANTES do envio (nada subiu, nada foi
   * gravado): quem chamou mantém o arquivo/a prévia para a pessoa decidir.
   */
  const sendMediaFile = async (
    file: File,
    caption: string,
    opcoes: { voz?: boolean } = {},
  ): Promise<boolean> => {
    // Os controles de mídia nem aparecem numa conversa do Instagram; isto é a
    // rede de baixo.
    if (isInstagram) {
      toast.error('O Instagram só responde texto por aqui.');
      return false;
    }
    if (!contactId || !tenant?.id || !active) {
      toast.error('Esta conversa não tem um número de WhatsApp para responder. Peça ao Gestor da Loja para conectar um em Números de WhatsApp.');
      return false;
    }
    if (!active.adapter.isReadyToSend()) {
      toast.error(active.adapter.notReadyReason ?? `O número "${active.row.name}" está desconectado. Peça ao Gestor da Loja para reconectar.`);
      return false;
    }
    const phone = phoneOf(contact);
    if (!phone) {
      toast.error(SEM_ENDERECO);
      return false;
    }
    // Número oficial fora da janela de 24 h: o servidor recusaria (131047).
    // Barra aqui, antes de subir o arquivo.
    if (outsideMetaWindow) {
      toast.error(MOTIVOS_AUDIO_BLOQUEADO.janelaFechada);
      return false;
    }
    // A rede de baixo do limite de documento: nada sobe se passar de 30 MB.
    const grande = motivoDocumentoGrande(active.row.provider, file);
    if (grande) {
      toast.error(grande);
      return false;
    }
    const uploaded = await uploadWhatsAppMedia(file, tenant.id);
    const mediaType = detectMediaTypeFromMime(uploaded.mimeType);
    // Áudio não leva legenda no WhatsApp: nenhum provider a entrega. Não vai
    // e não é gravada (a conversa não pode mostrar texto que o cliente não viu).
    const legenda = mediaType === 'audio' ? '' : caption;
    // Bucket privado: todo provedor recebe o caminho, e o envio sai pelo
    // servidor (whatsapp-send-message). A Meta baixa por um link que o
    // servidor assina com o token de quem envia; para Evolution e WAHA o
    // servidor lê o arquivo e manda os bytes. Nenhum arquivo fica público.
    const providerResult = await active.adapter.sendMedia(phone, {
      mediaUrl: uploaded.signedUrl,
      mediaPath: uploaded.path,
      mediaType,
      mimeType: uploaded.mimeType,
      fileName: uploaded.fileName,
      caption: legenda || undefined,
      ptt: mediaType === 'audio' ? Boolean(opcoes.voz) : undefined,
      // O id do WhatsApp, não o nosso: é ele que faz a citação aparecer.
      quotedMessageId: replyTo?.provider_message_id ?? undefined,
    });
    const status = providerResult?.status === 'sent' || providerResult?.status === 'pending' ? 'sent' : 'failed';
    if (status === 'failed') {
      toast.error(`O arquivo não foi enviado. ${providerResult?.error || 'Tente de novo em instantes.'}`);
    }
    await sendMessageMutation.mutateAsync({
      contact_id: contactId,
      whatsapp_instance_id: active.row.id,
      content: legenda,
      direction: 'outbound',
      message_type: mediaType,
      // Só o caminho: o link vence; a bolha pede um novo (useMediaLinks).
      media_url: uploaded.path,
      status,
      // Guarda o id do provider (wamid) p/ o webhook avançar delivered/read.
      evolution_message_id: providerResult?.providerMessageId ?? null,
      is_from_bot: false,
      ...(status === 'failed' ? camposDaFalha(providerResult) : {}),
    } as any);
    return true;
  };

  const handleSendAudio = async (file: File, opcoes: { voz: boolean }) => {
    try {
      const saiu = await sendMediaFile(file, '', opcoes);
      if (saiu) setReplyTo(null);
      return saiu;
    } catch (e) {
      logger.error('[ChatWindow] envio de áudio falhou', {
        error: e instanceof Error ? e.message : String(e),
      });
      throw e; // let AudioRecorder show its own toast
    }
  };

  /**
   * Localização (lote 6f, B5, decisão D4): pelo servidor, nos três provedores
   * (Evolution, WAHA e API Oficial). As mesmas guardas do anexo: barrada antes
   * do envio, devolve false e a janela fica; saiu ou falhou, a linha é gravada
   * (a que falhou leva o motivo embaixo) e devolve true.
   */
  const handleSendLocation = async (ponto: PontoDoMapa): Promise<boolean> => {
    if (isInstagram) {
      toast.error('O Instagram só responde texto por aqui.');
      return false;
    }
    if (bloqueioDoEnvio || !contactId || !active) {
      toast.error(bloqueioDoEnvio ?? 'Esta conversa não tem um número de WhatsApp para responder.');
      return false;
    }
    try {
      const resultado = await active.adapter.sendLocation(phoneOf(contact), {
        latitude: ponto.latitude,
        longitude: ponto.longitude,
        name: ponto.nome,
        address: ponto.endereco,
      });
      const status = resultado?.status === 'sent' || resultado?.status === 'pending' ? 'sent' : 'failed';
      if (status === 'failed') {
        toast.error(`A localização não foi enviada. ${resultado?.error || 'Tente de novo em instantes.'}`);
      }
      await sendMessageMutation.mutateAsync({
        contact_id: contactId,
        whatsapp_instance_id: active.row.id,
        content: textoDaLocalizacao(ponto),
        direction: 'outbound',
        message_type: 'location',
        // A bolha monta o cartão do mapa a partir daqui (MediaLocation).
        metadata: {
          latitude: ponto.latitude,
          longitude: ponto.longitude,
          ...(ponto.nome ? { name: ponto.nome } : {}),
          ...(ponto.endereco ? { address: ponto.endereco } : {}),
        },
        status,
        evolution_message_id: resultado?.providerMessageId ?? null,
        is_from_bot: false,
        ...(status === 'failed' ? camposDaFalha(resultado) : {}),
      } as any);
      return true;
    } catch (e) {
      logger.error('[ChatWindow] envio de localização falhou', { error: e instanceof Error ? e.message : String(e) });
      toast.error('A localização não foi enviada. Tente de novo em instantes.');
      return false;
    }
  };

  /**
   * Resposta de texto para o Instagram (fatia 3). Caminho próprio: nunca passa
   * pelo envio do WhatsApp logo abaixo. A linha é gravada com a sessão do
   * usuário (autor e participante); ver sendInstagramReply.
   */
  /** Manda o texto pelo Instagram e grava a linha. true = saiu. */
  const enviarNoInstagram = async (text: string): Promise<boolean> => {
    if (!contactId || !tenant?.id || !active) return false;
    const res = await sendInstagramReply({
      client: supabase as unknown as Parameters<typeof sendInstagramReply>[0]['client'],
      adapter: active.adapter,
      tenantId: (conversation as any)?.tenant_id ?? tenant.id,
      instanceId: active.row.id,
      contactId,
      recipientId: (contact as any)?.external_id ?? '',
      text,
    });
    queryClient.invalidateQueries({ queryKey: ['messages', contactId, tenant.id] });
    queryClient.invalidateQueries({ queryKey: ['conversations', tenant.id] });

    if (!res.ok) {
      toast.error(res.error);
      if (res.reason === 'outside_window') {
        queryClient.invalidateQueries({ queryKey: ['instagram-window', contactId] });
      }
      return false;
    }
    if (res.warning && res.warning !== 'sem_message_id') toast.warning(res.warning);
    return true;
  };

  const handleSendInstagram = async () => {
    const text = message.trim();
    if (!text || !contactId || !tenant?.id) return;
    if (igBlockedReason) {
      toast.error(igBlockedReason);
      return;
    }
    if (!active) {
      toast.error(INSTAGRAM_COMPOSER_TEXT.noConnection);
      return;
    }
    if (igTooLong) {
      toast.error(INSTAGRAM_COMPOSER_TEXT.tooLong(igBytes));
      return;
    }

    setIsSending(true);
    try {
      // Não saiu: o texto fica no campo para o atendente decidir.
      if (!(await enviarNoInstagram(text))) return;
      setMessage('');
      resetTextareaHeight();
    } catch (e) {
      logger.error('[ChatWindow] envio pelo Instagram falhou', {
        error: e instanceof Error ? e.message : String(e),
      });
      toast.error('A mensagem não saiu pelo Instagram. Tente de novo em instantes.');
    } finally {
      setIsSending(false);
      refocusComposer();
    }
  };

  const handleSendMessage = async () => {
    if (!contactId || isSending || !tenant?.id) return;
    if (!message.trim() && !pendingFile) return;
    if (isInstagram) {
      await handleSendInstagram();
      return;
    }
    if (!active) {
      toast.error('Esta conversa não tem um número de WhatsApp para responder. Peça ao Gestor da Loja para conectar um em Números de WhatsApp.');
      return;
    }
    if (!active.adapter.isReadyToSend()) {
      toast.error(active.adapter.notReadyReason ?? `O número "${active.row.name}" está desconectado. Peça ao Gestor da Loja para reconectar.`);
      return;
    }
    // Contato sem telefone: até a fatia 1 do Instagram isso era impossível
    // (contacts.phone era NOT NULL). Agora é possível, e sem esta guarda o
    // envio sairia com destinatário vazio — o provedor devolveria um erro
    // genérico e a mensagem ficaria "pending" para sempre na tela.
    if (!phoneOf(contact)) {
      toast.error(SEM_ENDERECO);
      return;
    }
    // Fora da janela de 24 horas a tela nem mostra o campo (só "Enviar
    // template"); isto segura um envio que chegue por outro caminho. A Meta
    // recusaria, e o servidor também recusa (whatsapp-send-message).
    if (outsideMetaWindow) {
      toast.error(TEXTO_FORA_DA_JANELA);
      return;
    }

    setIsSending(true);
    const text = message.trim();
    // Áudio anexado com texto no campo: o áudio vai sem legenda (o WhatsApp
    // não aceita) e o texto FICA no campo para a pessoa enviar em seguida.
    let manterTexto = false;

    try {
      if (pendingFile) {
        const ehAudio = detectMediaTypeFromMime(pendingFile.type) === 'audio';
        try {
          const saiu = await sendMediaFile(pendingFile, ehAudio ? '' : text);
          // Guarda barrou antes de subir: o arquivo continua anexado.
          if (!saiu) return;
          if (ehAudio && text) {
            manterTexto = true;
            toast.info('Áudio enviado. O WhatsApp não aceita legenda em áudio: seu texto ficou no campo para você enviar.');
          }
        } catch (e) {
          const err = e instanceof Error ? e.message : String(e);
          toast.error(`Falha no upload da mídia: ${err}`);
        }
      } else if (text) {
        // Sugestão editada: marca antes, para o agente saber que a resposta
        // dele foi usada. Se já não valia, o texto vai como mensagem comum.
        const usada = sugestaoEmEdicao && (await decidirSugestao(sugestaoEmEdicao, 'enviada').catch(() => false));
        await enviarTexto(text, replyTo?.provider_message_id ?? undefined, usada ? sugestaoEmEdicao : null);
      }

      if (!manterTexto) {
        setMessage('');
        resetTextareaHeight();
      }
      setPendingFile(null);
      if (pendingFilePreview) URL.revokeObjectURL(pendingFilePreview);
      setPendingFilePreview(null);
      setReplyTo(null);
    } catch (e) {
      // O código e o texto técnico ficam no log; a tela diz o que fazer.
      logger.error('[ChatWindow] envio falhou', {
        code: e instanceof WhatsAppAdapterError ? e.code : undefined,
        error: e instanceof Error ? e.message : String(e),
      });
      toast.error('A mensagem não foi enviada. Tente de novo em instantes.');
    } finally {
      setIsSending(false);
      refocusComposer();
    }
  };

  /**
   * Texto pelo número da conversa (WhatsApp). Envio otimista: grava já como
   * "pending" para a mensagem aparecer na hora (relógio), sem esperar o
   * round-trip até o provedor. Depois atualiza para o status real, guarda o id
   * do WhatsApp (p/ o webhook avançar entregue/lida) e, se falhou, o motivo,
   * que a bolha mostra embaixo dela.
   */
  const enviarTexto = async (text: string, quotedMessageId?: string, sugestaoDoAgente?: string | null) => {
    if (!contactId || !tenant?.id || !active) return;
    const pending = await sendMessageMutation.mutateAsync({
      contact_id: contactId,
      whatsapp_instance_id: active.row.id,
      content: text,
      direction: 'outbound',
      message_type: 'text',
      status: 'pending',
      is_from_bot: false,
      // Resposta escrita pelo Agente de IA e aprovada por quem atende: com a
      // marca, o banco não entende que uma pessoa assumiu a conversa.
      ...(sugestaoDoAgente ? { metadata: { agente_ia_sugestao: sugestaoDoAgente } } : {}),
    } as any);

    const providerResult = await active.adapter.sendText(phoneOf(contact), text, {
      // O id do WhatsApp (wamid.* na Meta), não o nosso: é ele que faz a
      // citação aparecer para o cliente. Sem ele, vai sem citação.
      quotedMessageId,
      linkPreview: true,
    });
    const status =
      providerResult?.status === 'sent' || providerResult?.status === 'pending' ? 'sent' : 'failed';
    if (status === 'failed') {
      toast.error(`A mensagem não foi enviada. ${providerResult?.error || 'Tente de novo em instantes.'}`);
    }

    const pendingId = (pending as any)?.id;
    if (pendingId) {
      await supabase
        .from('messages')
        .update({
          status,
          evolution_message_id: providerResult?.providerMessageId ?? null,
          ...(status === 'failed' ? camposDaFalha(providerResult) : {}),
        })
        .eq('id', pendingId);
      queryClient.invalidateQueries({ queryKey: ['messages', contactId, tenant.id] });
      queryClient.invalidateQueries({ queryKey: ['conversations', tenant.id] });
    }
  };

  /**
   * "Reenviar" na bolha que falhou (achado 37, decisão D12): uma mensagem
   * NOVA com o mesmo texto, pelo mesmo caminho do campo; a que falhou fica no
   * histórico como estava. Quem decide se dá é reenvioDaMensagem.
   */
  const handleResend = async (msg: RenderableMessage) => {
    const text = (msg.content ?? '').trim();
    if (!text || reenviandoId || isSending) return;
    if (bloqueioDoEnvio) {
      toast.error(bloqueioDoEnvio);
      return;
    }
    setReenviandoId(msg.id);
    try {
      if (isInstagram) await enviarNoInstagram(text);
      else await enviarTexto(text);
    } catch (e) {
      logger.error('[ChatWindow] reenvio falhou', { error: e instanceof Error ? e.message : String(e) });
      toast.error('A mensagem não foi enviada. Tente de novo em instantes.');
    } finally {
      setReenviandoId(null);
    }
  };

  /**
   * Reação na bolha (lote 6d, decisão D4): Evolution, WAHA e API Oficial. A
   * reação vai para a mensagem pelo id do WhatsApp e fica no histórico como
   * uma linha "Você reagiu com", do jeito que a do cliente já aparece; se não
   * saiu, a linha leva o motivo embaixo.
   */
  const handleReact = async (msg: RenderableMessage, emoji: string) => {
    if (!contactId || !active || !msg.provider_message_id) return;
    if (bloqueioDoEnvio) {
      toast.error(bloqueioDoEnvio);
      return;
    }
    try {
      const resultado = await active.adapter.sendReaction(phoneOf(contact), {
        messageId: msg.provider_message_id,
        emoji,
        fromMe: msg.direction === 'outbound',
      });
      const status = resultado?.status === 'sent' || resultado?.status === 'pending' ? 'sent' : 'failed';
      if (status === 'failed') {
        toast.error(`A reação não foi enviada. ${resultado?.error || 'Tente de novo em instantes.'}`);
      }
      await sendMessageMutation.mutateAsync({
        contact_id: contactId,
        whatsapp_instance_id: active.row.id,
        content: emoji,
        direction: 'outbound',
        message_type: 'reaction',
        status,
        evolution_message_id: resultado?.providerMessageId ?? null,
        is_from_bot: false,
        ...(status === 'failed' ? camposDaFalha(resultado) : {}),
      } as any);
    } catch (e) {
      logger.error('[ChatWindow] reação falhou', { error: e instanceof Error ? e.message : String(e) });
      toast.error('A reação não foi enviada. Tente de novo em instantes.');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // Grava na conversa a linha do template enviado. O envio em si acontece dentro
  // do SendTemplateDialog (via adapter.sendTemplate); aqui fica o texto que o
  // cliente leu e o id do envio, para os riscos de entregue e lida avançarem
  // pelo webhook (achado 44). O tipo 'template' é o que tira o "Reenviar" de
  // texto livre de uma linha dessas. useSendMessage.onSuccess invalida a query.
  const handleTemplateSent = async (texto: string, providerMessageId?: string) => {
    if (!contactId || !active) return;
    try {
      await sendMessageMutation.mutateAsync({
        contact_id: contactId,
        whatsapp_instance_id: active.row.id,
        content: texto,
        direction: 'outbound',
        message_type: 'template',
        status: 'sent',
        evolution_message_id: providerMessageId ?? null,
        is_from_bot: false,
      } as any);
    } catch {
      // A mensagem já foi enviada pela Meta; falha só ao registrar localmente.
      toast.warning('Template enviado, mas não foi possível registrar na conversa.');
    }
  };

  const resetTextareaHeight = () => {
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  /**
   * Mantém o cursor no campo de mensagem depois do envio, para o usuário emendar
   * a próxima mensagem sem pegar o mouse.
   *
   * Pelo Enter o campo nunca perde o foco (durante o envio ele fica `readOnly`,
   * não `disabled`) e este método não faz nada. Pelo botão Enviar o foco está no
   * botão — que ainda some da tela quando o texto é limpo — então aqui devolvemos
   * o foco ao campo. No celular não devolvemos: abriria o teclado sem pedido.
   */
  const refocusComposer = () => {
    const el = textareaRef.current;
    if (!el) return;
    if (document.activeElement === el) return;
    if (isCoarsePointer()) return;
    el.focus();
  };

  const autoGrow = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, MAX_TEXTAREA_HEIGHT)}px`;
  };

  // Indicador de digitação (best-effort, throttled a 3s)
  const handleTypingChange = (val: string) => {
    // Typing "/" into an empty composer opens the quick replies popover.
    if (shouldOpenQuickReplies(val, message)) {
      setQuickRepliesOpen(true);
      return;
    }
    setMessage(val);
    requestAnimationFrame(autoGrow);
    if (!active || !contact?.phone || isInstagram) return;
    const now = Date.now();
    if (now - lastTypingSentRef.current > 3000) {
      lastTypingSentRef.current = now;
      active.adapter.setTyping(contact.phone, true).catch(() => {});
    }
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      active.adapter.setTyping(contact?.phone || '', false).catch(() => {});
    }, 3000);
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    handleSendMessage();
  };

  // `content` já chega com as variáveis trocadas (a troca acontece no popover,
  // que é quem tem o contato). Preenche o campo e devolve o foco — nunca envia.
  const handleQuickReplySelect = (content: string) => {
    setMessage((prev) => (prev ? `${prev} ${content}` : content));
    requestAnimationFrame(() => {
      autoGrow();
      textareaRef.current?.focus();
    });
  };

  const handleSaveAsQuickReply = (content: string) => {
    setQuickReplyDraft(content);
    setSaveQuickReplyOpen(true);
  };

  // O emoji entra onde está o cursor do campo (o <textarea> guarda a seleção
  // mesmo sem foco, enquanto o clique está no seletor). O cursor volta para
  // logo depois dele (ver pendingCaretRef) e o seletor continua aberto.
  const handleEmojiSelect = (emoji: string) => {
    const el = textareaRef.current;
    const { text, caret } = insertAtSelection(message, emoji, el?.selectionStart, el?.selectionEnd);
    pendingCaretRef.current = caret;
    setMessage(text);
    requestAnimationFrame(autoGrow);
  };

  const toggleEmojiPicker = () => {
    if (showEmojiPicker) {
      setShowEmojiPicker(false);
      refocusComposer();
    } else {
      setShowEmojiPicker(true);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    let file = e.target.files?.[0];
    // Libera o campo: escolher o mesmo arquivo de novo precisa disparar outra vez.
    e.target.value = '';
    if (!file) return;
    if (ehArquivoDeAudio(file)) {
      // Só MP3, M4A, AAC e OGG; o tipo é corrigido para o padrão (o navegador
      // informa coisas como audio/x-m4a, que o bucket recusa).
      const audio = validarAudioAnexado(file);
      if (!audio.ok) {
        toast.error(audio.motivo);
        return;
      }
      file = audio.file;
    }
    // Número Evolution/WAHA: documento acima de 30 MB nem fica anexado.
    const grande = motivoDocumentoGrande(active?.row.provider, file);
    if (grande) {
      toast.error(grande);
      return;
    }
    setPendingFile(file);
    if (file.type.startsWith('image/')) {
      setPendingFilePreview(URL.createObjectURL(file));
    } else {
      setPendingFilePreview(null);
    }
  };

  const handleAttachClick = () => fileInputRef.current?.click();

  const hasText = message.trim().length > 0;
  // Instagram: sem áudio — o botão Enviar fica sempre no lugar.
  const showAudioButton = !isInstagram && !hasText && !pendingFile;
  // Por que o microfone está travado: avisa ANTES de a pessoa gravar.
  const audioBlockedReason = motivoAudioBloqueado({
    temInstancia: !!active,
    nomeInstancia: active?.row.name,
    conectada: !!active?.adapter.isReadyToSend(),
    foraDaJanela24h: outsideMetaWindow,
    temTelefone: !!phoneOf(contact),
  });
  // Por que esta conversa não envia texto agora (o mesmo que o campo barra). É
  // o que trava o "Reenviar" da bolha que falhou.
  const bloqueioDoEnvio: string | null = isInstagram
    ? igBlockedReason
    : !active
      ? 'Esta conversa não tem um número de WhatsApp para responder. Peça ao Gestor da Loja para conectar um em Números de WhatsApp.'
      : !active.adapter.isReadyToSend()
        ? active.adapter.notReadyReason ?? `O número "${active.row.name}" está desconectado. Peça ao Gestor da Loja para reconectar.`
        : !phoneOf(contact)
          ? SEM_ENDERECO
          : outsideMetaWindow
            ? TEXTO_FORA_DA_JANELA
            : null;
  const pendingIsAudio = !!pendingFile && detectMediaTypeFromMime(pendingFile.type) === 'audio';
  const seenLabel = lastSeenLabel((contact as any)?.last_interaction_at);

  if (conversationLoading || messagesLoading) {
    return (
      <div className="flex flex-col h-full bg-card">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div className="flex items-center gap-3">
            <Skeleton className="w-10 h-10 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-3 w-16" />
            </div>
          </div>
          <Skeleton className="w-8 h-8" />
        </div>
        <div className="flex-1 p-4 space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className={`flex ${i % 2 === 0 ? 'justify-start' : 'justify-end'}`}>
              <Skeleton className="h-12 w-48" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full">
      {/* Chat column */}
      <div className="flex flex-col flex-1 min-w-0 bg-card">
        {/* Header */}
        <div
          className={cn(
            'flex items-center justify-between gap-2 border-b border-border flex-shrink-0',
            celular ? 'px-1.5 pb-1 pt-[max(0.25rem,env(safe-area-inset-top))]' : 'px-3 py-2 sm:p-4',
          )}
        >
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            {onBack && (
              <Button variant="ghost" size="icon" className="h-9 w-9 -ml-1 flex-shrink-0" onClick={onBack} aria-label="Voltar">
                <ArrowLeft className="w-5 h-5" />
              </Button>
            )}
            {/* No celular, tocar no nome abre os detalhes do contato. */}
            <div
              className={cn('flex min-w-0 items-center gap-2 sm:gap-3', celular && 'cursor-pointer')}
              {...(celular
                ? {
                    role: 'button',
                    tabIndex: 0,
                    'aria-label': `Detalhes de ${headerName}`,
                    onClick: () => onPanelOpenChange?.(!panelOpen),
                    onKeyDown: (e: React.KeyboardEvent) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onPanelOpenChange?.(!panelOpen);
                      }
                    },
                  }
                : {})}
            >
            <Avatar className="w-9 h-9 sm:w-10 sm:h-10 flex-shrink-0">
              {(contact as any)?.avatar_url && <AvatarImage src={(contact as any).avatar_url} alt={headerName} />}
              <AvatarFallback>
                {isInstagram
                  ? initialsOf(headerName)
                  : (contact?.name && nameInitials(contact.name)) || 'C'}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <h3 className="font-semibold text-foreground truncate">{headerName}</h3>
              {isContactTyping ? (
                <span className="flex items-center gap-1 text-xs text-accent">
                  digitando
                  <span className="flex gap-0.5">
                    <span className="typing-dot w-1 h-1 rounded-full bg-accent" />
                    <span className="typing-dot w-1 h-1 rounded-full bg-accent" />
                    <span className="typing-dot w-1 h-1 rounded-full bg-accent" />
                  </span>
                </span>
              ) : (
                <div className="flex items-center gap-2">
                  {isInstagram ? (
                    igHandleLine && (
                      <span className="text-xs sm:text-sm text-muted-foreground truncate">{igHandleLine}</span>
                    )
                  ) : (
                    <span className="text-xs sm:text-sm text-muted-foreground truncate">
                      {formatPhoneBR(contact?.phone)}
                    </span>
                  )}
                  {/* No celular a linha é só o telefone: os selos quebravam o
                      cabeçalho em quatro linhas. Eles continuam nos detalhes. */}
                  {!celular && (contact as any)?.stage?.name && (
                    <Badge variant="outline" className="text-xs">{(contact as any).stage.name}</Badge>
                  )}
                  {!celular && active && (
                    <Badge variant="secondary" className="text-xs">
                      {active.row.name}
                    </Badge>
                  )}
                  {/* Só existe enquanto há sessão ativa de bot neste contato:
                      sem sessão, nada é montado (nem selo cinza). No celular
                      fica na lista e no menu ⋮ ("Encerrar sessão do bot"). */}
                  {!celular && botSession && <BotSessionBadge botName={botName} size="md" />}
                </div>
              )}
              {!celular && !isContactTyping && seenLabel && (
                <span className="text-[11px] text-muted-foreground">{seenLabel}</span>
              )}
            </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            {/* Responsável pela conversa: assumir / transferir. Some enquanto a
                migração 20260913000001 não roda (a query volta sem a coluna). */}
            <ConversationOwnerControl
              conversationId={conversationId}
              assignedProfileId={(conversation as any)?.assigned_profile_id}
            />

            {!celular && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9"
                    onClick={() => onSearchOpenChange?.(!searchOpen)}
                    aria-label="Buscar na conversa"
                  >
                    <Search className="w-5 h-5" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent className="text-xs">Buscar na conversa (Ctrl+Shift+F)</TooltipContent>
              </Tooltip>
            )}

            {!celular && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9"
                    onClick={() => onPanelOpenChange?.(!panelOpen)}
                    aria-label={panelOpen ? 'Fechar painel do contato' : 'Abrir painel do contato'}
                  >
                    {panelOpen ? <PanelRightClose className="w-5 h-5" /> : <PanelRightOpen className="w-5 h-5" />}
                  </Button>
                </TooltipTrigger>
                <TooltipContent className="text-xs">
                  {panelOpen ? 'Fechar detalhes' : 'Detalhes do contato'}
                </TooltipContent>
              </Tooltip>
            )}

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-9 w-9" aria-label="Mais opções">
                  <MoreVertical className="w-5 h-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {celular && (
                  <>
                    <DropdownMenuItem onClick={() => onPanelOpenChange?.(true)}>
                      <PanelRightOpen className="w-4 h-4 mr-2" />
                      Detalhes do contato
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onSearchOpenChange?.(!searchOpen)}>
                      <Search className="w-4 h-4 mr-2" />
                      Buscar na conversa
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem onClick={handleEditContact}>
                  <Edit className="w-4 h-4 mr-2" />
                  Editar Contato
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleMarkUnread}>
                  <EyeOff className="w-4 h-4 mr-2" />
                  Marcar como não lida
                </DropdownMenuItem>
                {capabilities?.archive && (
                  <DropdownMenuItem onClick={handleArchive}>
                    <Archive className="w-4 h-4 mr-2" />
                    {(conversation as any)?.is_archived ? 'Desarquivar' : 'Arquivar conversa'}
                  </DropdownMenuItem>
                )}
                {active?.adapter.type === 'official' && (
                  <DropdownMenuItem
                    onClick={() => setTemplateDialogOpen(true)}
                    disabled={!contactId}
                  >
                    <MessageCircle className="w-4 h-4 mr-2" />
                    Enviar template
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setIsTagDialogOpen(true)} disabled={!contactId}>
                  <Tag className="w-4 h-4 mr-2" />
                  Etiquetar
                </DropdownMenuItem>
                {/* Desabilitado (não escondido) sem sessão ativa: é o padrão dos
                    itens que dependem do estado da conversa (`disabled={!contactId}`
                    em "Etiquetar"), e quem atende aprende que a ação existe.
                    Esconder é para capacidade que o provider não tem. */}
                <DropdownMenuItem
                  onClick={() => setIsEndSessionOpen(true)}
                  disabled={!contactId || !botSession}
                  className="text-destructive focus:text-destructive"
                >
                  <SquareX className="w-4 h-4 mr-2" />
                  {botSession && botName
                    ? `Encerrar sessão do bot "${botName}"`
                    : 'Encerrar sessão do bot'}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* In-conversation search bar */}
        {searchOpen && (
          <>
            <ChatSearchBar
              term={searchTerm}
              onTermChange={setSearchTerm}
              matchCount={matchIds.length}
              activeIndex={activeMatchIndex}
              onPrev={() => setActiveMatchIndex((i) => (matchIds.length ? (i - 1 + matchIds.length) % matchIds.length : 0))}
              onNext={() => setActiveMatchIndex((i) => (matchIds.length ? (i + 1) % matchIds.length : 0))}
              onClose={() => {
                onSearchOpenChange?.(false);
                setSearchTerm('');
              }}
            />
            {hasMoreServerMatches && (
              <p className="text-[11px] text-muted-foreground bg-muted/40 px-4 py-1 border-b border-border">
                Há mais resultados no histórico ainda não carregado. Role para cima para carregá-los.
              </p>
            )}
          </>
        )}

        {/* Aviso de capacidade do provider */}
        {active && !active.adapter.isReadyToSend() && (
          <Alert variant="destructive" className="rounded-none border-x-0">
            <AlertCircle className="w-4 h-4" />
            <AlertDescription>
              {isInstagram
                ? `A conexão do Instagram "${active.row.name}" não está ativa. Nada é enviado até ela voltar.`
                : active.adapter.notReadyReason ?? `O número "${active.row.name}" está desconectado. Peça ao Gestor da Loja para reconectar.`}
            </AlertDescription>
          </Alert>
        )}
        {active?.adapter.type === 'official' &&
          (active.row.profile_name === 'Test Number' ||
            active.row.phone_number?.startsWith('+1 555-052')) && (
            <Alert className="rounded-none border-x-0 border-warning/30 bg-warning/10 text-warning">
              <AlertCircle className="w-4 h-4" />
              <AlertDescription className="text-xs">
                Este é o <strong>número de teste gratuito</strong> da Meta (+1 555-052-9071). Ele só
                envia para os telefones cadastrados na lista de destinatários do app, no painel da
                Meta. Para atender clientes, conecte um número de verdade da empresa.
              </AlertDescription>
            </Alert>
          )}
        {!capabilities?.fetchHistory && !isInstagram && (
          <p className="text-[11px] text-muted-foreground bg-muted/40 px-4 py-1 border-b border-border">
            Aqui aparecem as mensagens que chegaram ao {nomeDaMarca()} por este número. O histórico antigo do celular não é trazido.
          </p>
        )}

        {/* Messages */}
        <ScrollArea className="flex-1 p-4 chat-bg-pattern">
          <div className="space-y-3">
            {messagesQuery.hasNextPage && (
              <div ref={loadMoreRef} className="text-center text-xs text-muted-foreground py-2">
                {messagesQuery.isFetchingNextPage ? 'Carregando...' : 'Role para cima para mais mensagens'}
              </div>
            )}
            {renderable.length === 0 ? (
              <div className="text-center py-8">
                <p className="text-muted-foreground">Nenhuma mensagem ainda</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Envie a primeira mensagem para iniciar a conversa
                </p>
              </div>
            ) : (
              renderable.map((msg) => (
                <div
                  key={msg.id}
                  ref={(el) => {
                    messageRefs.current[msg.id] = el;
                  }}
                >
                  <MessageBubble
                    message={msg}
                    onReply={isInstagram ? undefined : setReplyTo}
                    // O Instagram não formata: lá os sinais ficam como vieram.
                    formatarTexto={!isInstagram}
                    searchTerm={searchOpen ? searchTerm : undefined}
                    isActiveMatch={activeMatchId === msg.id}
                    onSaveAsQuickReply={handleSaveAsQuickReply}
                    reenvio={reenvioDaMensagem(msg, { bloqueio: bloqueioDoEnvio })}
                    onResend={handleResend}
                    reenviando={reenviandoId === msg.id}
                    // Reação: só WhatsApp e só quando a conversa deixa enviar
                    // (na API Oficial, dentro da janela de 24 horas).
                    onReact={isInstagram || bloqueioDoEnvio ? undefined : handleReact}
                  />
                </div>
              ))
            )}
            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        {/* Pre-send preview / reply banner */}
        {(pendingFile || replyTo) && (
          <div className="border-t border-border bg-muted/40 px-4 py-2 flex items-center gap-3">
            {replyTo && (
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <span className="text-xs text-muted-foreground">Respondendo:</span>
                <span className="text-xs truncate">{citacaoLimpa(replyTo.content) || rotuloDoTipo(replyTo.message_type)}</span>
                <Button variant="ghost" size="sm" aria-label="Cancelar a resposta" onClick={() => setReplyTo(null)}>
                  <X className="w-3 h-3" />
                </Button>
              </div>
            )}
            {pendingFile && (
              <div className="flex items-center gap-2 flex-1 min-w-0">
                {pendingFilePreview ? (
                  <img src={pendingFilePreview} className="w-10 h-10 rounded object-cover" alt="preview" />
                ) : pendingIsAudio ? (
                  <FileAudioIcon className="w-5 h-5" aria-label="Arquivo de áudio" />
                ) : (
                  <FileTextIcon className="w-5 h-5" />
                )}
                <span className="text-xs truncate">{pendingFile.name}</span>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Tirar o arquivo"
                  onClick={() => {
                    if (pendingFilePreview) URL.revokeObjectURL(pendingFilePreview);
                    setPendingFile(null);
                    setPendingFilePreview(null);
                  }}
                >
                  <X className="w-3 h-3" />
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Instagram: por que não dá para responder (sem botão: não há como reabrir) */}
        {igBlockedReason && (
          <Alert
            className="rounded-none border-x-0 border-warning/30 bg-warning/10 text-warning"
            data-testid="instagram-composer-blocked"
          >
            <AlertCircle className="w-4 h-4" />
            <AlertDescription className="text-xs">{igBlockedReason}</AlertDescription>
          </Alert>
        )}

        {/* Agente de IA (recurso em piloto): sugestão, passagem e pausar. */}
        {conversationId && contactId && tenant?.id && !isInstagram && (
          <AgenteIaNaConversa
            key={conversationId}
            conversationId={conversationId}
            tenantId={(conversation as any)?.tenant_id ?? tenant.id}
            instanceId={active?.row.id ?? null}
            semEnvio={bloqueioDoEnvio}
            emEdicao={sugestaoEmEdicao}
            onEnviar={(s) => enviarTexto(s.texto, undefined, s.id)}
            onEditar={(s) => {
              setMessage(s.texto);
              setSugestaoNoCampo({ conversationId, id: s.id });
              requestAnimationFrame(() => {
                autoGrow();
                textareaRef.current?.focus();
              });
            }}
          />
        )}

        {/* Input. No celular, encostado embaixo e acima da faixa do gesto do
            iPhone (safe area), com menos respiro para o campo caber numa linha. */}
        <div
          className={cn(
            'border-t border-border flex-shrink-0',
            celular ? 'px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]' : 'p-4',
          )}
          data-rodape-fixo
        >
          {outsideMetaWindow ? (
            // API Oficial, mais de 24 horas sem mensagem do cliente: a Meta só
            // aceita template. No lugar do campo, a explicação e o botão.
            <div className="flex items-center gap-3" data-testid="fora-da-janela-24h">
              <p className="min-w-0 flex-1 text-xs text-muted-foreground">{TEXTO_FORA_DA_JANELA}</p>
              <Button
                type="button"
                className="flex-shrink-0"
                onClick={() => setTemplateDialogOpen(true)}
                disabled={!contactId || !active?.adapter.isReadyToSend()}
              >
                <MessageCircle className="mr-2 h-4 w-4" />
                Enviar template
              </Button>
            </div>
          ) : (
          <>
          {isInstagram && igBytes > INSTAGRAM_TEXT_WARN_BYTES && (
            <p
              className={igTooLong ? 'mb-2 text-xs text-destructive' : 'mb-2 text-xs text-muted-foreground'}
              data-testid="instagram-byte-counter"
              role={igTooLong ? 'alert' : undefined}
            >
              {igTooLong
                ? INSTAGRAM_COMPOSER_TEXT.tooLong(igBytes)
                : igBytes + ' de ' + INSTAGRAM_TEXT_MAX_BYTES + ' bytes'}
            </p>
          )}
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={handleFileSelect}
            accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.txt"
          />

          {showEmojiPicker && (
            <div className="emoji-picker mb-2">
              <ErrorBoundary
                fallback={
                  <p className="p-3 text-sm text-muted-foreground border border-border rounded-lg">
                    Não foi possível abrir os emojis. Recarregue a página e tente de novo.
                  </p>
                }
              >
                <Suspense
                  fallback={
                    <div className="cf-emoji-picker-loading flex items-center justify-center text-sm text-muted-foreground border border-border rounded-lg">
                      Carregando emojis…
                    </div>
                  }
                >
                  <EmojiPickerPanel onEmojiSelect={handleEmojiSelect} />
                </Suspense>
              </ErrorBoundary>
            </div>
          )}

          {/* The AudioRecorder keeps a stable `key` so its live MediaRecorder survives
              the idle→recording transition (siblings are hidden while recording). */}
          <form onSubmit={handleSend} className={cn('flex items-end', celular ? 'gap-1' : 'gap-2')}>
            {!isRecording && (
              <>
                {!isInstagram && (
                  // O clipe abre o menu: Arquivo (o seletor de sempre) ou
                  // Localização (lote 6f, B5, decisão D4).
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" variant="ghost" size="sm" aria-label="Anexar arquivo ou localização">
                        <Paperclip className="w-5 h-5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start" side="top">
                      <DropdownMenuItem onSelect={handleAttachClick}>
                        <FileTextIcon className="mr-2 h-4 w-4" aria-hidden="true" />
                        Arquivo
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setLocationOpen(true)} disabled={!contactId}>
                        <MapPin className="mr-2 h-4 w-4" aria-hidden="true" />
                        Localização
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}

                <QuickRepliesPopover
                  open={quickRepliesOpen}
                  onOpenChange={setQuickRepliesOpen}
                  onSelect={handleQuickReplySelect}
                  contact={contact}
                  disabled={isSending}
                />

                {/* No celular o teclado já tem emoji: o botão sairia do lugar do campo. */}
                {!celular && (
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={toggleEmojiPicker}
                        aria-label="Adicionar emoji"
                        aria-expanded={showEmojiPicker}
                        data-emoji-toggle
                      >
                        <Smile className="w-5 h-5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent className="text-xs">Emoji</TooltipContent>
                  </Tooltip>
                )}

                {/* Os sinais de formatação do WhatsApp (*negrito*...). A mensagem
                    sai como foi digitada; quem formata é o WhatsApp do cliente,
                    e a bolha enviada já mostra o resultado. Instagram não formata.
                    O respiro dos lados impede que a área de toque de 44 px do
                    "?" no celular cubra o campo de texto. */}
                {!isInstagram && (
                  <span className="flex shrink-0 self-center px-3 md:px-1" data-dica-formatacao="">
                    <DicaDoCampo
                      rotulo="Formatação do WhatsApp"
                      texto="Para formatar, cole o sinal no texto: *negrito*, _itálico_, ~riscado~ e ```monoespaçado```. A mensagem sai como você digitou e o cliente vê formatada no WhatsApp."
                      ajuda="page:conversations-formatacao"
                    />
                  </span>
                )}

                <Textarea
                  ref={textareaRef}
                  value={message}
                  onChange={(e) => handleTypingChange(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    isInstagram
                      ? INSTAGRAM_COMPOSER_TEXT.placeholder
                      : pendingIsAudio
                        ? 'Áudio vai sem legenda; o texto fica para depois'
                        : pendingFile
                          ? 'Adicionar legenda (opcional)...'
                          : // No celular, com a dica "?" da formatação ao lado, o
                            // texto longo quebrava em duas linhas e saía cortado.
                            celular
                            ? 'Mensagem'
                            : 'Digite sua mensagem...'
                  }
                  rows={1}
                  // min-w-0: sem ele o campo não encolhe e empurra o botão de
                  // enviar para fora da tela no celular. 44 px no celular: alvo de toque (lote 7).
                  className={`min-w-0 flex-1 min-h-[44px] md:min-h-[40px] resize-none py-2 ${isSending ? 'opacity-70' : ''}`}
                  style={{ maxHeight: MAX_TEXTAREA_HEIGHT }}
                  /* `readOnly`, e não `disabled`: elemento desabilitado perde o foco
                     e não o recupera sozinho ao ser reabilitado. Bloqueia a digitação
                     do mesmo jeito, e o envio segue barrado pelo guarda de `isSending`
                     em handleSendMessage. */
                  readOnly={isSending}
                  aria-busy={isSending}
                  /* Instagram travado (janela fechada, sem conexão, conexão vencida):
                     aqui sim disabled — não é um estado passageiro de envio. */
                  disabled={isInstagram && !!igBlockedReason}
                />
              </>
            )}

            {!isRecording && !showAudioButton && (
              <Button
                type="submit"
                size="sm"
                disabled={(!message.trim() && !pendingFile) || isSending || igSendDisabled}
                aria-label="Enviar"
              >
                {isSending ? (
                  <div className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </Button>
            )}

            {(showAudioButton || isRecording) && (
              <AudioRecorder
                key="audio-recorder"
                onSend={handleSendAudio}
                onRecordingChange={setIsRecording}
                disabled={isSending}
                blockedReason={audioBlockedReason}
              />
            )}
          </form>
          </>
          )}
        </div>
      </div>

      {/* Contact info side panel (animated on desktop, Sheet on mobile) */}
      <ContactPanel
        open={panelOpen}
        onOpenChange={(o) => onPanelOpenChange?.(o)}
        conversationId={conversationId}
        contactId={contactId}
        contact={contact}
        isLoading={conversationLoading}
        onOpenConversation={onOpenConversation}
      />

      <Dialog open={isEditModalOpen} onOpenChange={setIsEditModalOpen}>
        <DialogContent className="sm:max-w-[425px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Editar Contato</DialogTitle>
            <DialogDescription>Atualize as informações do contato abaixo.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-1 md:grid-cols-4 items-center gap-2 md:gap-4">
              <Label htmlFor="name" className="md:text-right">Nome</Label>
              <Input id="name" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} className="md:col-span-3" />
            </div>
            {!isInstagram && (
              <div className="grid grid-cols-1 md:grid-cols-4 items-center gap-2 md:gap-4">
                <Label htmlFor="phone" className="md:text-right">Telefone</Label>
                <Input id="phone" value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} className="md:col-span-3" />
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-4 items-center gap-2 md:gap-4">
              <Label htmlFor="lead_source" className="md:text-right">Fonte</Label>
              <Select value={editForm.lead_source_id} onValueChange={(value) => setEditForm({ ...editForm, lead_source_id: value })}>
                <SelectTrigger className="md:col-span-3">
                  <SelectValue placeholder="Selecione uma fonte" />
                </SelectTrigger>
                <SelectContent>
                  {leadSources.map((source: any) => (
                    <SelectItem key={source.id} value={source.id}>{source.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {falhouSemDado(leituraFontes) && (
                <ErroAoCarregar
                  cartao
                  oQue="a lista"
                  titulo="Não foi possível carregar as fontes."
                  tentando={leituraFontes.isFetching}
                  onTentarDeNovo={() => void leituraFontes.refetch()}
                />
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 items-center gap-2 md:gap-4">
              <Label htmlFor="stage" className="md:text-right">Etapa</Label>
              <Select value={editForm.current_stage_id} onValueChange={(value) => setEditForm({ ...editForm, current_stage_id: value })}>
                <SelectTrigger className="md:col-span-3">
                  <SelectValue placeholder="Selecione uma etapa" />
                </SelectTrigger>
                <SelectContent>
                  {funnelStages.map((stage: any) => (
                    <SelectItem key={stage.id} value={stage.id}>{stage.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {falhouSemDado(leituraEtapas) && (
                <ErroAoCarregar
                  cartao
                  oQue="a lista"
                  titulo="Não foi possível carregar as etapas do funil."
                  tentando={leituraEtapas.isFetching}
                  onTentarDeNovo={() => void leituraEtapas.refetch()}
                />
              )}
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsEditModalOpen(false)}>Cancelar</Button>
            <Button type="button" onClick={handleSaveContact} disabled={updateContactMutation.isPending}>
              {updateContactMutation.isPending ? 'Salvando...' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {contactId && (
        <LeadTagsDialog
          open={isTagDialogOpen}
          onOpenChange={setIsTagDialogOpen}
          contactId={contactId}
          currentTagIds={contactTagIds}
        />
      )}

      {contactId && active?.adapter.type === 'official' && (
        <SendTemplateDialog
          open={templateDialogOpen}
          onOpenChange={setTemplateDialogOpen}
          adapter={active.adapter}
          toPhone={phoneOf(contact)}
          onSent={handleTemplateSent}
        />
      )}

      {!isInstagram && (
        <SendLocationDialog
          open={locationOpen}
          onOpenChange={setLocationOpen}
          contactName={headerName}
          onSend={handleSendLocation}
        />
      )}

      <SaveQuickReplyDialog
        open={saveQuickReplyOpen}
        onOpenChange={setSaveQuickReplyOpen}
        initialContent={quickReplyDraft}
      />

      <Dialog open={isEndSessionOpen} onOpenChange={setIsEndSessionOpen}>
        <DialogContent className="sm:max-w-[425px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Encerrar sessão do bot</DialogTitle>
            <DialogDescription>
              {botName
                ? `O chatbot "${botName}" está conduzindo esta conversa. `
                : 'Um chatbot está conduzindo esta conversa. '}
              Encerrar a sessão faz o bot parar de responder este contato. A partir daqui é
              você quem atende. Ele só volta a agir se uma nova mensagem disparar um gatilho.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setIsEndSessionOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleEndChatbotSession}
              disabled={endChatbotSessionMutation.isPending}
            >
              {endChatbotSessionMutation.isPending ? 'Encerrando...' : 'Encerrar sessão'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

/** Small helper so the text-send path reads cleanly. */
/**
 * Mensagem única para "não dá para enviar: o contato não tem endereço neste
 * canal". Desde a fatia 1 do Instagram, `contacts.phone` pode ser nulo.
 */
const SEM_ENDERECO = 'Este contato não tem número de WhatsApp para receber a mensagem.';

function phoneOf(contact: { phone?: string | null } | null | undefined): string {
  return contact?.phone || '';
}
