
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { falhouSemDado } from '@/lib/query/estadoDaLista';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { CLASSE_DA_TINTA, estiloDaTinta } from '@/lib/cores/tintaLegivel';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { X, Search } from 'lucide-react';
import { useSupabaseQuery } from '@/hooks/useSupabaseQuery';
import type { UseQueryResult } from '@tanstack/react-query';
import type { Tables } from '@/integrations/supabase/types';

// As linhas dos selects abaixo, conferidas coluna por coluna com o banco de
// produção. O select é texto livre, então o tipo vem daqui.
type EtapaDaLista = Pick<Tables<'funnel_stages'>, 'id' | 'name' | 'color'>;
type OrigemDaLista = Pick<Tables<'lead_sources'>, 'id' | 'name'>;
type EtiquetaDaLista = Pick<Tables<'tags'>, 'id' | 'name' | 'color'>;

interface ContactFiltersProps {
  filters: {
    search: string;
    stage: string;
    source: string;
    tags: string[];
  };
  onFiltersChange: (filters: any) => void;
  /** A Loja tem Instagram: a busca também acha pelo @ e o placeholder diz isso. */
  searchByHandle?: boolean;
}



export const ContactFilters = ({ filters, onFiltersChange, searchByHandle = false }: ContactFiltersProps) => {
  // Lista de escolha que não carregou diz isso, em vez de abrir vazia (lote E do checkup).
  const leituraEtapas = useSupabaseQuery({
    table: 'funnel_stages',
    queryKey: ['funnel-stages'],
    select: 'id, name, color',
    orderBy: [{ column: 'order', ascending: true }],
    staleTime: 5 * 60 * 1000 // 5 minutos
  }) as unknown as UseQueryResult<EtapaDaLista[]>;
  const { data: stages = [], isLoading: stagesLoading } = leituraEtapas;

  const leituraFontes = useSupabaseQuery({
    table: 'lead_sources',
    queryKey: ['lead-sources'],
    select: 'id, name',
    staleTime: 5 * 60 * 1000
  }) as unknown as UseQueryResult<OrigemDaLista[]>;
  const { data: sourcesData = [], isLoading: sourcesLoading } = leituraFontes;

  const leituraEtiquetas = useSupabaseQuery({
    table: 'tags',
    queryKey: ['tags'],
    select: 'id, name, color',
    orderBy: [{ column: 'name', ascending: true }],
    staleTime: 5 * 60 * 1000
  }) as unknown as UseQueryResult<EtiquetaDaLista[]>;
  const { data: tagsData = [], isLoading: tagsLoading } = leituraEtiquetas;

  // Processar dados para obter valores únicos
  const sources = sourcesData || [];
  const availableTags = (tagsData || []).map(tag => ({ id: tag.id, name: tag.name, color: tag.color }));

  const updateFilters = (key: string, value: any) => {
    onFiltersChange({ ...filters, [key]: value });
  };

  const addTag = (tagId: string) => {
    if (!filters.tags.includes(tagId)) {
      updateFilters('tags', [...filters.tags, tagId]);
    }
  };

  const removeTag = (tagId: string) => {
    updateFilters('tags', filters.tags.filter(t => t !== tagId));
  };

  const clearFilters = () => {
    onFiltersChange({
      search: '',
      stage: '',
      source: '',
      tags: []
    });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          Filtros
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            Limpar
          </Button>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Label htmlFor="search">Buscar</Label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
            <Input
              id="search"
              // A busca acha nome, telefone e email (e o @ do Instagram): achado 53.
              placeholder={searchByHandle ? 'Nome, telefone, email ou @...' : 'Nome, telefone ou email...'}
              value={filters.search}
              onChange={(e) => updateFilters('search', e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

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
            <Select value={filters.stage || 'all'} onValueChange={(value) => updateFilters('stage', value === 'all' ? '' : value)}>
                <SelectTrigger aria-label="Filtrar por etapa">
                  <SelectValue placeholder="Todas as etapas" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas as etapas</SelectItem>
                  {stages.map((stage) => (
                    <SelectItem key={stage.id} value={stage.id}>
                      {stage.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
          )}
        </div>

        <div>
          <Label>Fonte do contato</Label>
          {sourcesLoading ? (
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
            <Select value={filters.source || 'all'} onValueChange={(value) => updateFilters('source', value === 'all' ? '' : value)}>
              <SelectTrigger aria-label="Filtrar por fonte">
                <SelectValue placeholder="Todas as fontes" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as fontes</SelectItem>
                {sources.map((source) => (
                  <SelectItem key={source.id} value={source.id}>
                    {source.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <div>
          <Label>Etiquetas</Label>
          {tagsLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-6 w-full" />
              <div className="flex gap-1">
                <Skeleton className="h-6 w-16" />
                <Skeleton className="h-6 w-20" />
                <Skeleton className="h-6 w-14" />
              </div>
            </div>
          ) : falhouSemDado(leituraEtiquetas) ? (
            <ErroAoCarregar
              cartao
              oQue="a lista"
              titulo="Não foi possível carregar as etiquetas."
              tentando={leituraEtiquetas.isFetching}
              onTentarDeNovo={() => void leituraEtiquetas.refetch()}
            />
          ) : (
            <div className="space-y-2">
              <div className="flex flex-wrap gap-1">
                {filters.tags.map((tagId) => {
                  const tag = availableTags.find(t => t.id === tagId);
                  return tag ? (
                    <Badge key={tagId} variant="default" className="text-xs" style={{ backgroundColor: tag.color! }}>
                      {tag.name}
                      <button onClick={() => removeTag(tagId)} className="ml-1">
                        <X className="w-3 h-3" />
                      </button>
                    </Badge>
                  ) : null;
                })}
              </div>
              <div className="flex flex-wrap gap-1">
                {availableTags.filter(tag => !filters.tags.includes(tag.id)).map((tag) => (
                  <Badge
                    key={tag.id}
                    variant="outline"
                    className={`text-xs cursor-pointer hover:bg-muted ${CLASSE_DA_TINTA}`}
                    onClick={() => addTag(tag.id)}
                    style={{ borderColor: tag.color!, ...estiloDaTinta(tag.color) }}
                  >
                    {tag.name}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
};
