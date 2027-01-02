import { useCallback, useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { mensagemDaEdgeFunction } from '@/lib/edgeFunctionError';
import { comMarca, useMarca } from '@/lib/marca/atual';
import { instagramAccountHandle } from '@/lib/whatsapp/connectionSections';
import { tipoDeConexao } from '@/lib/whatsapp/tipoDeConexao';
import { temNomeNoServidor } from '@/lib/whatsapp/nomeNoServidor';
import { NomeNoServidor } from './NomeNoServidor';
import { Loader2, AlertTriangle, Trash2, ShieldCheck } from 'lucide-react';

/**
 * Excluir instância.
 *
 * QUEM DECIDE É O BANCO. Ao abrir, o modal chama a RPC
 * `whatsapp_instance_delete_preview` e mostra os números reais do que a
 * instância guarda. Se houver qualquer histórico, a exclusão é RECUSADA — o
 * botão de excluir nem aparece. Só instância vazia oferece o botão, e a
 * exclusão em si passa pela edge function `delete-whatsapp-instance`, que
 * chama a RPC `delete_whatsapp_instance` (uma transação: ou apaga tudo, ou
 * nada) e só depois encerra a sessão no provedor.
 *
 * Não existe mais laço de DELETE no navegador. O antigo apagava mensagens e
 * conversas (que o RLS deixava passar até para atendente), falhava na linha
 * da instância e ainda mostrava "sucesso".
 */

type ProviderType = 'evolution' | 'waha' | 'official' | 'instagram';

interface WhatsAppInstance {
  id: string;
  name: string;
  instance_key: string;
  phone_number?: string;
  profile_name?: string;
  status: 'close' | 'open' | 'connecting' | string;
  provider?: ProviderType | null;
  connection_config?: unknown;
}

/**
 * Textos que mudam quando o que se exclui é uma conta do Instagram — que para
 * quem usa nunca é "instância" nem tem "chave". Os do WhatsApp são os de
 * sempre, palavra por palavra.
 */
export const DELETE_TEXTS = {
  whatsapp: {
    title: 'Excluir número',
    checking: 'Conferindo o que este número guarda…',
    checkFailed: 'Não deu para conferir o número',
    refusedTitle: 'Exclusão recusada: este número guarda histórico',
    refusedBody:
      'Excluir apagaria tudo o que está abaixo, sem volta. Por isso o ConvoFlow não exclui número com histórico, e não há como forçar.',
    refusedOther: 'Você não pode excluir este número. Peça ao Gestor da Loja.',
    emptyTitle: 'Este número está vazio',
    webhookLine: 'Os registros de entrega de mensagens deste número são apagados junto.',
    confirm: 'Excluir número',
    fallbackError: 'Não foi possível excluir o número. Tente de novo em instantes.',
    doneTitle: 'Número excluído',
    doneBody: 'Nenhum histórico foi apagado: o número estava vazio.',
  },
  instagram: {
    title: 'Excluir conta do Instagram',
    checking: 'Conferindo o que esta conta guarda…',
    checkFailed: 'Não deu para conferir a conta',
    refusedTitle: 'Exclusão recusada: esta conta guarda histórico',
    refusedBody:
      'Excluir apagaria tudo o que está abaixo, sem volta. Por isso o ConvoFlow não exclui conta do Instagram com histórico, e não há como forçar.',
    refusedOther: 'Você não pode excluir esta conta.',
    emptyTitle: 'Esta conta está vazia',
    webhookLine: 'Os registros de webhook e os alertas de validade desta conta são apagados junto.',
    confirm: 'Excluir conta',
    fallbackError: 'Não foi possível excluir a conta.',
    doneTitle: 'Conta do Instagram excluída',
    doneBody: 'Nenhum histórico foi apagado: a conta estava vazia.',
  },
} as const;

export interface DeleteInstanceCounts {
  conversations: number;
  messages: number;
  contacts: number;
  chatbots: number;
  chatbot_sessions: number;
  campaigns: number;
  followups: number;
  followup_enrollments: number;
  followup_sequences: number;
}

export type DeletePreviewReason = 'empty' | 'has_history' | 'forbidden' | 'not_found' | 'unauthenticated';

export interface DeletePreview {
  ok: boolean;
  reason: DeletePreviewReason;
  message?: string;
  counts?: DeleteInstanceCounts;
  total?: number;
  access?: 'superadmin' | 'own_tenant' | 'gerente_child_store';
}

interface DeleteInstanceModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  instance: WhatsAppInstance;
  onSuccess: () => void;
}

type PreviewState =
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'loaded'; preview: DeletePreview };

/** Linhas da tabela de contagem, na ordem em que aparecem. */
export const COUNT_ROWS: Array<{ key: keyof DeleteInstanceCounts | 'followups_all'; label: string }> = [
  { key: 'conversations', label: 'Conversas' },
  { key: 'messages', label: 'Mensagens' },
  { key: 'contacts', label: 'Contatos' },
  { key: 'chatbots', label: 'Chatbots' },
  { key: 'chatbot_sessions', label: 'Sessões de chatbot' },
  { key: 'campaigns', label: 'Campanhas' },
  { key: 'followups_all', label: 'Follow ups' },
];

export function countFor(counts: DeleteInstanceCounts, key: (typeof COUNT_ROWS)[number]['key']): number {
  if (key === 'followups_all') {
    return (counts.followups ?? 0) + (counts.followup_enrollments ?? 0) + (counts.followup_sequences ?? 0);
  }
  return counts[key] ?? 0;
}

const fmt = (n: number) => n.toLocaleString('pt-BR');

/** O que acontece no provedor — por provedor, sem mentir para a Meta. */
export function providerEffectLines(provider: ProviderType | null | undefined): string[] {
  const p = provider || 'evolution';
  if (p === 'instagram') {
    // A edge function não chama o Instagram (planProviderCleanup: nada a
    // encerrar lá). A RPC apaga a linha, o acesso no cofre (instance_secrets
    // → vault.secrets) e, em cascata, webhook_logs e os alertas de validade.
    return [
      comMarca('No Instagram, nada muda: a conta continua sua, e o ConvoFlow não chama o Instagram para excluir.'),
      'O que é apagado é o vínculo aqui: a conta conectada e o acesso guardado no cofre.',
      comMarca('Mensagens novas no direct desta conta deixam de entrar no ConvoFlow.'),
    ];
  }
  if (p === 'official') {
    return [
      comMarca('Na Meta, nada muda: o número continua registrado lá e o app do [[ConvoFlow]] continua inscrito na sua conta do WhatsApp Business.'),
      'O que é apagado é o vínculo aqui: o número e a chave de acesso guardada no cofre.',
    ];
  }
  if (p === 'waha') {
    return [
      'A sessão é apagada no seu servidor WAHA, com o endereço e a chave deste número. O servidor continua seu.',
      comMarca('O número é apagado do ConvoFlow.'),
    ];
  }
  return [
    comMarca('A sessão é encerrada e o número é apagado do servidor de WhatsApp do ConvoFlow (Evolution).'),
    comMarca('O número é apagado do ConvoFlow.'),
  ];
}

export const DeleteInstanceModal = ({ open, onOpenChange, instance, onSuccess }: DeleteInstanceModalProps) => {
  const [preview, setPreview] = useState<PreviewState>({ kind: 'loading' });
  const [deleting, setDeleting] = useState(false);
  const { toast } = useToast();
  const { suporte, nome } = useMarca();
  const emailSuporte = suporte.email;
  const isInstagram = instance.provider === 'instagram';
  const texts = DELETE_TEXTS[isInstagram ? 'instagram' : 'whatsapp'];

  const loadPreview = useCallback(async () => {
    setPreview({ kind: 'loading' });
    try {
      // types.ts ainda não conhece a RPC (mesmo cast de loja_message_counts).
      const { data, error } = await (supabase as any).rpc('whatsapp_instance_delete_preview', {
        p_instance_id: instance.id,
      });
      if (error) throw new Error(error.message);
      if (!data || typeof data !== 'object' || typeof data.ok !== 'boolean') {
        throw new Error('Não deu para conferir o número. Tente de novo em instantes.');
      }
      setPreview({ kind: 'loaded', preview: data as DeletePreview });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Não foi possível conferir o número.';
      logger.error('Falha no preview de exclusão de instância', { instanceId: instance.id, error: message });
      setPreview({ kind: 'error', message });
    }
  }, [instance.id]);

  useEffect(() => {
    if (open) void loadPreview();
  }, [open, loadPreview]);

  const handleDelete = async () => {
    if (preview.kind !== 'loaded' || !preview.preview.ok) return;
    setDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke('delete-whatsapp-instance', {
        body: { instance_id: instance.id },
      });
      if (error) {
        throw new Error(await mensagemDaEdgeFunction(error, texts.fallbackError));
      }
      if (!data || data.ok !== true) {
        // Recusa que o preview não viu (ex.: mensagem chegou no meio). Nada foi
        // apagado; recarregar o preview mostra o motivo com os números.
        const message = data?.error || 'Exclusão recusada. Nada foi apagado.';
        toast({ title: 'Exclusão recusada', description: message, variant: 'destructive' });
        await loadPreview();
        return;
      }

      if (data.provider_cleanup === 'failed') {
        toast({
          title: comMarca('Número excluído do ConvoFlow'),
          description:
            'Mas o servidor do provedor não confirmou o encerramento da sessão. Nada precisa ser refeito aqui; avise quem opera a plataforma.',
          variant: 'destructive',
        });
      } else {
        toast({ title: texts.doneTitle, description: texts.doneBody });
      }
      onSuccess();
      onOpenChange(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : texts.fallbackError;
      logger.error('Erro ao excluir instância', { instanceId: instance.id, error: message });
      toast({ title: 'Não deu certo', description: message, variant: 'destructive' });
    } finally {
      setDeleting(false);
    }
  };

  const loaded = preview.kind === 'loaded' ? preview.preview : null;
  const canDelete = !!loaded && loaded.ok === true;
  const refusedWithHistory = !!loaded && !loaded.ok && loaded.reason === 'has_history';
  const refusedOther = !!loaded && !loaded.ok && loaded.reason !== 'has_history';
  const providerLabel = tipoDeConexao(instance.provider);
  const instagramHandle = isInstagram ? instagramAccountHandle(instance) : null;

  const renderCounts = (counts: DeleteInstanceCounts) => (
    <div className="rounded-lg border divide-y text-sm" data-testid="delete-counts">
      {COUNT_ROWS.map((row) => {
        const n = countFor(counts, row.key);
        return (
          <div key={row.key} className="flex items-center justify-between px-3 py-1.5">
            <span className="text-muted-foreground">{row.label}</span>
            <span className={n > 0 ? 'font-semibold text-destructive' : 'font-medium'}>{fmt(n)}</span>
          </div>
        );
      })}
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!deleting) onOpenChange(o); }}>
      <DialogContent className="sm:max-w-[520px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <Trash2 className="h-5 w-5" />
            {texts.title}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="bg-muted p-3 rounded-lg text-sm space-y-1">
            <div className="flex justify-between gap-4">
              <span className="font-medium">Nome</span>
              <span className="text-right">{instance.name}</span>
            </div>
            {isInstagram ? (
              <>
                <div className="flex justify-between gap-4">
                  <span className="font-medium">Conta</span>
                  <span>{instagramHandle ?? '@ não informado'}</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span className="font-medium">Canal</span>
                  <span>Instagram</span>
                </div>
              </>
            ) : (
              <>
                {temNomeNoServidor(instance.provider) && (
                  <NomeNoServidor nome={instance.instance_key} provider={instance.provider} variante="janela" className="py-1" />
                )}
                {instance.phone_number && (
                  <div className="flex justify-between gap-4">
                    <span className="font-medium">Número</span>
                    <span>{instance.phone_number}</span>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <span className="font-medium">Tipo de conexão</span>
                  <span>{providerLabel}</span>
                </div>
              </>
            )}
          </div>

          {preview.kind === 'loading' && (
            <div className="space-y-2" data-testid="delete-preview-loading">
              <p className="text-sm text-muted-foreground">{texts.checking}</p>
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          )}

          {preview.kind === 'error' && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>{texts.checkFailed}</AlertTitle>
              <AlertDescription className="space-y-2">
                <p>{preview.message}</p>
                <p>Sem essa conferência, a exclusão não é oferecida.</p>
                <Button type="button" variant="outline" size="sm" onClick={() => void loadPreview()}>
                  Tentar de novo
                </Button>
              </AlertDescription>
            </Alert>
          )}

          {refusedWithHistory && loaded?.counts && (
            <>
              <Alert className="border-destructive/30 bg-destructive/10">
                <AlertTriangle className="h-4 w-4 text-destructive" />
                <AlertTitle className="text-destructive">{texts.refusedTitle}</AlertTitle>
                <AlertDescription className="text-destructive">{comMarca(texts.refusedBody)}</AlertDescription>
              </Alert>
              {renderCounts(loaded.counts)}
              <div className="rounded-lg border bg-muted/40 p-3 text-sm space-y-2">
                <p className="font-medium">O que fazer em vez de excluir</p>
                <ul className="list-disc pl-4 space-y-1 text-muted-foreground">
                  {isInstagram ? (
                    <li>
                      Quer trocar a conta conectada, ou reconectar esta? Isso é <strong>reconectar</strong>, não
                      excluir, e o histórico fica. Feche esta janela e use "Reconectar", no cartão da conta. Se o
                      botão não aparece, ou para trocar por outra conta,{' '}
                      {emailSuporte ? (
                        <>
                          escreva para{' '}
                          <a className="underline" href={`mailto:${emailSuporte}`}>{emailSuporte}</a> antes de mexer.
                        </>
                      ) : (
                        'fale com o suporte antes de mexer.'
                      )}
                    </li>
                  ) : (
                  <li>
                    Quer usar este número de novo, ou trocar a conexão? Isso é <strong>reconectar</strong>, não
                    excluir.{' '}
                    {instance.provider === 'official' ? (
                      <>
                        Feche esta janela, clique em "Conectar número" › "API oficial da Meta" › "Conectar
                        com a Meta" e escolha este mesmo número: o {nome} o reconhece, atualiza a instância
                        no lugar e o histórico fica.{' '}
                        {emailSuporte ? (
                          <>
                            Se a reconexão recusar, escreva para{' '}
                            <a className="underline" href={`mailto:${emailSuporte}`}>{emailSuporte}</a> antes de
                            mexer.
                          </>
                        ) : (
                          'Se a reconexão recusar, fale com o suporte antes de mexer.'
                        )}
                      </>
                    ) : (
                      <>
                        Use "Conectar pelo QR Code", o ícone de QR Code na linha do número.{' '}
                        {emailSuporte ? (
                          <>
                            Se quiser trocar de provedor, escreva para{' '}
                            <a className="underline" href={`mailto:${emailSuporte}`}>{emailSuporte}</a> antes de
                            mexer.
                          </>
                        ) : (
                          'Se quiser trocar de provedor, fale com o suporte antes de mexer.'
                        )}
                      </>
                    )}
                  </li>
                  )}
                  {(!instance.provider || instance.provider === 'evolution') && (
                    <li>Quer só parar de receber por este número? Use "Desconectar" na linha do número; o histórico fica.</li>
                  )}
                </ul>
              </div>
            </>
          )}

          {refusedOther && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Exclusão recusada</AlertTitle>
              <AlertDescription>{loaded?.message || texts.refusedOther}</AlertDescription>
            </Alert>
          )}

          {canDelete && loaded?.counts && (
            <>
              <Alert className="border-success/30 bg-success/10">
                <ShieldCheck className="h-4 w-4 text-success" />
                <AlertTitle className="text-success">{texts.emptyTitle}</AlertTitle>
                <AlertDescription className="text-success">
                  Nenhuma conversa, mensagem, contato, chatbot, campanha ou follow up depende dela. Excluir não
                  apaga histórico nenhum.
                </AlertDescription>
              </Alert>
              {renderCounts(loaded.counts)}
              <div className="space-y-2">
                <h4 className="font-medium text-sm">O que acontece ao excluir</h4>
                <ul className="list-disc pl-4 text-sm text-muted-foreground space-y-1">
                  {providerEffectLines(instance.provider).map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                  <li>{texts.webhookLine}</li>
                  <li>Esta ação não pode ser desfeita.</li>
                </ul>
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={deleting}>
            {canDelete ? 'Cancelar' : 'Fechar'}
          </Button>
          {canDelete && (
            <Button type="button" variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {texts.confirm}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
