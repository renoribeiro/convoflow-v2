/**
 * Passo 2, "O que ele sabe": texto livre, perguntas e respostas, arquivos
 * (PDF, Word e texto) e o site da Loja. O texto do arquivo é lido no servidor
 * (agentes-ia-arquivos) e o original fica no depósito privado da Loja; o site,
 * pela função agentes-ia-site (SiteDoAgente.tsx).
 *
 * Limite: 200 páginas por agente (src/lib/agentesIa/limites.ts), com o
 * contador sempre à vista. O banco confere de novo (gatilho
 * ab_agentes_ia_conhecimento_confere), então o contador é só aviso.
 */
import { comMarca } from '@/lib/marca/atual';
import { useEffect, useRef, useState } from 'react';
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { falhouSemDado } from '@/lib/query/estadoDaLista';
import { FileText, Globe, MessageCircleQuestion, Paperclip, Trash2, Type } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { DicaDoCampo } from '@/components/shared/DicaDoCampo';
import { EmptyState } from '@/components/shared/EmptyState';
import { useConhecimentoDoAgente, useGravarConhecimento, useGravarSite, type ConhecimentoIa } from '@/hooks/useAgentesIa';
import { cabeNoAgente, PAGINAS_PARA_BUSCAR, PAGINAS_POR_AGENTE, paginasDe, TAMANHO_MAXIMO_DO_ARQUIVO_TEXTO, usoDoConhecimento } from '@/lib/agentesIa/limites';
import { ACEITA_NO_SELETOR, conferirAntesDeEnviar, ROTULO_DO_TIPO, type TipoDeArquivo } from '@/lib/agentesIa/extracao';
import { quantasPaginas } from '@/lib/agentesIa/siteDaLoja';
import { mudouSabe } from '@/lib/agentesIa/semSalvar';
import { SiteDoAgente } from './SiteDoAgente';

interface Props {
  agenteId: string;
  tenantId: string;
  /** O site do passo "Onde e quando". */
  site: string | null;
  podeEditar: boolean;
  /** Avisa o painel quando há texto escrito e não adicionado (C17). */
  onAlterado?: (mudou: boolean) => void;
}

const ICONE = { texto: Type, pergunta: MessageCircleQuestion, arquivo: FileText } as const;

const tamanhoDoItem = (letras: number) => {
  const p = paginasDe(letras);
  return p <= 1 ? 'até 1 página' : `cerca de ${p} páginas`;
};

function tituloDoItem(item: ConhecimentoIa): string {
  if (item.tipo === 'arquivo') {
    const tipo = item.arquivo_tipo ? ROTULO_DO_TIPO[item.arquivo_tipo as TipoDeArquivo] : 'Arquivo';
    return `${item.arquivo_nome ?? 'Arquivo'} (${tipo})`;
  }
  if (item.tipo === 'pergunta') return item.titulo ?? 'Pergunta';
  const primeira = (item.inicio ?? '').split('\n')[0] ?? '';
  return primeira.length > 80 ? `${primeira.slice(0, 80)}…` : primeira;
}

const dominioDaPagina = (url: string | null): string => {
  try {
    return new URL(url ?? '').hostname.replace(/^www\./, '');
  } catch {
    return 'da Loja';
  }
};

export function PassoSabe({ agenteId, tenantId, site, podeEditar, onAlterado }: Props) {
  const leitura = useConhecimentoDoAgente(agenteId);
  const { data: todos = [], isLoading } = leitura;
  const { adicionar, remover, enviarArquivo } = useGravarConhecimento(agenteId, tenantId);
  const { apagar: apagarSite } = useGravarSite(agenteId);
  // As páginas do site entram na lista como um item só.
  const doSite = todos.filter((i) => i.tipo === 'site');
  const itens = todos.filter((i) => i.tipo !== 'site');
  const nomeDoSite = `Site ${dominioDaPagina(doSite[0]?.pagina_url ?? null)}`;
  const usadas = todos.reduce((soma, i) => soma + (i.caracteres ?? 0), 0);
  const uso = usoDoConhecimento(usadas);

  const [texto, setTexto] = useState('');
  const [pergunta, setPergunta] = useState('');
  const [resposta, setResposta] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const seletor = useRef<HTMLInputElement>(null);
  const mudou = podeEditar && mudouSabe({ texto, pergunta, resposta });
  useEffect(() => {
    onAlterado?.(mudou);
  }, [mudou, onAlterado]);

  const conferirEspaco = (novas: number): boolean => {
    const r = cabeNoAgente(usadas, novas);
    setAviso(r.cabe ? null : r.mensagem);
    return r.cabe;
  };

  const addTexto = () => {
    const conteudo = texto.trim();
    if (!conteudo) return setAviso('Escreva o texto antes de adicionar.');
    if (!conferirEspaco(conteudo.length)) return;
    adicionar.mutate({ tipo: 'texto', titulo: null, conteudo }, { onSuccess: () => setTexto('') });
  };

  const addPergunta = () => {
    const p = pergunta.trim();
    const r = resposta.trim();
    if (!p || !r) return setAviso('Escreva a pergunta e a resposta.');
    if (!conferirEspaco(p.length + r.length)) return;
    adicionar.mutate(
      { tipo: 'pergunta', titulo: p, conteudo: r },
      {
        onSuccess: () => {
          setPergunta('');
          setResposta('');
        },
      },
    );
  };

  const escolherArquivo = (arquivo: File | undefined) => {
    if (seletor.current) seletor.current.value = '';
    if (!arquivo) return;
    const recusa = conferirAntesDeEnviar(arquivo.name, arquivo.size);
    if (recusa) return setAviso(recusa.mensagem);
    if (uso.cheio) return setAviso(`O agente já está cheio: são ${PAGINAS_POR_AGENTE} páginas por agente. Apague algo antes de enviar outro arquivo.`);
    setAviso(null);
    enviarArquivo.mutate(arquivo);
  };

  // Sem a lista, o contador diria "0 páginas" e deixaria passar do limite:
  // nem contador, nem lista, nem formulário de adicionar (lote E do checkup).
  if (falhouSemDado(leitura)) {
    return (
      <ErroAoCarregar
        compacto
        oQue="o que o agente já sabe"
        erro={leitura.error}
        tentando={leitura.isFetching}
        onTentarDeNovo={() => void leitura.refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2 rounded-md border p-4" data-testid="contador-de-paginas">
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="font-medium">{uso.texto}</span>
          <span className="text-muted-foreground">
            {uso.cheio ? 'Cheio' : uso.paginasLivres === 1 ? 'Sobra 1 página' : `Sobram ${uso.paginasLivres} páginas`}
          </span>
        </div>
        <Progress value={uso.porcentagem} aria-label={uso.texto} />
        <p className="text-xs text-muted-foreground">
          Uma página é cerca de 3 mil letras de texto. Imagens e tabelas desenhadas não contam: o agente só lê o texto.
          {uso.paginasUsadas > PAGINAS_PARA_BUSCAR && ' Como ele já sabe bastante, a cada pergunta ele procura e lê só as partes que falam do assunto.'}
        </p>
      </div>

      {podeEditar && (
        <Tabs defaultValue="texto">
          <TabsList className="flex h-auto flex-wrap">
            <TabsTrigger value="texto">Texto livre</TabsTrigger>
            <TabsTrigger value="pergunta">Pergunta e resposta</TabsTrigger>
            <TabsTrigger value="arquivo">Arquivo</TabsTrigger>
            <TabsTrigger value="site">Site</TabsTrigger>
          </TabsList>

          <TabsContent value="texto" className="space-y-2">
            <div className="flex items-center gap-1">
              <Label htmlFor="sabe-texto">O que o agente precisa saber</Label>
              <DicaDoCampo
                rotulo="Texto livre"
                texto="Escreva como explicaria para alguém novo na equipe: horário, endereço, serviços, preços e regras da Loja."
              />
            </div>
            <Textarea
              id="sabe-texto"
              rows={6}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Ex.: Abrimos de segunda a sábado, das 9h às 18h. Estacionamento grátis para clientes."
            />
            <div className="flex justify-end">
              <Button onClick={addTexto} disabled={adicionar.isPending}>
                Adicionar texto
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="pergunta" className="space-y-2">
            <Label htmlFor="sabe-pergunta">Pergunta do cliente</Label>
            <Input
              id="sabe-pergunta"
              value={pergunta}
              maxLength={300}
              onChange={(e) => setPergunta(e.target.value)}
              placeholder="Ex.: Vocês entregam no sábado?"
            />
            <Label htmlFor="sabe-resposta">Resposta da Loja</Label>
            <Textarea
              id="sabe-resposta"
              rows={4}
              value={resposta}
              onChange={(e) => setResposta(e.target.value)}
              placeholder="Ex.: Sim, das 9h às 13h, para pedidos feitos até sexta."
            />
            <div className="flex justify-end">
              <Button onClick={addPergunta} disabled={adicionar.isPending}>
                Adicionar pergunta
              </Button>
            </div>
          </TabsContent>

          <TabsContent value="arquivo" className="space-y-2">
            <p className="text-sm text-muted-foreground">
              PDF, Word (.docx) ou texto (.txt), até {TAMANHO_MAXIMO_DO_ARQUIVO_TEXTO}. {comMarca('O ConvoFlow')} lê o texto do arquivo e guarda o
              original só para a sua Loja. PDF escaneado (foto da página) não tem texto para ler.
            </p>
            <input
              ref={seletor}
              type="file"
              accept={ACEITA_NO_SELETOR}
              className="sr-only"
              id="sabe-arquivo"
              aria-label="Escolher arquivo"
              onChange={(e) => escolherArquivo(e.target.files?.[0])}
            />
            <Button variant="outline" onClick={() => seletor.current?.click()} disabled={enviarArquivo.isPending}>
              <Paperclip className="mr-2 h-4 w-4" aria-hidden="true" />
              {enviarArquivo.isPending ? 'Lendo o arquivo…' : 'Escolher arquivo'}
            </Button>
          </TabsContent>

          <TabsContent value="site">
            <SiteDoAgente agenteId={agenteId} site={site} />
          </TabsContent>
        </Tabs>
      )}

      {aviso && (
        <p className="rounded-md border border-warning/40 bg-warning/15 p-3 text-sm" role="alert">
          {aviso}
        </p>
      )}

      <div className="space-y-2">
        <h3 className="text-sm font-medium">O que ele já sabe</h3>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : todos.length === 0 ? (
          <EmptyState
            compacto
            icon={<FileText className="h-6 w-6" aria-hidden="true" />}
            title="Nada ainda"
            description={podeEditar ? 'Adicione um texto, uma pergunta, um arquivo ou o site da Loja acima.' : 'O Gestor da Loja ainda não ensinou nada a este agente.'}
          />
        ) : (
          <ul className="divide-y rounded-md border">
            {doSite.length > 0 && (
              <li className="flex items-start gap-3 p-3">
                <Globe className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-sm font-medium">{nomeDoSite}</p>
                  <p className="text-xs text-muted-foreground">
                    {quantasPaginas(doSite.length)} do site, {tamanhoDoItem(doSite.reduce((s, i) => s + (i.caracteres ?? 0), 0))} de texto
                  </p>
                </div>
                {podeEditar && (
                  <Button variant="ghost" size="icon" aria-label={`Remover ${nomeDoSite}`} disabled={apagarSite.isPending} onClick={() => apagarSite.mutate()}>
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                )}
              </li>
            )}
            {itens.map((item) => {
              const Icone = ICONE[item.tipo as keyof typeof ICONE] ?? FileText;
              return (
                <li key={item.id} className="flex items-start gap-3 p-3">
                  <Icone className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-sm font-medium">{tituloDoItem(item)}</p>
                    {item.tipo === 'pergunta' && <p className="line-clamp-2 text-sm text-muted-foreground">{item.inicio}</p>}
                    <p className="text-xs text-muted-foreground">{tamanhoDoItem(item.caracteres ?? 0)}</p>
                  </div>
                  {podeEditar && (
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Remover ${tituloDoItem(item)}`}
                      disabled={remover.isPending}
                      onClick={() => remover.mutate({ id: item.id, tipo: item.tipo })}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
