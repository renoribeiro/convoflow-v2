import { Link } from 'react-router-dom';
import { FileText, X } from 'lucide-react';
import { useAvisoLegal } from '@/hooks/useAvisoLegal';
import { CAMINHO_DA_POLITICA, CAMINHO_DOS_TERMOS, fraseDaFaixa } from '@/lib/legal/avisoDosTermos';

/**
 * A faixa no alto do sistema que avisa Gerentes e Gestores de que os Termos e
 * a Política mudaram. Quem decide se aparece é o banco (ver useAvisoLegal).
 *
 * Os links abrem em outra aba: a pessoa lê sem perder o que estava fazendo.
 */
export const AvisoDosTermos = () => {
  const { aviso, fechar } = useAvisoLegal();
  if (!aviso) return null;

  const link = 'inline-flex items-center font-medium underline underline-offset-2';
  return (
    <section
      aria-label="Aviso sobre os Termos de Uso e a Política de Privacidade"
      className="flex items-start gap-3 border-b border-info/30 bg-info/10 px-4 py-2 text-sm text-info"
    >
      <FileText className="mt-1 h-4 w-4 flex-shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 self-center">
        <p>{fraseDaFaixa(aviso.valeDesde)}</p>
        <div className="flex flex-wrap gap-x-4">
          <Link to={CAMINHO_DOS_TERMOS} target="_blank" rel="noopener" className={link}>
            Ler os Termos de Uso
          </Link>
          <Link to={CAMINHO_DA_POLITICA} target="_blank" rel="noopener" className={link}>
            Ler a Política de Privacidade
          </Link>
        </div>
      </div>
      <button
        type="button"
        onClick={() => void fechar()}
        aria-label="Fechar este aviso"
        className="inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md hover:bg-info/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </section>
  );
};
