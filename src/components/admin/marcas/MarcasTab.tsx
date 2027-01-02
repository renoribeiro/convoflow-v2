/**
 * Administração › Marcas (Revenda, fase F1). Só o Superadmin: as tabelas
 * `revendas`, `marcas` e `marca_dominios` só abrem para ele (policies da
 * migração 20261127000001). Quem mais edita marca espera a reunião dos donos.
 * Os domínios (F2) têm janela própria: DominiosDaMarca. O pagamento da
 * Revenda (F5) fica no próprio cartão: PagamentoDaRevenda. Os logins da
 * Revenda (F6) têm janela própria: o Superadmin cria o primeiro login e a
 * Revenda convida os outros pelo painel dela (/revenda). A cobrança no Stripe
 * (F4: preço por Conta, assinatura, faturas) tem janela própria: CobrancaDaRevenda.
 * O preço padrão por Conta (vale para toda Revenda sem preço próprio) fica no
 * quadro PrecoPadraoPorConta, no topo da aba.
 */
import { useState, type CSSProperties } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Globe, KeyRound, Loader2, Palette, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from '@/components/shared/EmptyState';
import { FeatureHelp } from '@/components/shared/FeatureHelp';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { calcularCoresDaMarca } from '@/lib/marca/cores';
import { COR_DA_SITUACAO, ROTULO_DA_SITUACAO, situacaoSegura } from '@/lib/marca/situacaoDoDominio';
import { desligadaPorFaltaDosTermos } from '@/lib/marca/formulario';
import { MSG_REVENDA_DESLIGADA, useRevendaLigada } from '@/lib/revenda/ligada';
import { DominiosDaMarca } from './DominiosDaMarca';
import { EditorDeMarca, type MarcaGravada } from './EditorDeMarca';
import { PagamentoDaRevenda, useRevendasPagamento, type PagamentoDaRevendaLinha } from './PagamentoDaRevenda';
import { LoginsDaRevenda } from '@/components/revenda/LoginsDaRevenda';
import { CobrancaDaRevenda } from './CobrancaDaRevenda';
import { PrecoPadraoPorConta } from './PrecoPadraoPorConta';

interface LinhaDaMarca {
  id: string;
  nome: string;
  logo_path: string | null;
  logo_escuro_path: string | null;
  icone_path: string | null;
  cor_primaria: string;
  cor_secundaria: string;
  email_suporte: string;
  whatsapp_suporte: string | null;
  site_url: string | null;
  termos_url: string | null;
  ativa: boolean;
  marca_dominios: Array<{ dominio: string; situacao: string }>;
}

interface LinhaDaRevenda {
  id: string;
  nome: string;
  marcas: LinhaDaMarca | LinhaDaMarca[] | null;
  tenants: Array<{ id: string; name: string }>;
}

interface Revenda {
  id: string;
  nome: string;
  contas: Array<{ id: string; name: string }>;
  marca: MarcaGravada | null;
}

function paraRevenda(l: LinhaDaRevenda): Revenda {
  const m = Array.isArray(l.marcas) ? l.marcas[0] ?? null : l.marcas;
  return {
    id: l.id,
    nome: l.nome,
    contas: l.tenants ?? [],
    marca: m
      ? {
          id: m.id,
          nome: m.nome,
          logo_path: m.logo_path,
          logo_escuro_path: m.logo_escuro_path,
          icone_path: m.icone_path,
          cor_primaria: m.cor_primaria,
          cor_secundaria: m.cor_secundaria,
          email_suporte: m.email_suporte,
          whatsapp_suporte: m.whatsapp_suporte ?? '',
          site_url: m.site_url ?? '',
          termos_url: m.termos_url ?? '',
          ativa: m.ativa,
          dominios: [...(m.marca_dominios ?? [])].sort((a, b) => a.dominio.localeCompare(b.dominio)),
        }
      : null,
  };
}

const urlDoArquivo = (caminho: string | null) =>
  caminho ? supabase.storage.from('marcas').getPublicUrl(caminho).data.publicUrl : null;

function NovaRevenda({ aberta, aoFechar }: { aberta: boolean; aoFechar: () => void }) {
  const qc = useQueryClient();
  const [nome, setNome] = useState('');
  const criar = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('revendas' as never).insert({ nome: nome.trim() } as never);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Revenda criada', { description: 'Agora configure a marca dela.' });
      qc.invalidateQueries({ queryKey: ['revendas'] });
      setNome('');
      aoFechar();
    },
    onError: (erro: { code?: string }) => {
      logger.error('Criar Revenda falhou', { code: erro?.code });
      toast.error('Não foi possível criar a Revenda. Tente de novo.');
    },
  });
  const valido = nome.trim().length >= 2 && nome.trim().length <= 80;
  return (
    <Dialog open={aberta} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Nova Revenda</DialogTitle>
          <DialogDescription>
            A Revenda fica acima das Contas dos clientes dela. Logins e cargos da Revenda ainda não existem.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="revenda-nome">Nome da Revenda</Label>
          <Input id="revenda-nome" value={nome} maxLength={80} onChange={(e) => setNome(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" type="button" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button type="button" disabled={!valido || criar.isPending} onClick={() => criar.mutate()}>
            {criar.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Criar Revenda
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CartaoDaRevenda(props: {
  revenda: Revenda;
  pagamento: PagamentoDaRevendaLinha | null;
  erroNoPagamento: boolean;
  aoEditar: () => void;
  aoDominios: () => void;
  aoLogins: () => void;
  aoCobranca: () => void;
}) {
  const { revenda, pagamento, erroNoPagamento, aoEditar, aoDominios, aoLogins, aoCobranca } = props;
  const m = revenda.marca;
  const cores = m ? calcularCoresDaMarca(m.cor_primaria, m.cor_secundaria) : null;
  const logo = m ? urlDoArquivo(m.logo_path) : null;
  return (
    <Card data-testid={`revenda-${revenda.id}`}>
      <CardHeader className="pb-2">
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          {revenda.nome}
          {!m && <StatusBadge status="neutral">sem marca</StatusBadge>}
          {m && desligadaPorFaltaDosTermos(m) && <StatusBadge status="warning">falta o link dos Termos</StatusBadge>}
          {m && (m.ativa ? <StatusBadge status="success">marca ligada</StatusBadge> : <StatusBadge status="warning">marca desligada</StatusBadge>)}
          {cores && cores.avisos.some((a) => a.fundo) && <StatusBadge status="warning">cor ajustada</StatusBadge>}
        </CardTitle>
        <CardDescription>
          {revenda.contas.length === 0
            ? 'Nenhuma Conta de cliente ligada ainda.'
            : `${revenda.contas.length} ${revenda.contas.length === 1 ? 'Conta de cliente' : 'Contas de cliente'}: ${revenda.contas.map((c) => c.name).join(', ')}`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {m && (
          <div className="flex flex-wrap items-center gap-3">
            {logo ? (
              <img src={logo} alt={m.nome} className="h-8 max-w-[12rem] object-contain" />
            ) : (
              <span className="font-display font-extrabold">{m.nome}</span>
            )}
            {[m.cor_primaria, m.cor_secundaria].map((c) => (
              <span
                key={c}
                title={c}
                className="inline-block h-5 w-5 rounded-full border border-border"
                style={{ backgroundColor: c } as CSSProperties}
              />
            ))}
          </div>
        )}
        {m && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Globe className="h-3.5 w-3.5" />
            {m.dominios.length === 0 && 'nenhum domínio ainda'}
            {m.dominios.map((d) => {
              const s = situacaoSegura(d.situacao);
              return (
                <span key={d.dominio} className="inline-flex items-center gap-1">
                  <span className="break-all">{d.dominio}</span>
                  <StatusBadge status={COR_DA_SITUACAO[s]}>{ROTULO_DA_SITUACAO[s]}</StatusBadge>
                </span>
              );
            })}
          </div>
        )}
        <PagamentoDaRevenda revendaId={revenda.id} nome={revenda.nome} pagamento={pagamento} erro={erroNoPagamento} />
        <div className="flex flex-wrap gap-2">
          <Button variant={m ? 'outline' : 'default'} size="sm" type="button" onClick={aoEditar}>
            <Palette className="h-4 w-4" />
            {m ? 'Editar marca' : 'Configurar marca'}
          </Button>
          {m && (
            <Button variant="outline" size="sm" type="button" onClick={aoDominios}>
              <Globe className="h-4 w-4" />
              Domínios
            </Button>
          )}
          <Button variant="outline" size="sm" type="button" onClick={aoLogins}>
            <KeyRound className="h-4 w-4" />
            Logins da Revenda
          </Button>
          <Button variant="outline" size="sm" type="button" onClick={aoCobranca}>
            <CreditCard className="h-4 w-4" />
            Cobrança
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function MarcasTab() {
  const [editando, setEditando] = useState<Revenda | null>(null);
  const [dominiosDe, setDominiosDe] = useState<{ id: string; nome: string } | null>(null);
  const [loginsDe, setLoginsDe] = useState<{ id: string; nome: string } | null>(null);
  const [cobrancaDe, setCobrancaDe] = useState<{ id: string; nome: string } | null>(null);
  const [criando, setCriando] = useState(false);
  const chave = useRevendaLigada();
  // Só um "sim" do banco libera; enquanto pergunta, ou com erro, nada é oferecido.
  const ligada = chave.data === true;

  const revendas = useQuery({
    queryKey: ['revendas', 'admin'],
    queryFn: async (): Promise<Revenda[]> => {
      const { data, error } = await supabase
        .from('revendas' as never)
        .select(
          'id, nome, marcas(id, nome, logo_path, logo_escuro_path, icone_path, cor_primaria, cor_secundaria, email_suporte, whatsapp_suporte, site_url, termos_url, ativa, marca_dominios(dominio, situacao)), tenants(id, name)',
        )
        .order('nome');
      if (error) throw error;
      return ((data ?? []) as unknown as LinhaDaRevenda[]).map(paraRevenda);
    },
  });

  // Pagamento de cada Revenda (F5): situação, dias, Contas que travam, histórico.
  const pagamentos = useRevendasPagamento();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button type="button" size="sm" disabled={!ligada} onClick={() => setCriando(true)}>
          <Plus className="h-4 w-4" />
          Nova Revenda
        </Button>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span>Como funciona esta aba</span>
          <FeatureHelp helpKey="page:admin-marcas" />
        </div>
      </div>

      {!ligada && !chave.isLoading && (
        <div role="status" data-testid="revenda-desligada" className="rounded-md border border-warning/30 bg-warning/10 p-3 text-sm">
          <p className="font-medium text-warning">A Revenda está desligada</p>
          <p className="mt-1 text-foreground">
            {chave.isError
              ? 'Não foi possível conferir se a Revenda está ligada. Por segurança, nada pode ser criado agora. Recarregue a página.'
              : MSG_REVENDA_DESLIGADA}
          </p>
        </div>
      )}

      {ligada && <PrecoPadraoPorConta />}

      {revendas.isLoading && (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      )}
      {revendas.isError && (
        <p className="text-sm text-destructive">Não foi possível carregar as Revendas. Recarregue a página.</p>
      )}
      {revendas.data && revendas.data.length === 0 && (
        <EmptyState
          icon={<Palette className="h-8 w-8" />}
          title="Nenhuma Revenda ainda"
          description="Crie a Revenda e depois configure a marca dela: nome, logo, ícone, cores e domínios."
          action={ligada ? { label: 'Nova Revenda', onClick: () => setCriando(true), icon: <Plus className="h-4 w-4" /> } : undefined}
        />
      )}
      {revendas.data && revendas.data.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {revendas.data.map((r) => (
            <CartaoDaRevenda
              key={r.id}
              revenda={r}
              pagamento={pagamentos.data?.[r.id] ?? null}
              erroNoPagamento={pagamentos.isError}
              aoEditar={() => setEditando(r)}
              aoDominios={() => r.marca && setDominiosDe({ id: r.marca.id, nome: r.marca.nome })}
              aoLogins={() => setLoginsDe({ id: r.id, nome: r.nome })}
              aoCobranca={() => setCobrancaDe({ id: r.id, nome: r.nome })}
            />
          ))}
        </div>
      )}

      <NovaRevenda aberta={criando} aoFechar={() => setCriando(false)} />
      <Dialog open={!!loginsDe} onOpenChange={(v) => !v && setLoginsDe(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>Logins da Revenda {loginsDe?.nome}</DialogTitle>
            <DialogDescription>
              Quem entra no painel da Revenda (/revenda). Crie aqui o primeiro login; depois a própria Revenda convida os
              outros. Login de Revenda nunca entra nas Contas dos clientes.
            </DialogDescription>
          </DialogHeader>
          {loginsDe && <LoginsDaRevenda revendaId={loginsDe.id} />}
        </DialogContent>
      </Dialog>
      {cobrancaDe && (
        <CobrancaDaRevenda
          key={cobrancaDe.id}
          revendaId={cobrancaDe.id}
          nome={cobrancaDe.nome}
          aberta
          aoFechar={() => setCobrancaDe(null)}
        />
      )}
      {dominiosDe && (
        <DominiosDaMarca key={dominiosDe.id} marca={dominiosDe} aberta aoFechar={() => setDominiosDe(null)} />
      )}
      {editando && (
        <EditorDeMarca
          key={editando.id}
          revenda={{ id: editando.id, nome: editando.nome }}
          marca={editando.marca}
          aberta
          aoFechar={() => setEditando(null)}
        />
      )}
    </div>
  );
}
