/**
 * /confirmar-email (F7, Revenda): o clique num dos dois links da troca do
 * email do Gerente pedida pelo painel da Revenda. Rota PÚBLICA: quem clica
 * pode não estar logado (o email novo ainda não tem login).
 *
 * O link só vale com o clique em "Confirmar" (robô de email que abre o link
 * não gasta nada). Com os dois lados confirmados (email novo e Gerente de
 * hoje), o servidor troca o email de acesso e encerra as sessões abertas.
 * A marca é a do endereço, como no login (o link sai no domínio da Revenda).
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Logo } from '@/components/marca/Logo';
import { confirmarTrocaDeEmail, mensagemDoErroDoPainel } from '@/lib/revenda/painel';

const CODIGO = /^[A-Za-z0-9_-]{43}$/;

type Estado = 'esperando' | 'enviando' | 'falta_outro' | 'trocado' | 'erro';

export default function ConfirmarEmail() {
  // Lido uma vez: o código sai do endereço logo depois (não fica no histórico).
  const [codigo] = useState(() => {
    const c = new URLSearchParams(window.location.search).get('codigo') ?? '';
    if (c) window.history.replaceState(null, '', window.location.pathname);
    return c;
  });
  const [estado, setEstado] = useState<Estado>(CODIGO.test(codigo) ? 'esperando' : 'erro');
  const [erro, setErro] = useState<string>(CODIGO.test(codigo) ? '' : 'Este link não vale mais. Peça uma nova troca a quem cuida da sua Conta.');

  const confirmar = async () => {
    setEstado('enviando');
    try {
      setEstado(await confirmarTrocaDeEmail(codigo));
    } catch (e) {
      setErro(mensagemDoErroDoPainel(e));
      setEstado('erro');
    }
  };

  const titulo = estado === 'trocado' ? 'Email trocado'
    : estado === 'falta_outro' ? 'Confirmado'
    : estado === 'erro' ? 'Não deu para confirmar'
    : 'Confirmar a troca de email';
  const descricao = estado === 'trocado'
    ? 'Pronto: o email de acesso do Gerente agora é o novo. Entre com ele; se não souber a senha, use "Esqueci minha senha".'
    : estado === 'falta_outro'
      ? 'Sua confirmação foi registrada. A troca vale quando o outro email também confirmar.'
      : estado === 'erro'
        ? ''
        : 'Clique em Confirmar para registrar a sua confirmação.';

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-background to-muted p-4">
      <Card className="w-full max-w-md border-border/50 bg-card/95 shadow-xl">
        <CardHeader className="space-y-2 text-center">
          <div className="flex justify-center">
            <Logo variante="vertical" className="h-20 w-auto" />
          </div>
          <CardTitle className="text-xl">{titulo}</CardTitle>
          {descricao && <CardDescription>{descricao}</CardDescription>}
        </CardHeader>
        <CardContent className="space-y-4">
          {estado === 'erro' && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Link sem efeito</AlertTitle>
              <AlertDescription>{erro}</AlertDescription>
            </Alert>
          )}
          {(estado === 'esperando' || estado === 'enviando') && (
            <Button className="w-full" onClick={confirmar} disabled={estado === 'enviando'}>
              {estado === 'enviando' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Confirmar
            </Button>
          )}
          {(estado === 'trocado' || estado === 'falta_outro') && (
            <p className="flex items-center justify-center gap-2 text-sm text-success">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              {estado === 'trocado' ? 'Troca feita.' : 'Confirmação registrada.'}
            </p>
          )}
          <Button asChild variant="outline" className="w-full">
            <Link to="/auth">Ir para a tela de entrada</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
