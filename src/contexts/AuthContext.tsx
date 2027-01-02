
import { comMarca } from '@/lib/marca/atual';
import React, { createContext, useContext, useState, useEffect, ReactNode, useRef, useCallback } from 'react';
import { User, Session, Factor } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { clearActiveTenant } from '@/lib/activeTenant';
import { apagarCopiasDoServidor } from '@/lib/pwa/copiasDoServidor';
import { apagarSessaoDesteNavegador, ENDERECO_DEPOIS_DE_SAIR_SEM_REDE } from '@/lib/auth/sairDesteNavegador';
import { abrirPaginaDoZero } from '@/lib/pagina/recarregar';
import { loginErrorToast } from '@/lib/auth/loginErrorToast';
import { createLoginTracker } from '@/lib/auth/loginTracking';
import { logger } from '@/lib/logger';
import { CHAVE_DA_SESSAO } from '@/lib/auth/chaveDaSessao';
import { celularesConfirmados, conferirEmAlgumCelular, esperaOCodigo } from '@/lib/auth/segundoPasso';
import {
  descartarAvisoDeSessao,
  haviaSessaoGuardada,
  registrarSessaoTerminada,
  textosDaTela,
} from '@/lib/auth/sessaoTerminou';

/**
 * Lido uma vez, ao carregar o site, antes de o supabase-js conferir a sessão
 * guardada com o servidor (src/lib/auth/sessaoTerminou.ts).
 */
const SESSAO_GUARDADA_AO_ABRIR = haviaSessaoGuardada(CHAVE_DA_SESSAO);

interface SegundoPasso {
  /** A senha (ou o link) já passou e falta o código do celular. */
  pendente: boolean;
  /** Os celulares confirmados desta pessoa (vazio = entra só com a senha). */
  celulares: Factor[];
}

interface AuthContextType {
  /** null também enquanto o segundo passo está pendente: o site só abre depois do código. */
  user: User | null;
  session: Session | null;
  login: (email: string, password: string, captchaToken?: string) => Promise<void>;
  logout: () => Promise<void>;
  isLoading: boolean;
  segundoPasso: SegundoPasso;
  /** Confere o código do celular. Devolve a frase de erro, ou null quando deu certo. */
  confirmarCodigo: (codigo: string) => Promise<string | null>;
  /**
   * Configurações › Segurança entra de novo com a senha atual para trocar a
   * senha, e no meio do caminho a sessão volta ao nível 1. Enquanto a troca
   * corre, a tela do código não toma o site (a própria troca pede o código).
   */
  suspenderSegundoPasso: (suspenso: boolean) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

/**
 * Há sessão agora? Para consulta que só faz sentido com login (item 7 do
 * checkup 2026-12): logo depois do Sair, o perfil e a Loja ainda estão na
 * memória do TenantContext por um instante, e as consultas da tela saíam mais
 * uma vez sem login (o banco recusava com 42501). Esta resposta muda no mesmo
 * render em que a sessão some.
 *
 * Fora do AuthProvider (testes de componente) responde true: quem decide lá é
 * o próprio teste.
 */
export const useTemSessao = (): boolean => {
  const context = useContext(AuthContext);
  return context === undefined ? true : !!context.session;
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const previousUserId = useRef<string | null>(null);
  // "Sair" clicado aqui: o SIGNED_OUT que vem depois não é sessão terminada.
  const saidaPedida = useRef(false);
  const [segundoPassoSuspenso, setSegundoPassoSuspenso] = useState(false);

  // Registra cada ENTRADA (senha, link de convite, link de nova senha) uma
  // vez só por sessão — recarregar, voltar à aba e renovar o token não contam.
  // Ver src/lib/auth/loginTracking.ts.
  const [registrarEntrada] = useState(() =>
    createLoginTracker({
      invoke: async (accessToken) => {
        const { error } = await supabase.functions.invoke('track-login', {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (error) logger.warn('[AuthContext] track-login falhou', { message: error.message });
        return { error };
      },
      storage: (() => {
        try {
          return window.localStorage;
        } catch {
          return null;
        }
      })(),
    }),
  );

  useEffect(() => {
    // Set up auth state listener
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        // Sessão que terminou sem ninguém pedir, com a tela aberta: guarda o
        // que estava escrito ANTES de a tela sumir (sessaoTerminou.ts).
        if (event === 'SIGNED_OUT') {
          if (previousUserId.current && !saidaPedida.current) {
            registrarSessaoTerminada(textosDaTela());
          }
          saidaPedida.current = false;
        } else if (event === 'SIGNED_IN' && session) {
          descartarAvisoDeSessao();
        }
        registrarEntrada(event, session);
        const newUserId = session?.user?.id ?? null;

        // Limpa o cache do TanStack Query quando o usuário muda (login, logout,
        // troca de conta). Sem isso, dados do tenant anterior podem aparecer
        // no dashboard do novo usuário porque queries com queryKey customizado
        // não incluem tenant_id automaticamente.
        if (previousUserId.current !== newUserId) {
          // Saiu, a sessão venceu ou outra pessoa entrou: o que o navegador
          // guardou é da pessoa anterior (computador compartilhado). Abrir de
          // novo com a mesma sessão (nada → a mesma pessoa) não apaga.
          if (previousUserId.current) {
            void apagarCopiasDoServidor();
            clearActiveTenant();
          }
          queryClient.clear();
          previousUserId.current = newUserId;
        }

        setSession(session);
        // Preserva a MESMA referência de `user` quando é o mesmo usuário (ex.:
        // TOKEN_REFRESHED ao voltar o foco na janela). Sem isso, o TenantContext
        // (deps: [user]) recarregava a cada foco, remontando a página atual e
        // resetando estado local — como a aba ativa em Configurações.
        setUser((prev) => {
          const next = session?.user ?? null;
          if (prev?.id && next?.id && prev.id === next.id) return prev;
          return next;
        });
        setIsLoading(false);
      }
    );

    // Check for existing session
    supabase.auth.getSession().then(({ data: { session } }) => {
      // Site aberto sem sessão: nada guardado serve a ninguém (copiasDoServidor.ts).
      if (!session) void apagarCopiasDoServidor();
      // Havia sessão guardada e o servidor não a aceitou mais (7 dias sem uso,
      // 30 dias, senha trocada em outro aparelho, acesso suspenso).
      if (!session && SESSAO_GUARDADA_AO_ABRIR) registrarSessaoTerminada([]);
      previousUserId.current = session?.user?.id ?? null;
      setSession(session);
      setUser(session?.user ?? null);
      setIsLoading(false);
    });

    return () => subscription.unsubscribe();
  }, [queryClient, registrarEntrada]);



  const login = async (email: string, password: string, captchaToken?: string) => {
    setIsLoading(true);
    try {
      // Antes de entrar: nenhuma cópia de quem usou este navegador antes.
      await apagarCopiasDoServidor();
      // captchaToken: resposta do "não sou um robô" (verificacaoHumana.ts).
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
        ...(captchaToken ? { options: { captchaToken } } : {}),
      });

      if (error) {
        toast({
          ...loginErrorToast(error),
          variant: "destructive",
        });
        throw error;
      }

      // O registro da entrada (track-login) sai do onAuthStateChange, para
      // valer também para convite e nova senha — não daqui.

      // Com celular cadastrado, a entrada só termina com o código: a tela
      // de entrar mostra o campo dele, sem "Login realizado".
      if (esperaOCodigo(data?.session)) return;

      toast({
        title: "Login realizado com sucesso!",
        description: "Bem-vindo de volta.",
      });
    } catch (error) {
      console.error('Login error:', error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    setIsLoading(true);
    saidaPedida.current = true;
    let falha: unknown = null;
    try {
      const { error } = await supabase.auth.signOut();
      falha = error;
    } catch (error) {
      falha = error;
    }

    // A Conta ativa (impersonação do superadmin / Loja do gerente) fica no
    // localStorage e não pode sobreviver para o próximo usuário do navegador.
    clearActiveTenant();

    if (falha) {
      // Sem internet (ou servidor fora): sai ao menos deste navegador
      // (decisão do dono, 29/12/2026). Ver src/lib/auth/sairDesteNavegador.ts.
      logger.warn('[AuthContext] Sair falhou no servidor; saindo deste navegador', {
        message: falha instanceof Error ? falha.message : String(falha),
      });
      apagarSessaoDesteNavegador();
      queryClient.clear();
      await apagarCopiasDoServidor();
      abrirPaginaDoZero(ENDERECO_DEPOIS_DE_SAIR_SEM_REDE);
      return;
    }

    toast({ title: comMarca("Você saiu do ConvoFlow") });
    setIsLoading(false);
  };

  const confirmarCodigo = useCallback(
    (codigo: string) => conferirEmAlgumCelular(supabase.auth.mfa, celularesConfirmados(session), codigo),
    [session],
  );

  // Esperando o código: o resto do site não vê a sessão (segundoPasso.ts).
  const pendente = esperaOCodigo(session) && !segundoPassoSuspenso;
  const segundoPasso: SegundoPasso = { pendente, celulares: celularesConfirmados(session) };

  return (
    <AuthContext.Provider
      value={{
        user: pendente ? null : user,
        session: pendente ? null : session,
        login,
        logout,
        isLoading,
        segundoPasso,
        confirmarCodigo,
        suspenderSegundoPasso: setSegundoPassoSuspenso,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
