/**
 * O segundo passo da entrada: o código de 6 dígitos do aplicativo do celular
 * (S02). Aparece em /auth e em /definir-senha quando a senha (ou o link do
 * email) já passou e a pessoa tem celular cadastrado em Configurações ›
 * Segurança. Ver src/lib/auth/segundoPasso.ts.
 */
import { comMarca } from '@/lib/marca/atual';
import { useState } from 'react';
import { AlertTriangle, Loader2, Smartphone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { useAuth } from '@/contexts/AuthContext';
import { limparCodigo } from '@/lib/auth/segundoPasso';

export const CODIGO_DO_CELULAR_TITULO = 'Digite o código do celular';

export const CODIGO_DO_CELULAR_EXPLICA =
  'Abra o aplicativo autenticador do seu celular (Google Authenticator, Microsoft Authenticator ou outro) e digite o código de 6 dígitos do ConvoFlow.';

export const CODIGO_DO_CELULAR_PERDIDO =
  'Perdeu o celular ou trocou de aparelho sem passar o aplicativo? Peça a quem administra a sua equipe para falar com o suporte do ConvoFlow (contato@convoflow.com.br): conferimos quem é você e removemos o celular antigo.';

export function CodigoDoCelular() {
  const { confirmarCodigo, logout } = useAuth();
  const [codigo, setCodigo] = useState('');
  const [conferindo, setConferindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const enviar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErro(null);
    setConferindo(true);
    try {
      const falha = await confirmarCodigo(codigo);
      if (falha) {
        setErro(falha);
        setCodigo('');
      }
      // Deu certo: o AuthContext mostra a sessão e a tela segue sozinha.
    } finally {
      setConferindo(false);
    }
  };

  return (
    <form onSubmit={enviar} className="space-y-4" data-testid="codigo-do-celular">
      <div className="flex items-start gap-3 rounded-md border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
        <Smartphone className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>{comMarca(CODIGO_DO_CELULAR_EXPLICA)}</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="codigo-do-celular">Código do aplicativo</Label>
        <Input
          id="codigo-do-celular"
          inputMode="numeric"
          autoComplete="one-time-code"
          // Sem maxLength: colado com espaço ("123 456") o navegador cortaria o último
          // dígito. limparCodigo já deixa só 6 algarismos.
          placeholder="000000"
          value={codigo}
          onChange={(ev) => setCodigo(limparCodigo(ev.target.value))}
          className="text-center text-lg tracking-[0.5em]"
          autoFocus
          required
        />
      </div>
      {erro ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{erro}</AlertDescription>
        </Alert>
      ) : null}
      <Button type="submit" className="w-full" disabled={conferindo}>
        {conferindo ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
        Confirmar
      </Button>
      <Button type="button" variant="ghost" className="w-full" onClick={() => void logout()}>
        Entrar com outra conta
      </Button>
      <p className="text-xs text-muted-foreground">{comMarca(CODIGO_DO_CELULAR_PERDIDO)}</p>
    </form>
  );
}
