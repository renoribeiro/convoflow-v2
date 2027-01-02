/**
 * Na tela de entrar: por que a sessão terminou e o que a pessoa estava
 * escrevendo (S09). Ver src/lib/auth/sessaoTerminou.ts.
 */
import { comMarca } from '@/lib/marca/atual';
import { useState } from 'react';
import { Check, Copy, Info } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  descartarAvisoDeSessao,
  SESSAO_TERMINOU_MOTIVO,
  SESSAO_TERMINOU_TEXTOS,
  SESSAO_TERMINOU_TITULO,
  useAvisoDeSessaoTerminada,
} from '@/lib/auth/sessaoTerminou';

export function AvisoDeSessaoTerminada() {
  const aviso = useAvisoDeSessaoTerminada();
  const [copiado, setCopiado] = useState<number | null>(null);

  if (!aviso) return null;

  const copiar = async (indice: number, texto: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(indice);
    } catch {
      // Sem permissão de copiar: o texto continua na tela para selecionar.
      setCopiado(null);
    }
  };

  return (
    <div
      role="status"
      data-testid="sessao-terminou"
      className="mb-4 space-y-3 rounded-md border border-info/30 bg-info/10 p-3 text-sm text-info"
    >
      <div className="flex items-start gap-2">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-medium">{SESSAO_TERMINOU_TITULO}</p>
          <p>{comMarca(SESSAO_TERMINOU_MOTIVO)}</p>
        </div>
      </div>
      {aviso.textos.length > 0 ? (
        <div className="space-y-2" data-nao-guardar="">
          <p>{SESSAO_TERMINOU_TEXTOS}</p>
          {aviso.textos.map((t, i) => (
            <div key={i} className="space-y-1 rounded border border-border bg-background p-2 text-foreground">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-muted-foreground">{t.rotulo}</span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void copiar(i, t.texto)}
                  aria-label={`Copiar: ${t.rotulo}`}
                >
                  {copiado === i ? <Check className="mr-1 h-3 w-3" /> : <Copy className="mr-1 h-3 w-3" />}
                  {copiado === i ? 'Copiado' : 'Copiar'}
                </Button>
              </div>
              <p className="whitespace-pre-wrap break-words text-sm">{t.texto}</p>
            </div>
          ))}
        </div>
      ) : null}
      <Button type="button" size="sm" variant="ghost" onClick={descartarAvisoDeSessao}>
        Fechar aviso
      </Button>
    </div>
  );
}
