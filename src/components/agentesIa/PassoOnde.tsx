/**
 * Passo 4, "Onde e quando": a Loja, os números, o horário e quando passar a
 * conversa para uma pessoa. Vale na hora se o agente estiver ligado. O banco confere que cada número é da Loja (gatilho ab_agentes_ia_confere).
 */
import { useEffect, useState } from 'react';
import { ErroAoCarregar } from '@/components/shared/ErroAoCarregar';
import { falhouSemDado } from '@/lib/query/estadoDaLista';
import { Store } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { DicaDoCampo } from '@/components/shared/DicaDoCampo';
import { useNumerosDaLoja, type AgenteIa } from '@/hooks/useAgentesIa';
import { mudouOnde } from '@/lib/agentesIa/semSalvar';
import {
  AVISO_SEM_HORARIO_DA_LOJA,
  conferirOnde,
  DIAS_DA_SEMANA,
  lerHorario,
  lerPassagem,
  MODOS_DO_HORARIO,
  OPCOES_DE_CONTATOS,
  PASSA_SEMPRE,
  SEM_HORARIO_DA_LOJA,
  separarPalavras,
  usaHorarioDaLoja,
  type DadosOnde,
  type Erros,
  type Horario,
  type ModoDoHorario,
  type Passagem,
  type QuaisContatos,
} from '@/lib/agentesIa/passos';

interface Props {
  agente: AgenteIa;
  nomeDaLoja: string;
  /** A Loja já salvou o horário em Configurações › Horário? */
  horarioDaLojaSalvo: boolean;
  podeEditar: boolean;
  salvando: boolean;
  onSalvar: (dados: DadosOnde) => void;
  /** Avisa o painel quando há mudança não salva (C17). */
  onAlterado?: (mudou: boolean) => void;
}

export function PassoOnde({ agente, nomeDaLoja, horarioDaLojaSalvo, podeEditar, salvando, onSalvar, onAlterado }: Props) {
  const leituraNumeros = useNumerosDaLoja(agente.tenant_id);
  const { data: numeros = [], isLoading } = leituraNumeros;
  // Sem a lista de números a escolha não aparece: sem Salvar (lote E do checkup).
  const falhouNumeros = falhouSemDado(leituraNumeros);
  const [instancias, setInstancias] = useState<string[]>(agente.instancias ?? []);
  const [horario, setHorario] = useState<Horario>(lerHorario(agente.horario));
  const [passagem, setPassagem] = useState<Passagem>(lerPassagem(agente.passagem));
  const [palavras, setPalavras] = useState(lerPassagem(agente.passagem).palavras.join(', '));
  const [depois, setDepois] = useState(lerPassagem(agente.passagem).depoisDeMensagens?.toString() ?? '');
  const [contatos, setContatos] = useState<QuaisContatos>(agente.contatos === 'novos' ? 'novos' : 'todos');
  const [site, setSite] = useState(agente.site ?? '');
  const [modoSugestao, setModoSugestao] = useState(agente.modo_sugestao !== false);
  const [erros, setErros] = useState<Erros>({});

  useEffect(() => {
    const p = lerPassagem(agente.passagem);
    setInstancias(agente.instancias ?? []);
    setHorario(lerHorario(agente.horario));
    setPassagem(p);
    setPalavras(p.palavras.join(', '));
    setDepois(p.depoisDeMensagens?.toString() ?? '');
    setContatos(agente.contatos === 'novos' ? 'novos' : 'todos');
    setSite(agente.site ?? '');
    setModoSugestao(agente.modo_sugestao !== false);
  }, [agente.id, agente.instancias, agente.horario, agente.passagem, agente.contatos, agente.site, agente.modo_sugestao]);

  const mudou = podeEditar && mudouOnde(agente, { instancias, horario, passagem, palavras, depois, contatos, site, modoSugestao });
  useEffect(() => {
    onAlterado?.(mudou);
  }, [mudou, onAlterado]);

  const alternarNumero = (id: string, marcado: boolean) =>
    setInstancias((atual) => (marcado ? [...new Set([...atual, id])] : atual.filter((x) => x !== id)));

  const alternarDia = (dia: number) =>
    setHorario((h) => ({ ...h, dias: h.dias.includes(dia) ? h.dias.filter((d) => d !== dia) : [...h.dias, dia] }));

  const salvar = () => {
    const n = depois.trim() === '' ? null : Number(depois);
    const r = conferirOnde({
      instancias,
      horario,
      passagem: { ...passagem, palavras: separarPalavras(palavras), depoisDeMensagens: n },
      contatos,
      site: site.trim() || null,
      modoSugestao,
    }, { horarioSalvo: horarioDaLojaSalvo, modoSalvo: lerHorario(agente.horario).modo });
    if (!r.ok) {
      setErros(r.erros);
      return;
    }
    setErros({});
    onSalvar(r.dados);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 rounded-md border p-3 text-sm">
        <Store className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
        <span>
          Loja: <span className="font-medium">{nomeDaLoja}</span>
        </span>
      </div>

      <div className="flex items-start justify-between gap-3 rounded-md border p-3">
        <div className="space-y-1">
          <div className="flex items-center gap-1">
            <Label htmlFor="modo-sugestao">Modo sugestão</Label>
            <DicaDoCampo
              rotulo="Modo sugestão"
              texto="Ligado: o agente escreve e a equipe confere antes de enviar. Desligado: ele responde o cliente sozinho."
            />
          </div>
          <p className="text-sm text-muted-foreground">
            {modoSugestao
              ? 'O agente escreve a resposta em Conversas e a equipe envia com um clique.'
              : 'O agente responde o cliente sozinho, sem ninguém conferir antes.'}
          </p>
        </div>
        <Switch id="modo-sugestao" checked={modoSugestao} disabled={!podeEditar} onCheckedChange={setModoSugestao} />
      </div>

      <section className="space-y-2" aria-labelledby="titulo-numeros">
        <div className="flex items-center gap-1">
          <h3 id="titulo-numeros" className="text-sm font-medium">
            Números em que ele responde
          </h3>
          <DicaDoCampo
            rotulo="Números"
            texto="O agente só vai responder nos números marcados. Sem número marcado ele não responde em lugar nenhum."
          />
        </div>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando os números…</p>
        ) : falhouNumeros ? (
          <ErroAoCarregar
            compacto
            oQue="os números da Loja"
            erro={leituraNumeros.error}
            tentando={leituraNumeros.isFetching}
            onTentarDeNovo={() => void leituraNumeros.refetch()}
          />
        ) : numeros.length === 0 ? (
          <p className="text-sm text-muted-foreground">Esta Loja ainda não tem número conectado. Conecte em Números de WhatsApp.</p>
        ) : (
          <div className="grid gap-2 md:grid-cols-2">
            {numeros.map((n) => (
              <Label key={n.id} htmlFor={`numero-${n.id}`} className="flex cursor-pointer items-center gap-3 rounded-md border p-3 font-normal">
                <Checkbox
                  id={`numero-${n.id}`}
                  checked={instancias.includes(n.id)}
                  disabled={!podeEditar}
                  onCheckedChange={(v) => alternarNumero(n.id, v === true)}
                />
                <span className="min-w-0">
                  <span className="block truncate font-medium">{n.name}</span>
                  {n.phone_number && <span className="block text-sm text-muted-foreground">{n.phone_number}</span>}
                </span>
              </Label>
            ))}
          </div>
        )}
      </section>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Quando ele responde</legend>
        <RadioGroup
          value={horario.modo}
          onValueChange={(v) => setHorario((h) => ({ ...h, modo: v as ModoDoHorario }))}
          disabled={!podeEditar}
          aria-label="Quando o agente responde"
          className="space-y-2"
        >
          {MODOS_DO_HORARIO.map((m) => {
            // Sem horário salvo na Loja, o modo que depende dele fica travado,
            // a menos que o agente já esteja nele (aí só avisa).
            const travado = !horarioDaLojaSalvo && usaHorarioDaLoja(m.valor) && lerHorario(agente.horario).modo !== m.valor;
            return (
              <Label
                key={m.valor}
                htmlFor={`modo-${m.valor}`}
                className={`flex items-start gap-3 rounded-md border p-3 font-normal ${travado ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
              >
                <RadioGroupItem id={`modo-${m.valor}`} value={m.valor} className="mt-1" disabled={travado} />
                <span>
                  <span className="block font-medium">{m.rotulo}</span>
                  <span className="block text-sm text-muted-foreground">{m.descricao}</span>
                  {travado && <span className="block text-sm text-muted-foreground">{SEM_HORARIO_DA_LOJA}</span>}
                </span>
              </Label>
            );
          })}
        </RadioGroup>
        {erros['horario.modo'] && <p className="text-sm text-destructive">{erros['horario.modo']}</p>}
        {!horarioDaLojaSalvo && usaHorarioDaLoja(horario.modo) && (
          <p className="rounded-md border border-warning/40 bg-warning/15 p-3 text-sm" role="alert" data-testid="aviso-sem-horario-da-loja">
            {AVISO_SEM_HORARIO_DA_LOJA}
          </p>
        )}

        {horario.modo === 'personalizado' && (
          <div className="space-y-3 rounded-md border p-3">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Dias da semana">
              {DIAS_DA_SEMANA.map((d) => (
                <Button
                  key={d.valor}
                  type="button"
                  size="sm"
                  variant={horario.dias.includes(d.valor) ? 'default' : 'outline'}
                  aria-pressed={horario.dias.includes(d.valor)}
                  aria-label={d.nome}
                  disabled={!podeEditar}
                  onClick={() => alternarDia(d.valor)}
                >
                  {d.curto}
                </Button>
              ))}
            </div>
            {erros['horario.dias'] && <p className="text-sm text-destructive">{erros['horario.dias']}</p>}
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <Label htmlFor="horario-inicio">Das</Label>
                <Input
                  id="horario-inicio"
                  type="time"
                  value={horario.inicio}
                  disabled={!podeEditar}
                  onChange={(e) => setHorario((h) => ({ ...h, inicio: e.target.value }))}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="horario-fim">Até</Label>
                <Input
                  id="horario-fim"
                  type="time"
                  value={horario.fim}
                  disabled={!podeEditar}
                  onChange={(e) => setHorario((h) => ({ ...h, fim: e.target.value }))}
                />
              </div>
            </div>
            {(erros['horario.inicio'] || erros['horario.fim']) && (
              <p className="text-sm text-destructive">{erros['horario.inicio'] ?? erros['horario.fim']}</p>
            )}
          </div>
        )}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Para quem ele responde</legend>
        <RadioGroup
          value={contatos}
          onValueChange={(v) => setContatos(v as QuaisContatos)}
          disabled={!podeEditar}
          aria-label="Para quem o agente responde"
          className="grid gap-2 md:grid-cols-2"
        >
          {OPCOES_DE_CONTATOS.map((o) => (
            <Label key={o.valor} htmlFor={`contatos-${o.valor}`} className="flex cursor-pointer items-start gap-3 rounded-md border p-3 font-normal">
              <RadioGroupItem id={`contatos-${o.valor}`} value={o.valor} className="mt-1" />
              <span>
                <span className="block font-medium">{o.rotulo}</span>
                <span className="block text-sm text-muted-foreground">{o.descricao}</span>
              </span>
            </Label>
          ))}
        </RadioGroup>
      </fieldset>

      <div className="space-y-1">
        <div className="flex items-center gap-1">
          <Label htmlFor="site-da-loja">Site da Loja (opcional)</Label>
          <DicaDoCampo
            rotulo="Site da Loja"
            texto="O agente só pode mandar links deste site. Com outro link, ou sem site aqui, a conversa vai para a equipe."
          />
        </div>
        <Input
          id="site-da-loja"
          value={site}
          disabled={!podeEditar}
          onChange={(e) => setSite(e.target.value)}
          placeholder="exemplo.com.br"
          className="md:w-96"
        />
        {erros.site && <p className="text-sm text-destructive">{erros.site}</p>}
      </div>

      <fieldset className="space-y-4">
        <legend className="text-sm font-medium">Quando passa a conversa para uma pessoa</legend>
        <div className="rounded-md border p-3 text-sm">
          <p className="font-medium">Ele sempre passa quando:</p>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
            {PASSA_SEMPRE.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-muted-foreground">Aqui você acrescenta outros motivos.</p>

        <div className="space-y-1">
          <div className="flex items-center gap-1">
            <Label htmlFor="passa-palavras">Quando o cliente escreve uma destas palavras</Label>
            <DicaDoCampo rotulo="Palavras" texto="Separe com vírgula. Ex.: troca, devolução, reclamação. Até 20 palavras." />
          </div>
          <Input
            id="passa-palavras"
            value={palavras}
            disabled={!podeEditar}
            onChange={(e) => setPalavras(e.target.value)}
            placeholder="troca, devolução, reclamação"
          />
          {erros['passagem.palavras'] && <p className="text-sm text-destructive">{erros['passagem.palavras']}</p>}
        </div>

        <div className="space-y-1">
          <div className="flex items-center gap-1">
            <Label htmlFor="passa-depois">Depois de quantas mensagens do cliente (opcional)</Label>
            <DicaDoCampo rotulo="Depois de mensagens" texto="Vazio vale a regra das 15 respostas. Com 10, a décima mensagem do cliente já vai para a equipe." />
          </div>
          <Input
            id="passa-depois"
            type="number"
            inputMode="numeric"
            min={1}
            max={50}
            className="w-32"
            value={depois}
            disabled={!podeEditar}
            onChange={(e) => setDepois(e.target.value)}
          />
          {erros['passagem.depoisDeMensagens'] && <p className="text-sm text-destructive">{erros['passagem.depoisDeMensagens']}</p>}
        </div>

        <div className="space-y-1">
          <Label htmlFor="passa-mensagem">Mensagem que o cliente recebe ao passar</Label>
          <Textarea
            id="passa-mensagem"
            rows={2}
            maxLength={300}
            value={passagem.mensagem}
            disabled={!podeEditar}
            onChange={(e) => setPassagem((p) => ({ ...p, mensagem: e.target.value }))}
          />
          {erros['passagem.mensagem'] && <p className="text-sm text-destructive">{erros['passagem.mensagem']}</p>}
        </div>
      </fieldset>

      <p className="text-sm text-muted-foreground">
        {agente.ligado ? 'O agente está ligado: o que você salvar vale na hora.' : 'Fica salvo, mas só começa a valer quando o agente for ligado.'}
      </p>

      {podeEditar && !falhouNumeros && (
        <div className="flex justify-end">
          <Button onClick={salvar} disabled={salvando}>
            Salvar
          </Button>
        </div>
      )}
    </div>
  );
}
