import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { trocarDeVersaoNaMudancaDeTela } from '@/lib/pwa/atualizacao';

/**
 * Troca para a versão nova do site quando a pessoa muda de tela (caminho), e
 * só então: nunca na primeira renderização nem quando só a busca muda
 * (?conversa=...). Ver src/lib/pwa/atualizacao.ts.
 */
export function TrocaDeVersao() {
  const { pathname } = useLocation();
  const anterior = useRef(pathname);
  useEffect(() => {
    if (anterior.current === pathname) return;
    anterior.current = pathname;
    trocarDeVersaoNaMudancaDeTela();
  }, [pathname]);
  return null;
}
