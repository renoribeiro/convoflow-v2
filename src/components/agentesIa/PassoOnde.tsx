/**
 * Passo 4, "Onde e quando": a Loja, os números, o horário e quando passar a
 * conversa para uma pessoa. Fase 1: fica salvo e não vale ainda (o agente não
 * liga). O banco confere que cada número é da Loja (gatilho ab_agentes_ia_confere).
 */
import { useEffect, useState } from 'react';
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
import {
  conferirOnde,
  DIAS_DA_SEMANA,
  lerHorario,
  lerPassagem,
  MODOS_DO_HORARIO,
  separarPalavras,
  type DadosOnde,
  type Erros,
  type Horario,
  type ModoDoHorario,
  type Passagem,
} from '@/lib/agentesIa/passos';

interface Props {
  agente: AgenteIa;
  nomeDaLoja: string;
  podeEditar: boolean;
  salvando: boolean;
  onSalvar: (dados: DadosOnde) => void;
}

export function PassoOnde({ agente, nomeDaLoja, podeEditar, salvando, onSalvar }: Props) {
  const { data: numeros = [], isLoading } = useNumerosDaLoja(agente.tenant_id);
  const [instancias, setInstancias] = useState<string[]>(agente.instancias ?? []);
  const [horario, setHorario] = useState<Horario>(lerHorario(agente.horario));
  const [passagem, setPassagem] = useState<Passagem>(lerPassagem(agente.passagem));
  const [palavras, setPalavras] = useState(lerPassagem(agente.passagem).palavras.join(', '));
  const [depois, setDepois] = useState(lerPassagem(agente.passagem).depoisDeMensagens?.toString() ?? '');
  const [erros, setErros] = useState<Erros>({});

  useEffect(() => {
    const p = lerPassagem(agente.passagem);
    setInstancias(agente.instancias ?? []);
    setHorario(lerHorario(agente.horario));
    setPassagem(p);
    setPalavras(p.palavras.join(', '));
    setDepois(p.depoisDeMensagens?.toString() ?? '');
  }, [agente.id, agente.instancias, agente.horario, agente.passagem]);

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
    });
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
          {MODOS_DO_HORARIO.map((m) => (
            <Label key={m.valor} htmlFor={`modo-${m.valor}`} className="flex cursor-pointer items-start gap-3 rounded-md border p-3 font-normal">
              <RadioGroupItem id={`modo-${m.valor}`} value={m.valor} className="mt-1" />
              <span>
                <span className="block font-medium">{m.rotulo}</span>
                <span className="block text-sm text-muted-foreground">{m.descricao}</span>
              </span>
            </Label>
          ))}
        </RadioGroup>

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

      <fieldset className="space-y-4">
        <legend className="text-sm font-medium">Quando passa a conversa para uma pessoa</legend>
        <p className="text-sm text-muted-foreground">
          Na dúvida ele sempre passa: é uma regra fixa. Aqui você acrescenta outros motivos.
        </p>

        <div className="flex items-center justify-between gap-3 rounded-md border p-3">
          <Label htmlFor="passa-pedido" className="font-normal">
            Quando o cliente pede para falar com uma pessoa
          </Label>
          <Switch
            id="passa-pedido"
            checked={passagem.clientePedePessoa}
            disabled={!podeEditar}
            onCheckedChange={(v) => setPassagem((p) => ({ ...p, clientePedePessoa: v }))}
          />
        </div>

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
            <DicaDoCampo rotulo="Depois de mensagens" texto="Deixe vazio para não ter limite. Com 10, a décima mensagem do cliente já vai para a equipe." />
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

      <p className="text-sm text-muted-foreground">Fica salvo, mas só começa a valer quando o agente for ligado.</p>

      {podeEditar && (
        <div className="flex justify-end">
          <Button onClick={salvar} disabled={salvando}>
            Salvar
          </Button>
        </div>
      )}
    </div>
  );
}
