import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  AlertCircle,
  Bot,
  BrainCircuit,
  Download,
  ExternalLink,
  FileText,
  MapPin,
  Megaphone,
  Mic,
  Reply,
  SmilePlus,
  Trash2,
  Workflow,
  Zap,
} from 'lucide-react';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { REACOES_RAPIDAS } from '@/lib/conversations/lidaAoAbrir';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { MessageStatusIcon } from './MessageStatusIcon';
import { ehNotaDeVozPelaUrl } from '@/lib/audio/audioFile';
import { classifyMediaUrl, downloadHref } from '@/lib/media/whatsappMedia';
import { resumoDaMensagem, semRotuloDeMidia } from '@/lib/media/legendaDaMidia';
import { motivoDaFalhaDaMensagem, type Reenvio } from '@/lib/conversations/falhaDaMensagem';
import { TextoWhatsApp } from '@/components/shared/TextoWhatsApp';
import { textoSemFormatacao } from '@/lib/whatsapp/formatacao';

/** Click-to-WhatsApp ad referral (Meta `messages[].referral`). All fields optional. */
export type AdReferral = {
  source_url?: string | null;
  source_id?: string | null;
  source_type?: string | null;
  headline?: string | null;
  body?: string | null;
  media_type?: string | null;
  image_url?: string | null;
  video_url?: string | null;
  thumbnail_url?: string | null;
  ctwa_clid?: string | null;
};

export type RenderableMessage = {
  id: string;
  content: string | null;
  created_at: string;
  direction: 'inbound' | 'outbound';
  // 'deleted' é gravado pelos webhooks quando o cliente apaga a mensagem
  // (evolution-webhook: processMessageDelete), junto com content='[Mensagem apagada]'.
  status: 'sent' | 'delivered' | 'read' | 'failed' | 'pending' | 'deleted';
  message_type: string; // 'text' | 'image' | 'audio' | 'video' | 'document' | 'sticker' | 'location' | 'reaction' | 'contact' | 'deleted' | ...
  /**
   * Endereço PRONTO para o src/href: o link temporário do arquivo (o ChatWindow
   * já trocou o valor gravado por ele; ver useMediaLinks) ou um link de fora.
   */
  media_url?: string | null;
  /** 'loading' enquanto o link não chegou; 'unavailable' quando não veio. */
  media_state?: 'ready' | 'loading' | 'unavailable';
  // Optional metadata fields some webhooks store inside content as JSON.
  metadata?: Record<string, unknown> | null;
  quoted?: {
    id: string;
    content?: string | null;
    sender?: string | null;
  } | null;
  /** Identifies the send origin: 'campaign', 'chatbot', or null for manual. */
  source?: string | null;
  /** Escrita pelo Agente de IA e enviada por quem atende (modo sugestão). */
  sugestao_ia?: boolean;
  /** When source === 'campaign', this links to mass_message_campaigns.id. */
  campaign_id?: string | null;
  /** Resolved campaign name — optionally injected by the parent. */
  campaign_name?: string | null;
  is_from_bot?: boolean | null;
  /** CTWA ad referral on the first inbound message from a Click-to-WhatsApp ad. */
  ad_referral?: AdReferral | null;
  /**
   * Id da mensagem NO WHATSAPP (`messages.evolution_message_id`: wamid.* na
   * Meta, key.id no Evolution, id serializado no WAHA). É o que vai na citação
   * de uma resposta; o `id` acima é o nosso e o WhatsApp não o conhece.
   */
  provider_message_id?: string | null;
  /** Por que não saiu (messages.error_code / error_message), quando falhou. */
  error_code?: string | null;
  error_message?: string | null;
};

/** Characters after which a text message gets a "Ver mais"/"Ver menos" toggle. */
const LONG_MESSAGE_THRESHOLD = 500;

function tryParseMetadata(message: RenderableMessage): Record<string, any> {
  if (message.metadata) return message.metadata as Record<string, any>;
  if (typeof message.content === 'string' && message.content.startsWith('{')) {
    try {
      return JSON.parse(message.content);
    } catch {
      return {};
    }
  }
  return {};
}

/** Legenda de mídia: o WhatsApp formata a legenda como formata o texto. */
function Legenda({ texto, formatar, className = '' }: { texto: string; formatar: boolean; className?: string }) {
  return (
    <p className={`text-sm whitespace-pre-wrap break-words ${className}`}>
      <TextoWhatsApp texto={texto} formatar={formatar} />
    </p>
  );
}

function MediaImage({ url, caption, onOpen, formatar }: { url: string; caption?: string | null; onOpen: () => void; formatar: boolean }) {
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={onOpen}
        className="block max-w-[280px] rounded-lg overflow-hidden border border-border/40"
      >
        <img src={url} alt={caption ?? 'Imagem enviada'} className="max-h-[260px] w-auto object-cover" loading="lazy" />
      </button>
      {caption && <Legenda texto={caption} formatar={formatar} />}
    </div>
  );
}

function MediaVideo({ url, caption, formatar }: { url: string; caption?: string | null; formatar: boolean }) {
  return (
    <div className="space-y-2">
      <video controls className="max-w-[280px] rounded-lg overflow-hidden border border-border/40" preload="metadata">
        <source src={url} />
        Seu navegador não suporta vídeo.
      </video>
      {caption && <Legenda texto={caption} formatar={formatar} />}
    </div>
  );
}

function MediaAudio({ url, isPtt }: { url: string; isPtt: boolean }) {
  return (
    <div className="flex items-center gap-2 min-w-[200px]">
      {isPtt && <Mic className="w-4 h-4 opacity-70" aria-label="Mensagem de voz" />}
      <audio controls preload="metadata" src={url} className="w-full max-w-[260px]">
        Seu navegador não suporta áudio.
      </audio>
    </div>
  );
}

function MediaDocument({ url, fileName, caption, formatar }: { url: string; fileName?: string | null; caption?: string | null; formatar: boolean }) {
  return (
    <div className="space-y-2">
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center gap-2 px-3 py-2 rounded-md border border-border/40 bg-background/40 hover:bg-background/70"
      >
        <FileText className="w-5 h-5" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium truncate">{fileName || 'Documento'}</p>
          <p className="text-xs opacity-70">Toque para abrir / baixar</p>
        </div>
        <Download className="w-4 h-4 opacity-70" />
      </a>
      {caption && <Legenda texto={caption} formatar={formatar} />}
    </div>
  );
}

function MediaLocation({ latitude, longitude, name, address }: {
  latitude: number;
  longitude: number;
  name?: string;
  address?: string;
}) {
  const href = `https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-2 px-3 py-2 rounded-md border border-border/40 bg-background/40 hover:bg-background/70"
    >
      <MapPin className="w-5 h-5 text-accent" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{name || 'Localização compartilhada'}</p>
        <p className="text-xs opacity-70 truncate">{address || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`}</p>
      </div>
      <ExternalLink className="w-4 h-4 opacity-70" />
    </a>
  );
}

function MediaContact({ name, phone }: { name?: string; phone?: string }) {
  return (
    <div className="px-3 py-2 rounded-md border border-border/40 bg-background/40 min-w-[180px]">
      <p className="text-sm font-medium">{name || 'Contato'}</p>
      {phone && <p className="text-xs opacity-70">{phone}</p>}
    </div>
  );
}

function MediaSticker({ url }: { url: string }) {
  return <img src={url} alt="Figurinha" className="w-32 h-32 object-contain" />;
}

/** Arquivo do chat cujo link ainda não chegou, ou não veio. */
function MediaPendente({ type, state }: { type: string; state: 'loading' | 'unavailable' }) {
  const rotulo = pickMessagePreview({ message_type: type } as RenderableMessage);
  return (
    <p className="text-sm italic opacity-70" role="status">
      {state === 'loading' ? `${rotulo} · carregando…` : `${rotulo} · não foi possível abrir o arquivo agora.`}
    </p>
  );
}

const TIPOS_DE_ARQUIVO = new Set(['image', 'video', 'audio', 'document', 'sticker']);

function ReactionPlaceholder({ emoji, nossa }: { emoji?: string; nossa?: boolean }) {
  return (
    <p className="text-sm italic opacity-80">
      {nossa ? 'Você reagiu com' : 'Reagiu com'} {emoji || '👍'}
    </p>
  );
}

/** O botão de reagir da bolha e a fileira de emojis do WhatsApp. */
function BotaoDeReagir({ onEscolher }: { onEscolher: (emoji: string) => void }) {
  const [aberto, setAberto] = useState(false);
  return (
    <Popover open={aberto} onOpenChange={setAberto}>
      <Tooltip>
        <TooltipTrigger asChild>
          <PopoverTrigger asChild>
            <button
              type="button"
              data-alvo-expandido=""
              className="md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity rounded-sm p-0.5 hover:bg-background/30"
              aria-label="Reagir a esta mensagem"
            >
              <SmilePlus className="w-3.5 h-3.5" />
            </button>
          </PopoverTrigger>
        </TooltipTrigger>
        <TooltipContent side="top" className="text-xs">
          Reagir a esta mensagem
        </TooltipContent>
      </Tooltip>
      <PopoverContent side="top" className="w-auto p-1" aria-label="Escolha a reação">
        <div className="flex gap-0.5">
          {REACOES_RAPIDAS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className="rounded-md px-2 py-1 text-lg leading-none hover:bg-muted focus-visible:bg-muted"
              aria-label={`Reagir com ${emoji}`}
              onClick={() => {
                setAberto(false);
                onEscolher(emoji);
              }}
            >
              {emoji}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function DeletedPlaceholder() {
  return (
    <p className="text-sm italic opacity-60 flex items-center gap-2">
      <Trash2 className="w-3 h-3" />
      Esta mensagem foi apagada.
    </p>
  );
}

/**
 * Card de origem de anúncio (Click-to-WhatsApp). Aparece na primeira mensagem do
 * lead que chegou clicando num anúncio do Face/Insta — mostra ao operador de qual
 * anúncio/produto ele veio (headline, miniatura e link), já que o "link" bruto do
 * referral costuma ser uma URL de tracking difícil de acessar.
 */
function AdReferralCard({ referral }: { referral: AdReferral }) {
  const thumb = referral.image_url || referral.thumbnail_url || null;
  const url = referral.source_url || null;
  const hasBody = Boolean(referral.headline || referral.body);

  return (
    <div className="mb-2 rounded-md border border-accent/30 bg-accent/10 p-2">
      <div className="flex items-center gap-1.5 text-[10px] font-medium text-accent mb-1.5">
        <Megaphone className="w-3 h-3" />
        Veio de um anúncio
      </div>
      <div className="flex gap-2">
        {thumb && (
          <img
            src={thumb}
            alt="Anúncio"
            loading="lazy"
            className="w-12 h-12 rounded object-cover border border-border/40 flex-shrink-0"
          />
        )}
        <div className="min-w-0 flex-1">
          {referral.headline && (
            <p className="text-xs font-medium truncate">{referral.headline}</p>
          )}
          {referral.body && (
            <p className="text-[11px] opacity-70 line-clamp-2">{referral.body}</p>
          )}
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 mt-0.5 text-[11px] font-medium text-accent hover:underline break-all"
            >
              <ExternalLink className="w-3 h-3 flex-shrink-0" />
              Ver anúncio
            </a>
          )}
          {!hasBody && !url && (
            <p className="text-[11px] opacity-70">Anúncio sem detalhes disponíveis.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function OriginBadge({ message }: { message: RenderableMessage }) {
  if (message.direction !== 'outbound') return null;

  const source = message.source;

  if (source === 'campaign') {
    const label = message.campaign_name ? `Campanha: ${message.campaign_name}` : 'Campanha';
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded-sm font-medium bg-accent/15 text-accent">
        <Megaphone className="w-3 h-3" />
        {label}
      </span>
    );
  }

  // Agente de IA: respondeu sozinho, ou escreveu e uma pessoa enviou.
  if (source === 'agente_ia' || message.sugestao_ia) {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded-sm font-medium bg-primary/20 text-primary-foreground">
        <BrainCircuit className="w-3 h-3" />
        {message.sugestao_ia ? 'Sugestão do Agente de IA' : 'Agente de IA'}
      </span>
    );
  }

  // Automação vem antes do chatbot: a mensagem dela também grava is_from_bot.
  if (source === 'automation') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded-sm font-medium bg-accent/15 text-accent">
        <Workflow className="w-3 h-3" />
        Automação
      </span>
    );
  }

  if (source === 'chatbot' || message.is_from_bot) {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded-sm font-medium bg-primary/20 text-primary-foreground">
        <Bot className="w-3 h-3" />
        Chatbot
      </span>
    );
  }

  // Template aprovado enviado da conversa: o texto é o que o cliente leu.
  if ((message.message_type || '').toLowerCase() === 'template') {
    return (
      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] rounded-sm font-medium bg-muted text-foreground">
        <FileText className="w-3 h-3" />
        Template
      </span>
    );
  }

  return null;
}

interface MessageBubbleProps {
  message: RenderableMessage;
  /**
   * Quando definido, mostra o conteúdo da mensagem citada acima da bolha.
   */
  showQuoted?: boolean;
  onReply?: (message: RenderableMessage) => void;
  /** Termo de busca em destaque (in-conversation search). */
  searchTerm?: string;
  /** True quando esta bolha é o resultado de busca ativo. */
  isActiveMatch?: boolean;
  /**
   * Salvar o texto desta mensagem como resposta rápida. Quando ausente, o botão
   * não aparece — a bolha continua servindo para qualquer tela que só exiba
   * histórico.
   */
  onSaveAsQuickReply?: (content: string) => void;
  /**
   * Mensagem nossa que falhou: se dá para reenviar (ver falhaDaMensagem.ts).
   * Sem isto a bolha mostra só o motivo, sem botão.
   */
  reenvio?: Reenvio | null;
  onResend?: (message: RenderableMessage) => void;
  /** O reenvio desta mensagem está em andamento. */
  reenviando?: boolean;
  /**
   * Reagir com um emoji (lote 6d, decisão D4). Sem isto, ou sem o id da
   * mensagem no WhatsApp, o botão de reagir não aparece.
   */
  onReact?: (message: RenderableMessage, emoji: string) => void;
  /**
   * Mostrar a formatação do WhatsApp (*negrito*, _itálico_...). Padrão: sim.
   * O Instagram não formata: lá os sinais aparecem como o cliente escreveu.
   */
  formatarTexto?: boolean;
}

/** Tipos cujo corpo NÃO é texto reaproveitável como resposta rápida. */
const NAO_SALVAVEIS = new Set([
  'image',
  'video',
  'audio',
  'document',
  'sticker',
  'location',
  'contact',
  'reaction',
  'deleted',
]);

export function MessageBubble({
  message,
  showQuoted = true,
  onReply,
  searchTerm,
  isActiveMatch,
  onSaveAsQuickReply,
  reenvio,
  onResend,
  reenviando = false,
  onReact,
  formatarTexto = true,
}: MessageBubbleProps) {
  const isOutbound = message.direction === 'outbound';
  const meta = useMemo(() => tryParseMetadata(message), [message]);
  const [imageOpen, setImageOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const type = (message.message_type || 'text').toLowerCase();
  // Arquivo nosso só abre pelo link temporário que já vem em media_url. O
  // media_url de dentro do conteúdo (JSON de webhook antigo) só vale se for de fora.
  const metaUrl = classifyMediaUrl(typeof meta.media_url === 'string' ? meta.media_url : null);
  const url = message.media_url ?? (metaUrl.kind === 'external' ? metaUrl.url : undefined);
  const midiaPendente =
    !url && TIPOS_DE_ARQUIVO.has(type) && (message.media_state === 'loading' || message.media_state === 'unavailable')
      ? message.media_state
      : null;
  // Com a mídia na tela, o rótulo do webhook ("[Imagem]", "[Áudio]"...) sai:
  // fica só a legenda que o cliente escreveu (ver legendaDaMidia.ts). Sem a
  // mídia, a bolha cai no texto abaixo e o rótulo continua aparecendo.
  const textoDaMidia = semRotuloDeMidia(
    (typeof meta.caption === 'string' ? meta.caption : undefined) ?? message.content ?? undefined,
  );
  const fileNameDoMeta = (typeof meta.file_name === 'string' ? meta.file_name : undefined) ?? (typeof meta.fileName === 'string' ? meta.fileName : undefined);
  // Documento: o que vem depois de "[Documento]" é o nome do arquivo (Meta e
  // Evolution gravam assim), não legenda. Vai no cartão, uma vez só.
  const fileName = fileNameDoMeta ?? (type === 'document' && textoDaMidia ? textoDaMidia : undefined);
  const caption: string | null = type === 'document' && !fileNameDoMeta ? null : textoDaMidia || null;

  // Só mensagem NOSSA e só texto: guardar a fala do cliente como "resposta
  // rápida" não faz sentido, e o corpo de uma mídia é legenda, não trecho.
  const podeSalvarComoResposta =
    Boolean(onSaveAsQuickReply) &&
    isOutbound &&
    !NAO_SALVAVEIS.has(type) &&
    meta.deleted !== true &&
    Boolean(message.content?.trim());

  const renderBody = () => {
    if (type === 'deleted' || meta.deleted === true) return <DeletedPlaceholder />;
    if (type === 'reaction') {
      return (
        <ReactionPlaceholder
          emoji={typeof meta.emoji === 'string' ? meta.emoji : message.content ?? undefined}
          nossa={isOutbound}
        />
      );
    }
    if (midiaPendente) return <MediaPendente type={type} state={midiaPendente} />;

    if (type === 'image' && url) {
      return <MediaImage url={url} caption={caption ?? null} onOpen={() => setImageOpen(true)} formatar={formatarTexto} />;
    }
    if (type === 'video' && url) {
      return <MediaVideo url={url} caption={caption ?? null} formatar={formatarTexto} />;
    }
    if (type === 'audio' && url) {
      // OGG = mensagem de voz, enviada ou recebida (ver ehNotaDeVozPelaUrl).
      const isPtt = Boolean(meta.ptt) || Boolean(meta.is_ptt) || ehNotaDeVozPelaUrl(url);
      return <MediaAudio url={url} isPtt={isPtt} />;
    }
    if (type === 'document' && url) {
      return <MediaDocument url={url} fileName={fileName} caption={caption ?? null} formatar={formatarTexto} />;
    }
    if (type === 'sticker' && url) {
      return <MediaSticker url={url} />;
    }
    if (type === 'location') {
      const lat = Number(meta.latitude);
      const lng = Number(meta.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        return (
          <MediaLocation
            latitude={lat}
            longitude={lng}
            name={typeof meta.name === 'string' ? meta.name : undefined}
            address={typeof meta.address === 'string' ? meta.address : undefined}
          />
        );
      }
    }
    if (type === 'contact') {
      return (
        <MediaContact
          name={typeof meta.name === 'string' ? meta.name : undefined}
          phone={typeof meta.phone === 'string' ? meta.phone : undefined}
        />
      );
    }

    // Default: text — with optional "Ver mais" toggle for long messages.
    const text = message.content || '';
    const isLong = text.length > LONG_MESSAGE_THRESHOLD;
    return (
      <div>
        <p className={`text-sm whitespace-pre-wrap break-words ${isLong && !expanded ? 'line-clamp-[12]' : ''}`}>
          <TextoWhatsApp texto={text} termo={searchTerm} formatar={formatarTexto} />
        </p>
        {isLong && (
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="mt-1 text-xs font-medium text-accent hover:underline"
          >
            {expanded ? 'Ver menos' : 'Ver mais'}
          </button>
        )}
      </div>
    );
  };

  // Achado 37: o motivo fica embaixo da bolha, em português, e não só no aviso
  // que some. Reação que falhou também diz o motivo.
  const falhou = isOutbound && message.status === 'failed';

  // Reagir precisa do id da mensagem no WhatsApp, e não vale para reação,
  // mensagem apagada nem mensagem nossa que não saiu.
  const podeReagir =
    Boolean(onReact) &&
    Boolean(message.provider_message_id) &&
    type !== 'reaction' &&
    type !== 'deleted' &&
    meta.deleted !== true &&
    !(isOutbound && (message.status === 'failed' || message.status === 'pending'));

  return (
    <div className={`flex flex-col ${isOutbound ? 'items-end' : 'items-start'}`}>
      <div
        className={`group max-w-[78%] p-3 transition-shadow ${
          isOutbound
            ? 'superficie-lima rounded-lg rounded-tr-sm'
            : 'bg-muted text-foreground rounded-lg rounded-tl-sm'
        } ${isActiveMatch ? 'ring-2 ring-primary/50' : ''}`}
        onDoubleClick={() => onReply?.(message)}
      >
        {!isOutbound && message.ad_referral && (
          <AdReferralCard referral={message.ad_referral} />
        )}

        {showQuoted && message.quoted && (
          <div className="mb-2 px-2 py-1 border-l-2 border-current/40 bg-background/20 rounded-sm">
            <p className="text-xs opacity-70">{message.quoted.sender || 'Em resposta a'}</p>
            <p className="text-xs opacity-90 line-clamp-2">{citacaoLimpa(message.quoted.content, formatarTexto) || '...'}</p>
          </div>
        )}

        {renderBody()}

        <div className="flex items-center justify-between gap-3 mt-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-muted-foreground">
              {format(new Date(message.created_at), 'dd/MM HH:mm', { locale: ptBR })}
            </span>
            <OriginBadge message={message} />
          </div>
          <span className="flex items-center gap-1">
            {/* Responder citando: antes só existia o duplo clique na bolha, que
                no celular ninguém acha (achado 45). No celular o botão fica
                sempre à vista; no computador aparece ao passar o mouse. */}
            {onReply && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    data-alvo-expandido=""
                    className="md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity rounded-sm p-0.5 hover:bg-background/30"
                    aria-label="Responder esta mensagem"
                    onClick={() => onReply(message)}
                  >
                    <Reply className="w-3.5 h-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-xs">
                  Responder esta mensagem
                </TooltipContent>
              </Tooltip>
            )}
            {podeReagir && <BotaoDeReagir onEscolher={(emoji) => onReact?.(message, emoji)} />}
            {podeSalvarComoResposta && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    // A bolha já tinha a classe `group`; aqui ela finalmente
                    // serve para alguma coisa. `focus-visible` mantém o botão
                    // alcançável por teclado, onde não existe hover.
                    data-alvo-expandido=""
                    className="md:opacity-0 md:group-hover:opacity-100 focus-visible:opacity-100 transition-opacity rounded-sm p-0.5 hover:bg-background/30"
                    aria-label="Salvar como resposta rápida"
                    onClick={() => onSaveAsQuickReply?.(message.content ?? '')}
                  >
                    <Zap className="w-3.5 h-3.5" />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="top" className="text-xs">
                  Salvar como resposta rápida
                </TooltipContent>
              </Tooltip>
            )}
            {isOutbound && <MessageStatusIcon status={message.status} />}
          </span>
        </div>
      </div>

      {falhou && (
        <div className="mt-1 flex max-w-[78%] flex-col items-end gap-1 text-right" data-testid="falha-da-mensagem">
          <p className="flex items-start gap-1 text-xs text-destructive">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" aria-hidden />
            <span>{motivoDaFalhaDaMensagem(message)}</span>
          </p>
          {reenvio?.pode && onResend && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={() => onResend(message)}
              disabled={reenviando}
            >
              {reenviando ? 'Reenviando...' : 'Reenviar'}
            </Button>
          )}
          {reenvio && !reenvio.pode && <p className="text-xs text-muted-foreground">{reenvio.motivo}</p>}
        </div>
      )}

      {type === 'image' && url && (
        <Dialog open={imageOpen} onOpenChange={setImageOpen}>
          <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="sr-only">Imagem ampliada</DialogTitle>
            </DialogHeader>
            <img src={url} alt={caption ?? 'Imagem'} className="w-full h-auto rounded-lg" />
            {caption && <Legenda texto={caption} formatar={formatarTexto} className="mt-2" />}
            <Button asChild variant="outline" size="sm" className="mt-2 w-fit">
              <a href={downloadHref(url)} target="_blank" rel="noopener noreferrer" download>
                <Download className="w-4 h-4 mr-2" /> Baixar
              </a>
            </Button>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

/**
 * A linha que fala de uma mensagem citada: sem o rótulo do webhook e, no
 * WhatsApp, sem os sinais de formatação (a citação é um resumo, como a lista).
 */
export function citacaoLimpa(texto: string | null | undefined, semFormatacao = true): string {
  const resumo = resumoDaMensagem(texto);
  return semFormatacao ? textoSemFormatacao(resumo) : resumo;
}

export function pickMessagePreview(message: RenderableMessage): string {
  const t = (message.message_type || 'text').toLowerCase();
  if (t === 'image') return '📷 Imagem';
  if (t === 'video') return '📹 Vídeo';
  if (t === 'audio') return '🎤 Áudio';
  if (t === 'document') return '📄 Documento';
  if (t === 'sticker') return '🖼️ Figurinha';
  if (t === 'location') return '📍 Localização';
  if (t === 'contact') return '👤 Contato';
  if (t === 'reaction') return '❤️ Reação';
  if (t === 'deleted') return '🚫 Mensagem apagada';
  return message.content || '';
}
