import { PaginaLegal } from '@/components/legal/PaginaLegal';
import { TEXTOS_DA_POLITICA } from '@/components/legal/textos';
import { CAMINHO_DA_POLITICA } from '@/lib/legal/avisoDosTermos';
import { VERSOES_DA_POLITICA } from '@/lib/legal/versions';

/**
 * Política de Privacidade. O texto de cada versão mora em
 * src/components/legal/textos/; sem ?versao= a página abre a versão em vigor
 * (src/lib/legal/versions.ts).
 */
export default function PrivacyPolicy() {
  return (
    <PaginaLegal
      titulo="Política de Privacidade"
      sufixoDaData="• Conforme LGPD"
      caminho={CAMINHO_DA_POLITICA}
      versoes={VERSOES_DA_POLITICA}
      textos={TEXTOS_DA_POLITICA}
    />
  );
}
