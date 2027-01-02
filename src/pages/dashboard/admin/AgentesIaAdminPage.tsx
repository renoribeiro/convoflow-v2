/**
 * Admin › Ajustes de IA (/dashboard/admin/ai-agents): a IA dos Agentes de IA.
 *
 * Três quadros: a IA (chave, modelos, preço e cotação), as Contas e as Lojas
 * (complemento, repasse, liberação e limite por mês) e o gasto do mês.
 * A chave do Vercel mora só no servidor: aqui a tela só sabe se ela existe.
 */
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { useEffect, useMemo, useState } from 'react';
import { Loader2, Power } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { DicaDoCampo } from '@/components/shared/DicaDoCampo';
import { PageHeader } from '@/components/shared/PageHeader';
import { ResponsiveTable, type ResponsiveColumn } from '@/components/shared/ResponsiveTable';
import { StatusBadge } from '@/components/shared/StatusBadge';
import {
  useAjustesDaIa,
  useChaveDaIa,
  useGastosDaIa,
  useGravarAjustesDaIa,
  type ContaDaIa,
  type Gasto,
  type GastoDaLoja,
  type LojaDaIa,
  type PlataformaDaIa,
} from '@/hooks/useAgentesIaAdmin';
import { situacaoDoComplemento, textoDaCobranca } from '@/lib/agentesIa/cobranca';
import { centavosDe, cotacaoDe, textoDosCentavos, ultimosMeses } from '@/lib/agentesIa/dinheiro';
import { comoRodaHoje, modelosPara, type UsoDoModelo } from '@/lib/agentesIa/modelos';
import { IA_NAO_CONFIGURADA } from '@/lib/agentesIa/passos';
import { formatCents } from '@/lib/billing/adminBilling';
import { normalizeForSearch } from '@/lib/help/featureHelp';
import { lojaComNome } from '@/lib/stores/lojaComNome';

const ROTULO_DO_GASTO: Record<Gasto, string> = {
  absorver: 'Absorver o gasto',
  repassar: 'Repassar o gasto',
};

/** A confirmação das ações que mexem na cobrança. Fica aberta enquanto salva. */
function Confirmacao({ titulo, texto, botao, ocupado, fechar, confirmar }: {
  titulo: string;
  texto: string;
  botao: string;
  ocupado: boolean;
  fechar: () => void;
  confirmar: () => void;
}) {
  return (
    <AlertDialog open onOpenChange={(aberto) => !aberto && !ocupado && fechar()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          <AlertDialogDescription>{texto}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={ocupado}>Voltar</AlertDialogCancel>
          <Button onClick={confirmar} disabled={ocupado}>
            {ocupado && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            {botao}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// ------------------------------------------------------------------ a IA

function PrecoDoComplemento({ salvo }: { salvo: number | null }) {
  const { salvarPreco } = useGravarAjustesDaIa();
  const texto = textoDosCentavos(salvo);
  const [preco, setPreco] = useState(texto);
  const [erro, setErro] = useState('');
  /** O preço que espera o "sim". undefined = nada esperando. */
  const [novo, setNovo] = useState<number | null | undefined>();
  useEffect(() => setPreco(texto), [texto]);

  const pedir = () => {
    const centavos = centavosDe(preco);
    const vale = centavos === null || (centavos !== undefined && centavos >= 100);
    setErro(vale ? '' : 'Escreva um preço a partir de 1 real, como 97,00, ou deixe vazio.');
    if (vale) setNovo(centavos);
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <Label htmlFor="preco-complemento">Preço do complemento por mês (R$)</Label>
        <DicaDoCampo rotulo="Preço do complemento" texto="Vazio enquanto não for decidido. Sem preço, uma Conta que paga assinatura não consegue ligar o complemento." />
      </div>
      <div className="flex gap-2">
        <Input
          id="preco-complemento"
          inputMode="decimal"
          className="min-w-0"
          placeholder="Ainda não decidido"
          value={preco}
          disabled={salvarPreco.isPending}
          onChange={(e) => setPreco(e.target.value)}
        />
        <Button variant="outline" className="shrink-0" disabled={preco.trim() === texto || salvarPreco.isPending} onClick={pedir}>
          Salvar preço
        </Button>
      </div>
      {erro && <p className="text-sm text-destructive">{erro}</p>}
      {novo !== undefined && (
        <Confirmacao
          titulo={novo === null ? 'Tirar o preço do complemento?' : `Cobrar ${formatCents(novo)} por mês?`}
          texto={
            novo === null
              ? 'Nenhuma Conta que paga consegue ligar o complemento até você salvar outro preço. Quem já tem continua como está.'
              : 'O preço passa a existir na cobrança de verdade e vale para a Conta que ligar o complemento a partir de agora. Quem já tem continua com o preço antigo.'
          }
          botao={novo === null ? 'Tirar o preço' : 'Salvar preço'}
          ocupado={salvarPreco.isPending}
          fechar={() => setNovo(undefined)}
          confirmar={() => salvarPreco.mutate(novo, { onSuccess: () => setNovo(undefined) })}
        />
      )}
    </div>
  );
}

function QuadroDaIa({ plataforma, chave }: { plataforma: PlataformaDaIa; chave: boolean | undefined }) {
  const { ligar, desligar, salvarPlataforma } = useGravarAjustesDaIa();
  const [conversa, setConversa] = useState(plataforma.modelo_conversa);
  const [apoio, setApoio] = useState(plataforma.modelo_apoio);
  const [cotacao, setCotacao] = useState(String(plataforma.cotacao_dolar).replace('.', ','));
  const [erroDaCotacao, setErroDaCotacao] = useState('');

  useEffect(() => {
    setConversa(plataforma.modelo_conversa);
    setApoio(plataforma.modelo_apoio);
    setCotacao(String(plataforma.cotacao_dolar).replace('.', ','));
  }, [plataforma.modelo_conversa, plataforma.modelo_apoio, plataforma.cotacao_dolar]);

  const ocupado = ligar.isPending || desligar.isPending || salvarPlataforma.isPending;
  const trocouModelo = conversa !== plataforma.modelo_conversa || apoio !== plataforma.modelo_apoio;

  const salvar = () => {
    const dolar = cotacaoDe(cotacao);
    setErroDaCotacao(dolar === null ? 'Escreva quanto vale um dólar, como 6,05.' : '');
    if (dolar === null) return;
    salvarPlataforma.mutate({
      dados: { modelo_conversa: conversa, modelo_apoio: apoio, cotacao_dolar: dolar },
      religar: plataforma.ia_ligada && trocouModelo,
    });
  };

  const modelo = (uso: UsoDoModelo, id: string, rotulo: string, valor: string, mudar: (v: string) => void, dica: JSX.Element) => (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <Label htmlFor={id}>{rotulo}</Label>
        {dica}
      </div>
      <Select value={valor} onValueChange={mudar} disabled={ocupado}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {modelosPara(uso).map((m) => (
            <SelectItem key={m.id} value={m.id}>
              {m.nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-sm text-muted-foreground" data-testid={`${id}-hoje`}>
        {comoRodaHoje(valor)}
      </p>
    </div>
  );

  return (
    <Card data-testid="quadro-da-ia">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">A IA</CardTitle>
          {plataforma.ia_ligada && chave !== false ? (
            <StatusBadge status="success">Ligada</StatusBadge>
          ) : chave === false ? (
            <StatusBadge status="warning">{IA_NAO_CONFIGURADA}</StatusBadge>
          ) : (
            <StatusBadge status="neutral">Desligada</StatusBadge>
          )}
        </div>
        <CardDescription>Vale para todas as Contas. Com a IA desligada, nenhum agente responde ninguém.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {chave === false && (
          <Alert data-testid="ia-nao-configurada">
            <AlertTitle>{IA_NAO_CONFIGURADA}</AlertTitle>
            <AlertDescription>
              Falta a chave do Vercel AI Gateway no servidor. Enquanto ela não existir, nenhuma chamada de IA é possível e o botão Ligar fica travado.
            </AlertDescription>
          </Alert>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          {modelo(
            'conversa',
            'modelo-conversa',
            'Modelo das conversas',
            conversa,
            setConversa,
            <DicaDoCampo rotulo="Modelo das conversas" texto="É o que responde os clientes. Com a IA ligada, o modelo novo é testado na hora em que você salva." />,
          )}
          {modelo(
            'apoio',
            'modelo-apoio',
            'Modelo das tarefas de apoio',
            apoio,
            setApoio,
            <DicaDoCampo rotulo="Modelo das tarefas de apoio" texto="Escreve o resumo que a equipe lê quando o agente passa a conversa, e estuda as conversas da equipe." />,
          )}
          <PrecoDoComplemento salvo={plataforma.preco_mensal_centavos} />
          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              <Label htmlFor="cotacao-dolar">Quanto vale um dólar (R$)</Label>
              <DicaDoCampo rotulo="Cotação do dólar" texto="O Vercel cobra em dólar. Esta cotação transforma o gasto em reais, para o limite de cada Loja e para o relatório." />
            </div>
            <Input id="cotacao-dolar" inputMode="decimal" value={cotacao} disabled={ocupado} onChange={(e) => setCotacao(e.target.value)} />
            {erroDaCotacao && <p className="text-sm text-destructive">{erroDaCotacao}</p>}
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          {plataforma.ia_ligada ? (
            <Button variant="outline" disabled={ocupado} onClick={() => desligar.mutate()}>
              <Power className="mr-2 h-4 w-4" aria-hidden="true" />
              Desligar a IA
            </Button>
          ) : (
            <Button variant="outline" data-testid="ligar-a-ia" disabled={ocupado || chave !== true || trocouModelo} onClick={() => ligar.mutate()}>
              {ligar.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : <Power className="mr-2 h-4 w-4" aria-hidden="true" />}
              Ligar a IA
            </Button>
          )}
          <Button disabled={ocupado} onClick={salvar}>
            {salvarPlataforma.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
            Salvar ajustes
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// -------------------------------------------------------- Contas e Lojas

function LinhaDaLoja({ loja }: { loja: LojaDaIa }) {
  const { salvarLoja } = useGravarAjustesDaIa();
  const salvo = textoDosCentavos(loja.teto_centavos);
  const [teto, setTeto] = useState(salvo);
  const [erro, setErro] = useState('');
  useEffect(() => setTeto(salvo), [salvo]);

  const salvarTeto = () => {
    const centavos = centavosDe(teto);
    if (centavos === undefined) {
      setErro('Escreva o limite em reais, como 50,00, ou deixe vazio.');
      return;
    }
    setErro('');
    salvarLoja.mutate({ id: loja.id, liberada: loja.liberada, teto_centavos: centavos });
  };

  return (
    <li className="space-y-3 rounded-md border p-3" data-testid="loja-da-ia">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-medium">{loja.nome}</p>
          <p className="text-sm text-muted-foreground">
            {loja.agentes === 1 ? '1 agente' : `${loja.agentes} agentes`}, {loja.ligados === 1 ? '1 ligado' : `${loja.ligados} ligados`}. Gasto do mês:{' '}
            {formatCents(Number(loja.gasto_mes_centavos))}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Label htmlFor={`liberada-${loja.id}`} className="font-normal">
            Loja liberada
          </Label>
          <Switch
            id={`liberada-${loja.id}`}
            aria-label={`${lojaComNome(loja.nome)} liberada`}
            checked={loja.liberada}
            disabled={salvarLoja.isPending}
            onCheckedChange={(v) => salvarLoja.mutate({ id: loja.id, liberada: v, teto_centavos: loja.teto_centavos })}
          />
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 space-y-1">
          <Label htmlFor={`teto-${loja.id}`} className="text-sm font-normal">
            Limite de gasto por mês (R$)
          </Label>
          <Input
            id={`teto-${loja.id}`}
            aria-label={`Limite de gasto por mês da ${lojaComNome(loja.nome)}`}
            inputMode="decimal"
            className="w-44"
            placeholder="Ainda não decidido"
            value={teto}
            onChange={(e) => setTeto(e.target.value)}
          />
        </div>
        <Button variant="outline" disabled={teto === salvo || salvarLoja.isPending} onClick={salvarTeto} aria-label={`Salvar o limite da ${lojaComNome(loja.nome)}`}>
          Salvar limite
        </Button>
      </div>
      {erro && <p className="text-sm text-destructive">{erro}</p>}
      {loja.liberada && loja.teto_centavos === null && <p className="text-sm text-warning">Sem limite, o agente desta Loja não liga.</p>}
    </li>
  );
}

function CartaoDaConta({ conta, preco }: { conta: ContaDaIa; preco: number | null }) {
  const { salvarConta, mudarComplemento } = useGravarAjustesDaIa();
  /** Conta que paga: liga e desliga só depois do "sim". */
  const [confirmando, setConfirmando] = useState<boolean | null>(null);
  const salvar = (mudou: Partial<Pick<ContaDaIa, 'complemento_ligado' | 'gasto'>>) =>
    salvarConta.mutate({ id: conta.id, complemento_ligado: conta.complemento_ligado, gasto: conta.gasto, ...mudou });
  const situacao = situacaoDoComplemento(conta, preco);

  return (
    <div className="space-y-3 rounded-md border p-4" data-testid="conta-da-ia">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="min-w-0 truncate font-semibold">{conta.nome}</h3>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Label htmlFor={`complemento-${conta.id}`} className="font-normal">
              Complemento
            </Label>
            <Switch
              id={`complemento-${conta.id}`}
              aria-label={`Complemento Agentes de IA da Conta ${conta.nome}`}
              checked={situacao.ligado}
              disabled={situacao.travado || salvarConta.isPending || mudarComplemento.isPending}
              onCheckedChange={(v) => (conta.assinatura ? setConfirmando(v) : salvar({ complemento_ligado: v }))}
            />
          </div>
          <Select value={conta.gasto} disabled={salvarConta.isPending} onValueChange={(v) => salvar({ gasto: v as Gasto })}>
            <SelectTrigger className="w-48" aria-label={`Gasto com a IA da Conta ${conta.nome}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="absorver">{ROTULO_DO_GASTO.absorver}</SelectItem>
              <SelectItem value="repassar">{ROTULO_DO_GASTO.repassar}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      {situacao.texto && <p className="text-sm text-muted-foreground">{situacao.texto}</p>}
      {conta.gasto === 'repassar' && situacao.ligado && !conta.assinatura && (
        <p className="text-sm text-warning">Sem assinatura não há fatura: o gasto desta Conta fica só no relatório.</p>
      )}
      {confirmando !== null && (
        <Confirmacao
          titulo={confirmando ? `Ligar o complemento na Conta ${conta.nome}?` : `Desligar o complemento na Conta ${conta.nome}?`}
          texto={
            confirmando
              ? `São ${formatCents(preco ?? 0)} por mês na assinatura ${conta.revenda ? `da Revenda ${conta.revenda}` : 'da Conta'}. Na próxima fatura entra o valor proporcional aos dias que faltam deste mês.`
              : 'O valor sai da próxima fatura, sem crédito. Os agentes funcionam até o fim do mês já pago.'
          }
          botao={confirmando ? 'Ligar e cobrar' : 'Desligar'}
          ocupado={mudarComplemento.isPending}
          fechar={() => setConfirmando(null)}
          confirmar={() => mudarComplemento.mutate({ conta: conta.id, ligar: confirmando }, { onSuccess: () => setConfirmando(null) })}
        />
      )}
      {conta.lojas.length === 0 ? (
        <p className="text-sm text-muted-foreground">Esta Conta ainda não tem Loja.</p>
      ) : (
        <ul className="grid gap-3 lg:grid-cols-2">
          {conta.lojas.map((l) => (
            <LinhaDaLoja key={l.id} loja={l} />
          ))}
        </ul>
      )}
    </div>
  );
}

function QuadroDasContas({ contas, preco }: { contas: ContaDaIa[]; preco: number | null }) {
  const [busca, setBusca] = useState('');
  const termo = normalizeForSearch(busca);
  const mostradas = termo
    ? contas.filter((c) => [c.nome, ...c.lojas.map((l) => l.nome)].some((n) => normalizeForSearch(n ?? '').includes(termo)))
    : contas;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-1.5">
          <CardTitle className="text-base">Contas e Lojas</CardTitle>
          <DicaDoCampo
            rotulo="Contas e Lojas"
            texto="Para um agente ligar, a Conta precisa do complemento, e a Loja precisa estar liberada e ter um limite de gasto."
          />
        </div>
        <CardDescription>
          "Repassar" põe o gasto com a IA na fatura seguinte do cliente, numa linha separada. "Absorver" deixa o gasto com o ConvoFlow. Loja liberada passa a ver a tela Agentes de IA.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Input aria-label="Buscar Conta ou Loja" placeholder="Buscar Conta ou Loja" value={busca} onChange={(e) => setBusca(e.target.value)} className="md:w-96" />
        {mostradas.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma Conta encontrada.</p>
        ) : (
          mostradas.map((c) => <CartaoDaConta key={c.id} conta={c} preco={preco} />)
        )}
      </CardContent>
    </Card>
  );
}

// ------------------------------------------------------- o gasto do mês

const COLUNAS: ResponsiveColumn<GastoDaLoja>[] = [
  { key: 'loja', header: 'Loja', card: 'title', cellClassName: 'font-medium', cell: (g) => g.loja ?? 'Loja apagada' },
  { key: 'conta', header: 'Conta', card: 'subtitle', cell: (g) => g.conta ?? '' },
  { key: 'gasto', header: 'Quem paga', card: 'badge', cell: (g) => (g.gasto === 'repassar' ? 'Cliente' : 'ConvoFlow') },
  { key: 'chamadas', header: 'Chamadas à IA', cell: (g) => Number(g.chamadas).toLocaleString('pt-BR') },
  { key: 'tokens', header: 'Tokens lidos e escritos', hideBelow: 'lg', cell: (g) => `${Number(g.tokens_entrada).toLocaleString('pt-BR')} e ${Number(g.tokens_saida).toLocaleString('pt-BR')}` },
  { key: 'custo', header: 'Gasto estimado', cell: (g) => formatCents(Number(g.custo_centavos)) },
  { key: 'cobranca', header: 'Na fatura', cell: (g) => textoDaCobranca(g.cobranca, g.cobranca_motivo) },
];

function QuadroDoGasto() {
  const meses = useMemo(() => ultimosMeses(new Date()), []);
  const [mes, setMes] = useState(meses[0]?.valor ?? '');
  const { data: gastos = [], isLoading, isError } = useGastosDaIa(mes);
  const soma = (quem: Gasto) => gastos.filter((g) => g.gasto === quem).reduce((t, g) => t + Number(g.custo_centavos), 0);

  return (
    <Card data-testid="quadro-do-gasto">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="text-base">Gasto por mês</CardTitle>
          <Select value={mes} onValueChange={setMes}>
            <SelectTrigger className="w-56" aria-label="Mês do gasto">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {meses.map((m) => (
                <SelectItem key={m.valor} value={m.valor}>
                  {m.rotulo}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <CardDescription>
          Estimativa pelo preço de cada modelo e pela cotação do dólar no dia. Conversas de teste e estudos das conversas da equipe entram na conta. O que é para repassar vai para a fatura quando o mês acaba.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-md border p-3">
            <p className="text-sm text-muted-foreground">Para repassar aos clientes</p>
            <p className="text-lg font-semibold">{formatCents(soma('repassar'))}</p>
          </div>
          <div className="rounded-md border p-3">
            <p className="text-sm text-muted-foreground">Absorvido pelo ConvoFlow</p>
            <p className="text-lg font-semibold">{formatCents(soma('absorver'))}</p>
          </div>
        </div>
        <ResponsiveTable
          ariaLabel="Gasto com a IA por Loja"
          rows={gastos}
          rowKey={(g) => `${g.loja_id}:${g.gasto}`}
          columns={COLUNAS}
          loading={isLoading}
          error={isError ? 'Não foi possível carregar o gasto. Recarregue a página.' : undefined}
          empty="Nenhum gasto com a IA neste mês."
        />
      </CardContent>
    </Card>
  );
}

export default function AgentesIaAdminPage() {
  const ajustes = useAjustesDaIa();
  const chave = useChaveDaIa();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Ajustes de IA"
        helpKey="page:admin-ai-agents"
        description="A IA dos Agentes de IA: o modelo, o que cada Conta e cada Loja pode, e quanto está custando."
        breadcrumbs={[
          { label: 'Dashboard', href: '/dashboard' },
          { label: 'Administração', href: '/dashboard/admin' },
          { label: 'Ajustes de IA' },
        ]}
      />
      {ajustes.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-56 w-full rounded-md" />
          <Skeleton className="h-56 w-full rounded-md" />
        </div>
      ) : !ajustes.data ? (
        <ErroAoCarregar
          oQue="os ajustes de IA"
          tentando={ajustes.isFetching}
          onTentarDeNovo={() => void ajustes.refetch()}
        />
      ) : (
        <>
          {/* Erro ao perguntar pela chave: mostra como "ainda não sei", com Ligar travado. */}
          <QuadroDaIa plataforma={ajustes.data.plataforma} chave={chave.data} />
          <QuadroDasContas contas={ajustes.data.contas} preco={ajustes.data.plataforma.preco_no_stripe ? ajustes.data.plataforma.preco_mensal_centavos : null} />
          <QuadroDoGasto />
        </>
      )}
    </div>
  );
}
