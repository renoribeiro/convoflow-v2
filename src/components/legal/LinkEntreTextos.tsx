import { useContext, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { caminhoEntreTextos, type TextoLegal } from '@/lib/legal/linksEntreTextos';
import { VersaoEscolhida } from './versaoEscolhida';

/**
 * Link de um texto legal para o outro (Termos ↔ Política). Quem lê uma versão
 * escolhida abre a mesma versão do outro texto; sem escolha, abre a em vigor.
 */
export function LinkEntreTextos({ para, children }: { para: TextoLegal; children: ReactNode }) {
  const versao = useContext(VersaoEscolhida);
  return (
    <Link to={caminhoEntreTextos(para, versao)} className="text-primary underline">
      {children}
    </Link>
  );
}
