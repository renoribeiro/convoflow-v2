/**
 * A aba "Site" do passo "O que ele sabe": a Loja escreve o endereço e o
 * ConvoFlow lê o site uma vez, só aquele endereço, até 50 páginas. Ler de novo
 * é outro clique: nada roda sozinho. O contador anda enquanto lê.
 */
import { comMarca } from '@/lib/marca/atual';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Progress } from '@/components/ui/progress';
import { DicaDoCampo } from '@/components/shared/DicaDoCampo';
import { useGravarSite, useSiteDoAgente } from '@/hooks/useAgentesIa';
import { PAGINAS_DO_SITE } from '@/lib/agentesIa/limites';
import { lerSite, siteSchema } from '@/lib/agentesIa/passos';
import { situacaoDoSite } from '@/lib/agentesIa/siteDaLoja';

interface Props {
  agenteId: string;
  /** O site do passo "Onde e quando", para já vir escrito. */
  site: string | null;
}

export function SiteDoAgente({ agenteId, site }: Props) {
  const { data: linha } = useSiteDoAgente(agenteId);
  const { ler } = useGravarSite(agenteId);
  const [endereco, setEndereco] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const salvo = linha?.endereco ?? site ?? '';

  useEffect(() => {
    setEndereco(salvo);
    setErro(null);
  }, [agenteId, salvo]);

  const situacao = situacaoDoSite(linha, Date.now());
  const ocupado = ler.isPending || situacao.lendo;

  const comecar = () => {
    const limpo = lerSite(endereco);
    const r = siteSchema.safeParse(limpo);
    if (!limpo || !r.success) {
      setErro('Escreva só o endereço do site, como exemplo.com.br.');
      return;
    }
    setErro(null);
    ler.mutate(limpo);
  };

  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <div className="flex items-center gap-1">
          <Label htmlFor="sabe-site">Endereço do site</Label>
          <DicaDoCampo
            rotulo="Endereço do site"
            texto="O ConvoFlow lê só este endereço, uma vez. Links para outros sites ficam de fora. Mudou o site? Clique em Ler de novo."
          />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            id="sabe-site"
            value={endereco}
            maxLength={200}
            inputMode="url"
            autoCapitalize="none"
            autoCorrect="off"
            disabled={ocupado}
            onChange={(e) => setEndereco(e.target.value)}
            placeholder="Ex.: lojaexemplo.com.br"
            aria-invalid={!!erro}
            aria-describedby={erro ? 'sabe-site-erro' : undefined}
          />
          <Button onClick={comecar} disabled={ocupado} className="shrink-0">
            {ocupado ? 'Lendo o site…' : linha ? 'Ler de novo' : 'Ler o site'}
          </Button>
        </div>
        {erro && (
          <p id="sabe-site-erro" className="text-sm text-destructive">
            {erro}
          </p>
        )}
      </div>

      {linha ? (
        <div className="space-y-2 rounded-md border p-3" data-testid="contador-do-site" aria-live="polite">
          <p className="text-sm font-medium">{situacao.contador}</p>
          <Progress value={situacao.porcentagem} aria-label={situacao.contador} />
          {situacao.lendo && <p className="text-xs text-muted-foreground">Pode levar até 2 minutos. Você pode fechar o painel: a leitura continua.</p>}
          {situacao.aviso && <p className={`text-sm ${situacao.falhou ? 'text-destructive' : 'text-muted-foreground'}`}>{situacao.aviso}</p>}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          {comMarca('O ConvoFlow')} lê o texto de até {PAGINAS_DO_SITE} páginas do site, começando pela inicial. Cada leitura nova troca a anterior.
        </p>
      )}
    </div>
  );
}
