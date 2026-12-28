import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { definirTelaDoTitulo, nomeDaTelaDoCaminho } from '@/lib/pagina/tituloDaAba';

/** Põe o nome da tela no título da aba a cada troca de endereço (T22). */
export function TituloDaAba() {
  const { pathname } = useLocation();
  useEffect(() => {
    definirTelaDoTitulo(nomeDaTelaDoCaminho(pathname));
  }, [pathname]);
  return null;
}
