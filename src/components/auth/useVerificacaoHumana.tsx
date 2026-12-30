/**
 * O "não sou um robô" das telas de entrada (S04, checkup 2026-12, item 3).
 *
 * Usado em: entrar com senha (/auth), "Esqueci minha senha" (/definir-senha) e
 * a troca de senha em Configurações › Segurança. Regras:
 *
 *   - Sem a chave do site (VITE_TURNSTILE_SITE_KEY), nada aparece e as telas
 *     funcionam como antes. É o caso do desenvolvimento local.
 *   - A tela espera a resposta antes de enviar, exceto quando a verificação
 *     falhou ou não carregou: aí envia mesmo assim, e quem decide é o
 *     Supabase. Com a proteção desligada lá, a pessoa entra; ligada, a tela
 *     mostra a frase de src/lib/auth/verificacaoHumana.ts.
 *   - Cada resposta vale uma vez: `gastar()` depois de cada tentativa.
 */
import { useCallback, useRef, useState } from 'react';
import { TurnstileWidget, type TurnstileHandle } from '@/components/signup/TurnstileWidget';
import { env } from '@/lib/env';
import { VERIFICACAO_NAO_CARREGOU } from '@/lib/auth/verificacaoHumana';

export interface VerificacaoHumana {
  /** A resposta do Turnstile, quando já há uma. */
  token: string | undefined;
  /** Ainda não há resposta, e a verificação não falhou: espere. */
  esperando: boolean;
  /** O widget e o aviso de falha, para pôr no formulário. null sem chave do site. */
  elemento: JSX.Element | null;
  /** Descarta a resposta usada e pede outra. */
  gastar: () => void;
}

export function useVerificacaoHumana(acao: string): VerificacaoHumana {
  const siteKey = env.get('TURNSTILE_SITE_KEY');
  const [token, setToken] = useState<string | null>(null);
  const [falhou, setFalhou] = useState(false);
  const widget = useRef<TurnstileHandle>(null);

  const aoToken = useCallback((t: string | null) => {
    setToken(t);
    if (t) setFalhou(false);
  }, []);

  const gastar = useCallback(() => {
    widget.current?.reset();
  }, []);

  const elemento = siteKey ? (
    <div className="space-y-2" data-testid="verificacao-humana">
      <TurnstileWidget
        ref={widget}
        siteKey={siteKey}
        action={acao}
        onToken={aoToken}
        onLoadError={() => setFalhou(true)}
        onError={() => setFalhou(true)}
      />
      {falhou ? (
        <p role="alert" className="text-xs text-destructive text-center">
          {VERIFICACAO_NAO_CARREGOU}
        </p>
      ) : null}
    </div>
  ) : null;

  return {
    token: token ?? undefined,
    esperando: !!siteKey && !token && !falhou,
    elemento,
    gastar,
  };
}
