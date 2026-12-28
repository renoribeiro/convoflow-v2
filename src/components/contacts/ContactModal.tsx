
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { falhouSemDado } from '@/lib/query/estadoDaLista';
import { useState, useEffect, useMemo } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ErroDoCampo } from '@/components/ui/erro-do-campo';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { CLASSE_DA_TINTA, estiloDaTinta } from '@/lib/cores/tintaLegivel';
import { AlertCircle, Loader2, X, Plus } from 'lucide-react';
import { useSupabaseQuery } from '@/hooks/useSupabaseQuery';
import { useEnhancedSupabaseMutation } from '@/hooks/enhanced/useEnhancedSupabaseMutation';
import { contactFormSchemaFor, buildContactPayload, type ContactFormValues } from '@/lib/validations/contact';
import { ChannelLogo } from '@/components/conversations/ChannelLogo';
import { DicaDoCampo } from '@/components/shared/DicaDoCampo';
import { CHANNEL_LABEL, asChannel } from '@/lib/conversations/channel';
import { instagramHandle } from '@/lib/instagram/contactProfile';
import { supabase } from '@/integrations/supabase/client';
import { useTenant } from '@/contexts/TenantContext';
import { useQueryClient } from '@tanstack/react-query';
import type { UseQueryResult } from '@tanstack/react-query';
import type { Tables } from '@/integrations/supabase/types';
import { z } from 'zod';
import { logger } from '@/lib/logger';
import { toast } from 'sonner';
import { TAG_PALETTE } from '@/lib/cores/paletaDeEtiquetas';
import { diferencaDeEtiquetas } from '@/lib/etiquetas/diferencaDeEtiquetas';
import { motivoDoErro } from '@/lib/errors/mensagemDoErro';

// As linhas dos selects abaixo, conferidas coluna por coluna com o banco de
// produção. O select é texto livre, então o tipo vem daqui.
type EtapaDaLista = Pick<Tables<'funnel_stages'>, 'id' | 'name' | 'color'>;
type OrigemDaLista = Pick<Tables<'lead_sources'>, 'id' | 'name'>;
type EtiquetaDaLista = Pick<Tables<'tags'>, 'id' | 'name' | 'color'>;
// O contato com a etapa e as etiquetas (contact_tags.tag_id é NOT NULL com FK).
type ContatoDoModal = Tables<'contacts'> & {
  stage: Pick<Tables<'funnel_stages'>, 'id' | 'name' | 'color'> | null;
  contact_tags: { tag_id: string; tags: Pick<Tables<'tags'>, 'id' | 'name' | 'color'> }[];
};

interface ContactModalProps {
  isOpen: boolean;
  onClose: () => void;
  contactId?: string | null;
}

const EMPTY_FORM: ContactFormValues = {
  name: '',
  phone: '',
  email: '',
  current_stage_id: '',
  lead_source_id: '',
  notes: '',
};


export const ContactModal = ({ isOpen, onClose, contactId }: ContactModalProps) => {
  const { tenant } = useTenant();
  const queryClient = useQueryClient();
  const [isSavingTag, setIsSavingTag] = useState(false);
  const [formData, setFormData] = useState<ContactFormValues>(EMPTY_FORM);
  
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [newTagName, setNewTagName] = useState('');
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [isValidating, setIsValidating] = useState(false);

  // Função para validar um campo específico
  const validateField = (fieldName: string, value: any) => {
    try {
      const shape = contactFormSchemaFor(channel).shape as Record<string, z.ZodTypeAny>;
      const fieldSchema = shape[fieldName];
      if (fieldSchema) {
        fieldSchema.parse(value);
        setValidationErrors(prev => {
          const newErrors = { ...prev };
          delete newErrors[fieldName];
          return newErrors;
        });
      }
    } catch (error) {
      if (error instanceof z.ZodError) {
        setValidationErrors(prev => ({
          ...prev,
          [fieldName]: error.errors[0]?.message || 'Campo inválido'
        }));
      }
    }
  };

  // Função para validar todo o formulário
  const validateForm = () => {
    // Preparar dados para validação — fora do try para continuar acessível no catch
    const dataToValidate = { ...formData };

    try {
      setIsValidating(true);
      contactFormSchemaFor(channel).parse(dataToValidate);
      setValidationErrors({});
      return true;
    } catch (error) {
      if (error instanceof z.ZodError) {
        const errors: Record<string, string> = {};
        error.errors.forEach((err) => {
          if (err.path.length > 0 && !errors[err.path[0] as string]) {
            errors[err.path[0] as string] = err.message;
          }
        });
        setValidationErrors(errors);
        
        // Log do erro de validação
        logger.warn('Erro de validação no formulário de contato', {
          errors: errors,
          formData: dataToValidate,
          operation: contactId ? 'update' : 'create'
        });
        
        toast.error('Por favor, corrija os erros no formulário');
      }
      return false;
    } finally {
      setIsValidating(false);
    }
  };

  // Query para buscar dados do contato (se editando)
  const leituraContato = useSupabaseQuery({
    table: 'contacts',
    select: `
      *,
      stage:funnel_stages!contacts_current_stage_id_fkey (id, name, color),
      contact_tags(
        tag_id,
        tags:tag_id(
          id,
          name,
          color
        )
      )
    `,
    filters: contactId ? [{ column: 'id', operator: 'eq', value: contactId }] : [],
    enabled: !!contactId && isOpen,
  }) as unknown as UseQueryResult<ContatoDoModal[]>;
  const { data: contactData, isLoading: contactLoading } = leituraContato;

  const contact = contactData?.[0];
  // As etiquetas que o contato tem agora: a comparação do salvar parte daqui.
  const etiquetasDoContato = useMemo<string[]>(
    () => (contactId ? contact?.contact_tags?.map((ct) => ct.tags?.id).filter(Boolean) ?? [] : []),
    [contact, contactId],
  );
  // Canal do contato. "Novo Contato" é sempre WhatsApp: contato do Instagram só
  // nasce quando a pessoa manda mensagem.
  const contactChannelInfo = contact as unknown as { channel?: string | null; username?: string | null } | undefined;
  const channel = contactId ? asChannel(contactChannelInfo?.channel) : 'whatsapp';
  const handle = channel === 'instagram' ? instagramHandle(contactChannelInfo?.username) : null;

  // Query para buscar estágios do funil
  const leituraEtapas = useSupabaseQuery({
    table: 'funnel_stages',
    queryKey: ['funnel-stages'],
    select: 'id, name, color',
    orderBy: [{ column: 'order', ascending: true }],
    enabled: isOpen,
  }) as unknown as UseQueryResult<EtapaDaLista[]>;
  const { data: stages = [], isLoading: stagesLoading } = leituraEtapas;

  // Query para buscar fontes de lead
  const leituraFontes = useSupabaseQuery({
    table: 'lead_sources',
    queryKey: ['lead-sources'],
    select: 'id, name',
    orderBy: [{ column: 'name', ascending: true }],
    enabled: isOpen,
  }) as unknown as UseQueryResult<OrigemDaLista[]>;
  const { data: leadSources = [], isLoading: leadSourcesLoading } = leituraFontes;

  // Query para buscar todas as tags
  const leituraEtiquetas = useSupabaseQuery({
    table: 'tags',
    queryKey: ['tags'],
    select: 'id, name, color',
    orderBy: [{ column: 'name', ascending: true }],
    enabled: isOpen,
  }) as unknown as UseQueryResult<EtiquetaDaLista[]>;
  const { data: allTags = [], isLoading: tagsLoading } = leituraEtiquetas;

  // Mutation para criar/atualizar contato. Sem inputSchema: o formulário já
  // validou, e o payload leva NULL em campo vazio, que os schemas de entidade
  // recusam. No insert o hook acrescenta o tenant_id da sessão.
  const saveMutation = useEnhancedSupabaseMutation({
    table: 'contacts',
    operation: contactId ? 'update' : 'insert',
    invalidateQueries: [['contacts'], ['contact', contactId]],
    successMessage: contactId ? 'Contato atualizado com sucesso!' : 'Contato criado com sucesso!',
    errorMessage: contactId
      ? 'Não foi possível salvar o contato. Confira os dados e tente de novo.'
      : 'Não foi possível criar o contato. Confira se já não existe um contato com este telefone.',
    enableLogging: true,
    showSuccessToast: true,
    showErrorToast: true,
    onSuccess: (data) => {
      logger.info('Contato salvo com sucesso', {
        contactId: contactId || data?.id,
        operation: contactId ? 'update' : 'create',
        tagsCount: selectedTags.length
      });
      onClose();
    },
    onError: (error) => {
      logger.error('Erro ao salvar contato', {
        error,
        contactId,
        operation: contactId ? 'update' : 'create',
        formData: formData
      });
    }
  });

  useEffect(() => {
    if (contact && contactId) {
      setFormData({
        name: contact.name || '',
        phone: contact.phone || '',
        email: contact.email || '',
        current_stage_id: contact.current_stage_id?.toString() || '',
        lead_source_id: contact.lead_source_id || '',
        notes: contact.notes || ''
      });
      
      // Carregar tags do contato
      setSelectedTags(etiquetasDoContato);
    } else if (!contactId) {
      setFormData(EMPTY_FORM);
      setSelectedTags([]);
    }
  }, [contact, contactId, isOpen, etiquetasDoContato]);

  // Funções para gerenciar tags
  const addTag = (tagId: string) => {
    if (!selectedTags.includes(tagId)) {
      setSelectedTags([...selectedTags, tagId]);
    }
  };

  const removeTag = (tagId: string) => {
    setSelectedTags(selectedTags.filter(id => id !== tagId));
  };

  const createNewTag = async () => {
    if (!newTagName.trim()) return;

    if (!tenant?.id) {
      toast.error('Conta não carregada. Tente novamente.');
      return;
    }

    const randomColor = TAG_PALETTE[Math.floor(Math.random() * TAG_PALETTE.length)];

    setIsSavingTag(true);
    try {
      const { data, error } = await supabase
        .from('tags')
        .insert({ name: newTagName.trim(), color: randomColor, tenant_id: tenant.id })
        .select('id')
        .single();

      if (error) throw error;

      if (data?.id) {
        addTag(data.id);
        setNewTagName('');
        queryClient.invalidateQueries({ queryKey: ['tags'] });
        toast.success('Etiqueta criada.');
      }
    } catch (error) {
      logger.error('Erro ao criar tag', { error, name: newTagName.trim() });
      toast.error('Não foi possível criar a etiqueta. Confira se já não existe uma com esse nome.');
    } finally {
      setIsSavingTag(false);
    }
  };

  // Só o que mudou, numa transação no servidor (set_contact_tags): se falhar no
  // meio, o contato fica com as etiquetas que tinha. Nunca apague para regravar.
  const manageTags = async (id: string) => {
    const { adicionar, remover } = diferencaDeEtiquetas(etiquetasDoContato, selectedTags);
    if (adicionar.length === 0 && remover.length === 0) return;

    const { error } = await supabase.rpc('set_contact_tags', {
      p_contact_id: id,
      p_add: adicionar,
      p_remove: remover,
    });
    if (error) {
      logger.error('Erro ao salvar as etiquetas do contato', { error, contactId: id });
      toast.error(`O contato foi salvo, mas as etiquetas continuam como estavam. ${motivoDoErro(error)}`);
      throw error;
    }
    queryClient.invalidateQueries({ queryKey: ['contacts'] });
    queryClient.invalidateQueries({ queryKey: ['conversations'] });
    queryClient.invalidateQueries({ queryKey: ['conversation'] });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validar formulário antes de enviar
    if (!validateForm()) {
      return;
    }
    
    const contactData = buildContactPayload(formData, channel);

    try {
      if (contactId) {
        await saveMutation.mutateAsync({
          data: contactData,
          options: {
            filter: { column: 'id', operator: 'eq', value: contactId }
          }
        });
        // Gerenciar tags após salvar
        await manageTags(contactId);
      } else {
        const result = await saveMutation.mutateAsync({ 
          data: contactData
        });
        // Gerenciar tags após criar o contato. A mutação devolve as linhas
        // gravadas (lista), não um objeto com `data`.
        const novoId = Array.isArray(result) ? result[0]?.id : undefined;
        if (novoId) {
          await manageTags(novoId);
        }
      }
    } catch (error) {
      // Erro já tratado pela mutation enhanced
      logger.error('Erro no handleSubmit', { error, contactData });
    }
  };

  // Função para limpar formulário e erros
  const resetForm = () => {
    setFormData(EMPTY_FORM);
    setSelectedTags([]);
    setNewTagName('');
    setValidationErrors({});
  };

  // Função personalizada para fechar modal
  const handleClose = () => {
    resetForm();
    onClose();
  };

  const isLoading = saveMutation.isPending;
  // Contato que não carregou: só o aviso, sem formulário nem Salvar (salvar
  // um formulário vazio por cima apagaria os dados). Com dado anterior, a
  // releitura que falhou não tira nada da tela (lote E do checkup).
  if (falhouSemDado(leituraContato)) {
    return (
      <Dialog open={isOpen} onOpenChange={onClose}>
        <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Editar Contato</DialogTitle>
          </DialogHeader>
          <ErroAoCarregar
            compacto
            oQue="o contato"
            erro={leituraContato.error}
            tentando={leituraContato.isFetching}
            onTentarDeNovo={() => void leituraContato.refetch()}
          />
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {contactId && contact && (
              <span title={CHANNEL_LABEL[channel]} className="flex items-center">
                <ChannelLogo channel={channel} />
                <span className="sr-only">{CHANNEL_LABEL[channel]}</span>
              </span>
            )}
            {contactId ? 'Editar Contato' : 'Novo Contato'}
          </DialogTitle>
        </DialogHeader>

        {contactLoading ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Nome</Label>
                <Skeleton className="h-10 w-full" />
              </div>
              <div>
                <Label>Telefone *</Label>
                <Skeleton className="h-10 w-full" />
              </div>
            </div>
            <div>
              <Label>Email</Label>
              <Skeleton className="h-10 w-full" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="name">Nome</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => {
                    const value = e.target.value;
                    setFormData({ ...formData, name: value });
                    validateField('name', value);
                  }}
                  onBlur={() => validateField('name', formData.name)}
                  disabled={isLoading}
                  aria-invalid={!!validationErrors.name}
                  className={validationErrors.name ? 'border-destructive' : ''}
                />
                <ErroDoCampo campoId="name" className="mt-1">{validationErrors.name}</ErroDoCampo>
              </div>
              {channel === 'instagram' ? (
                <div>
                  {/* Instagram não tem telefone: o contato é o @, e o @ vem do
                      Instagram — aqui só se lê. */}
                  <Label htmlFor="instagram-handle">Instagram</Label>
                  <Input
                    id="instagram-handle"
                    value={handle ?? ''}
                    placeholder="@ ainda não informado"
                    readOnly
                    disabled
                  />
                </div>
              ) : (
                <div>
                  <div className="flex items-center gap-1.5">
                    <Label htmlFor="phone">Telefone *</Label>
                    <DicaDoCampo rotulo="Telefone" texto="Digite 55, o DDD e o número, como 55 11 99999 9999. O 55 não entra sozinho, e o número fica gravado só com os dígitos." />
                  </div>
                  <Input
                    id="phone"
                    value={formData.phone}
                    onChange={(e) => {
                      const value = e.target.value;
                      setFormData({ ...formData, phone: value });
                      validateField('phone', value);
                    }}
                    onBlur={() => validateField('phone', formData.phone)}
                    required
                    disabled={isLoading}
                    aria-invalid={!!validationErrors.phone}
                    className={validationErrors.phone ? 'border-destructive' : ''}
                    placeholder="55 11 99999-9999"
                  />
                  <ErroDoCampo campoId="phone" className="mt-1">{validationErrors.phone}</ErroDoCampo>
                </div>
              )}
            </div>

            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => {
                  const value = e.target.value;
                  setFormData({ ...formData, email: value });
                  // Também com o campo vazio: email é opcional, e apagar um email
                  // errado tem de tirar o erro (antes ele ficava e travava o Criar).
                  validateField('email', value);
                }}
                onBlur={() => validateField('email', formData.email)}
                disabled={isLoading}
                aria-invalid={!!validationErrors.email}
                className={validationErrors.email ? 'border-destructive' : ''}
                placeholder="exemplo@email.com"
              />
              <ErroDoCampo campoId="email" className="mt-1">{validationErrors.email}</ErroDoCampo>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Etapa do funil</Label>
                {stagesLoading ? (
                  <Skeleton className="h-10 w-full" />
                ) : falhouSemDado(leituraEtapas) ? (
                  <ErroAoCarregar
                    cartao
                    oQue="a lista"
                    titulo="Não foi possível carregar as etapas do funil."
                    tentando={leituraEtapas.isFetching}
                    onTentarDeNovo={() => void leituraEtapas.refetch()}
                  />
                ) : (
                  <Select 
                    value={formData.current_stage_id} 
                    onValueChange={(value) => setFormData({ ...formData, current_stage_id: value })}
                    disabled={isLoading}
                  >
                    <SelectTrigger aria-label="Etapa do funil">
                      <SelectValue placeholder="Selecione..." />
                    </SelectTrigger>
                    <SelectContent>
                      {stages.map((stage) => (
                        <SelectItem key={stage.id} value={stage.id.toString()}>
                          <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: stage.color! }} />
                            {stage.name}
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
              <div>
                <Label>Fonte do contato</Label>
                {leadSourcesLoading ? (
                  <Skeleton className="h-10 w-full" />
                ) : falhouSemDado(leituraFontes) ? (
                  <ErroAoCarregar
                    cartao
                    oQue="a lista"
                    titulo="Não foi possível carregar as fontes."
                    tentando={leituraFontes.isFetching}
                    onTentarDeNovo={() => void leituraFontes.refetch()}
                  />
                ) : (
                  <Select 
                    value={formData.lead_source_id} 
                    onValueChange={(value) => setFormData({ ...formData, lead_source_id: value })}
                    disabled={isLoading}
                  >
                    <SelectTrigger aria-label="Fonte do contato">
                      <SelectValue placeholder="Selecione..." />
                    </SelectTrigger>
                    <SelectContent>
                      {leadSources.map((source) => (
                        <SelectItem key={source.id} value={source.id.toString()}>
                          {source.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>

            {/* Seção de Tags */}
            <div>
              <div className="flex items-center gap-1">
                <Label>Etiquetas</Label>
                <DicaDoCampo rotulo="Etiquetas" texto="Ao salvar, muda só a etiqueta que você pôs ou tirou. Se der erro, as etiquetas do contato ficam como estavam." />
              </div>
              {tagsLoading ? (
                <Skeleton className="h-20 w-full" />
              ) : falhouSemDado(leituraEtiquetas) ? (
                <ErroAoCarregar
                  cartao
                  oQue="a lista"
                  titulo="Não foi possível carregar as etiquetas. As etiquetas do contato ficam como estão."
                  tentando={leituraEtiquetas.isFetching}
                  onTentarDeNovo={() => void leituraEtiquetas.refetch()}
                />
              ) : (
                <div className="space-y-3">
                  {/* Tags selecionadas */}
                  {selectedTags.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {selectedTags.map((tagId) => {
                        const tag = allTags.find(t => t.id === tagId);
                        if (!tag) return null;
                        const nomeDaEtiqueta: string = tag.name;
                        return (
                          <Badge
                            key={tagId}
                            variant="secondary"
                            className={`flex items-center gap-1 px-2 py-1 ${CLASSE_DA_TINTA}`}
                            style={{ backgroundColor: tag.color + '20', borderColor: tag.color!, ...estiloDaTinta(tag.color) }}
                          >
                            {nomeDaEtiqueta}
                            <button
                              type="button"
                              data-alvo-expandido
                              aria-label={`Tirar a etiqueta ${nomeDaEtiqueta}`}
                              className="hover:opacity-70"
                              onClick={() => removeTag(tagId)}
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </Badge>
                        );
                      })}
                    </div>
                  )}
                  
                  {/* Seletor de tags existentes */}
                  <Select 
                    value="" 
                    onValueChange={addTag}
                    disabled={isLoading}
                  >
                    <SelectTrigger aria-label="Adicionar etiqueta existente">
                      <SelectValue placeholder="Adicionar etiqueta existente..." />
                    </SelectTrigger>
                    <SelectContent>
                      {allTags
                        .filter(tag => !selectedTags.includes(tag.id))
                        .map((tag) => (
                          <SelectItem key={tag.id} value={tag.id}>
                            <div className="flex items-center gap-2">
                              <div 
                                className="w-3 h-3 rounded-full" 
                                style={{ backgroundColor: tag.color! }}
                              />
                              {tag.name}
                            </div>
                          </SelectItem>
                        ))
                      }
                    </SelectContent>
                  </Select>
                  
                  {/* Criar nova tag */}
                  <div className="flex gap-2">
                    <Input
                      placeholder="Nome da nova etiqueta..."
                      aria-label="Nova etiqueta"
                      value={newTagName}
                      onChange={(e) => setNewTagName(e.target.value)}
                      disabled={isLoading || isSavingTag}
                      onKeyPress={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          createNewTag();
                        }
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={createNewTag}
                      disabled={!newTagName.trim() || isLoading || isSavingTag}
                      aria-label="Criar etiqueta"
                    >
                      {isSavingTag ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div>
              <Label htmlFor="notes">Observações</Label>
              <Textarea
                id="notes"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                rows={3}
                disabled={isLoading}
              />
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={handleClose} disabled={isLoading || isValidating}>
                Cancelar
              </Button>
              <Button 
                type="submit" 
                disabled={isLoading || isValidating || Object.keys(validationErrors).length > 0}
              >
                {isLoading || isValidating ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    {isValidating ? 'Validando...' : (contactId ? 'Salvando...' : 'Criando...')}
                  </>
                ) : (
                  contactId ? 'Salvar' : 'Criar'
                )}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};
