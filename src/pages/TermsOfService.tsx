import { PaginaLegal } from '@/components/legal/PaginaLegal';
import { TEXTOS_DOS_TERMOS } from '@/components/legal/textos';
import { CAMINHO_DOS_TERMOS } from '@/lib/legal/avisoDosTermos';
import { VERSOES_DOS_TERMOS } from '@/lib/legal/versions';

/**
 * Termos de Uso. O texto de cada versão mora em src/components/legal/textos/;
 * sem ?versao= a página abre a versão em vigor (src/lib/legal/versions.ts).
 */
export default function TermsOfService() {
  return (
    <PaginaLegal
      titulo="Termos de Uso"
      caminho={CAMINHO_DOS_TERMOS}
      versoes={VERSOES_DOS_TERMOS}
      textos={TEXTOS_DOS_TERMOS}
    />
  );
}
