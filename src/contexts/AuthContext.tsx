
import React, { createContext, useContext, useState, useEffect, ReactNode, useRef } from 'react';
import { User, Session } from '@supabase/supabase-js';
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

interface AuthContextType {
  user: User | null;
  session: Session | null;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const previousUserId = useRef<string | null>(null);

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
      previousUserId.current = session?.user?.id ?? null;
      setSession(session);
      setUser(session?.user ?? null);
      setIsLoading(false);
    });

    return () => subscription.unsubscribe();
  }, [queryClient, registrarEntrada]);



  const login = async (email: string, password: string) => {
    setIsLoading(true);
    try {
      // Antes de entrar: nenhuma cópia de quem usou este navegador antes.
      await apagarCopiasDoServidor();
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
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

    toast({ title: "Você saiu do ConvoFlow" });
    setIsLoading(false);
  };

  return (
    <AuthContext.Provider value={{ user, session, login, logout, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
};
