import { useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card';
import { Mail, Lock, ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { Link } from 'react-router-dom';
import { MaintenanceLoginNotice } from '@/components/maintenance/MaintenanceLoginNotice';
import { SUPORTE_EMAIL } from '@/lib/billing/checkout';
import { PUBLIC_SIGNUP_ENABLED, SIGNUP_PATH } from '@/lib/signup/release';
import { Logo } from '@/components/marca/Logo';
import { TermosDaMarca } from '@/components/marca/TermosDaMarca';
import { useMarca } from '@/lib/marca/atual';
import { AVISO_SAIDA_SEM_REDE, SAIDA_SEM_REDE } from '@/lib/auth/sairDesteNavegador';
import { useVerificacaoHumana } from '@/components/auth/useVerificacaoHumana';
import { CodigoDoCelular, CODIGO_DO_CELULAR_TITULO } from '@/components/auth/CodigoDoCelular';
import { AvisoDeSessaoTerminada } from '@/components/auth/AvisoDeSessaoTerminada';
import { ACAO_ENTRAR, VERIFICACAO_ESPERANDO } from '@/lib/auth/verificacaoHumana';

export const Auth = () => {
  const marca = useMarca();
  const { login, session, segundoPasso } = useAuth();
  // "Não sou um robô" (S04): a resposta vai junto com a senha.
  const verificacao = useVerificacaoHumana(ACAO_ENTRAR);
  const [esperarVerificacao, setEsperarVerificacao] = useState(false);
  const [loginData, setLoginData] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  // Estado próprio do envio (achado 15): o isLoading do AuthContext também
  // vale enquanto a sessão é lida ao abrir a página, e o botão já nascia
  // "Entrando..." desativado, antes de a pessoa clicar.
  const [entrando, setEntrando] = useState(false);
  // "Sair" sem internet abre esta tela do zero com ?saida=sem-rede (AuthContext).
  const [busca] = useSearchParams();
  const saiuSemRede = busca.get('saida') === SAIDA_SEM_REDE;

  // Redirect if already authenticated
  if (session) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (verificacao.esperando) {
      setEsperarVerificacao(true);
      return;
    }
    setEsperarVerificacao(false);
    setEntrando(true);
    try {
      await login(loginData.email, loginData.password, verificacao.token);
    } catch (error) {
      // Error is handled in AuthContext with toast
    } finally {
      // A resposta do "não sou um robô" vale uma vez, deu certo ou não.
      verificacao.gastar();
      setEntrando(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-background to-muted flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md"
      >
        {/* No domínio de uma Revenda (F2), "Voltar ao início" leva ao site da
            própria Revenda; sem site cadastrado, o link some. Nunca à página
            de vendas do ConvoFlow. */}
        {marca.padrao ? (
          <div className="mb-6">
            <Link to="/" className="inline-flex items-center text-muted-foreground hover:text-foreground transition-colors">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Voltar ao início
            </Link>
          </div>
        ) : marca.site ? (
          <div className="mb-6">
            <a
              href={marca.site}
              rel="noopener noreferrer"
              className="inline-flex items-center text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Voltar ao início
            </a>
          </div>
        ) : null}

        {/* Avisa, nao bloqueia -- o superadmin precisa passar por aqui. */}
        <MaintenanceLoginNotice />

        <Card className="border-border/50 shadow-xl backdrop-blur-sm bg-card/95">
          <CardHeader className="text-center space-y-2">
            <div className="flex justify-center">
              <Logo variante="vertical" className="h-20 w-auto" />
            </div>
            {/* Título principal da página (T30), com a cara da descrição de antes. */}
            <h1 className="text-sm font-normal text-muted-foreground">
              {segundoPasso.pendente ? CODIGO_DO_CELULAR_TITULO : 'Entre na sua conta'}
            </h1>
          </CardHeader>
          <CardContent>
            {segundoPasso.pendente ? (
              <CodigoDoCelular />
            ) : (
            <>
            <AvisoDeSessaoTerminada />
            {saiuSemRede && (
              <div role="status" className="mb-4 rounded-md border border-info/30 bg-info/10 p-3 text-sm text-info">
                {AVISO_SAIDA_SEM_REDE}
              </div>
            )}
            <form onSubmit={handleLogin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="login-email">Email</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="login-email"
                        type="email"
                        placeholder="seu@email.com"
                        value={loginData.email}
                        onChange={(e) => setLoginData({ ...loginData, email: e.target.value })}
                        className="pl-10"
                        autoComplete="email"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="login-password">Senha</Label>
                      {/*
                        Até 2026-08-18 não havia recuperação nenhuma no produto:
                        quem esquecia a senha só voltava se um superadmin
                        mexesse no painel do Supabase. Este link é a porta.
                      */}
                      <Link
                        to="/definir-senha"
                        className="text-xs text-muted-foreground underline hover:text-foreground"
                      >
                        Esqueci minha senha
                      </Link>
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="••••••••"
                        value={loginData.password}
                        onChange={(e) => setLoginData({ ...loginData, password: e.target.value })}
                        className="pl-10 pr-10"
                        autoComplete="current-password"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground transition-colors"
                        aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                        data-alvo-expandido=""
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  {verificacao.elemento}
                  {esperarVerificacao && verificacao.esperando ? (
                    <p role="alert" className="text-xs text-center text-muted-foreground">
                      {VERIFICACAO_ESPERANDO}
                    </p>
                  ) : null}

                  <Button type="submit" className="w-full" disabled={entrando}>
                    {entrando ? "Entrando..." : "Entrar"}
                  </Button>
            </form>
            </>
            )}

            {/* Caminho para quem ainda não é cliente (achado 3, decisão D12):
                com o cadastro pelo site desligado, todo "Começar Agora" da
                página de vendas cai aqui, e a tela não tinha saída. O email
                é o único canal público de contato. */}
            {marca.padrao && (
            <p className="mt-6 text-center text-sm text-muted-foreground" data-testid="login-nao-cliente">
              Ainda não é cliente?{' '}
              {PUBLIC_SIGNUP_ENABLED ? (
                // Com o cadastro pelo site ligado, o caminho é o teste grátis.
                <Link
                  to={SIGNUP_PATH}
                  className="font-medium text-foreground underline underline-offset-2 hover:text-primary"
                >
                  Comece seu teste grátis
                </Link>
              ) : (
                <a
                  href={`mailto:${SUPORTE_EMAIL}?subject=${encodeURIComponent('Quero conhecer o ConvoFlow')}`}
                  className="font-medium text-foreground underline underline-offset-2 hover:text-primary"
                >
                  Fale com a gente
                </a>
              )}
            </p>
            )}
          </CardContent>
        </Card>

        {/* Cada link inteiro numa linha, e linha mais alta: no celular "de Uso"
            descia e ficava a 3 px de "Política de Privacidade" (item 7). */}
        {marca.padrao ? (
        <p className="text-center text-sm leading-7 text-muted-foreground mt-6">
          Ao continuar, você concorda com nossos{' '}
          <Link to="/terms-of-service" className="whitespace-nowrap underline hover:text-foreground">
            Termos de Uso
          </Link>{' '}
          e{' '}
          <Link to="/privacy-policy" className="whitespace-nowrap underline hover:text-foreground">
            Política de Privacidade
          </Link>
        </p>
        ) : (
          <TermosDaMarca inicio="Ao continuar" />
        )}
      </motion.div>
    </div>
  );
};