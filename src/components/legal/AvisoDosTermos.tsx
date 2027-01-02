import { Link } from 'react-router-dom';
import { FileText, X } from 'lucide-react';
import { useAvisoLegal } from '@/hooks/useAvisoLegal';
import { useMarca } from '@/lib/marca/atual';
import {
  avisoPelaChave,
  caminhoDaPolitica,
  caminhoDosTermos,
  dataBR,
  fraseDaFaixa,
  type AvisoDosTermos as Aviso,
} from '@/lib/legal/avisoDosTermos';
import { cn } from '@/lib/utils';

/**
 * A faixa no alto do sistema que avisa que os Termos e a Política mudaram.
 * Quem decide se aparece, e para quem, é o banco (ver useAvisoLegal). Aviso que
 * o banco manda e este site não conhece (site mais velho que o banco) não
 * aparece: sem o texto dele, não há o que dizer.
 *
 * Cada aviso em curso é uma linha, com os seus links (abrem a versão que ele
 * anuncia) e o SEU botão de fechar: fechar um nunca marca o outro como fechado.
 *
 * Desde 2026-12-22, por causa da altura no celular:
 *   - no computador (768 px ou mais) aparecem todos, do mais antigo para o mais
 *     novo, e os links dizem "Ler os Termos de Uso" e "Ler a Política de
 *     Privacidade";
 *   - no celular aparece um por vez, o mais novo primeiro; fechado ele, aparece
 *     o anterior, se ainda estiver em curso e aberto. Os links ficam curtos,
 *     "Termos" e "Política", lado a lado, com 44 px de toque (src/index.css).
 * O nome que o leitor de tela lê é o mesmo nos dois tamanhos e diz a data.
 *
 * Os links abrem em outra aba: a pessoa lê sem perder o que estava fazendo.
 *
 * No endereço de uma Revenda não aparece: estes são os Termos do ConvoFlow, e o
 * cliente da Revenda aceita os Termos da própria Revenda. O banco também não
 * manda o aviso às Contas de Revenda; aqui é a segunda trava.
 */
export const AvisoDosTermos = () => {
  const { avisos, fechar } = useAvisoLegal();
  const marca = useMarca();
  const conhecidos = avisos
    .flatMap((a) => {
      const texto = avisoPelaChave(a.chave);
      return texto && texto.valeDesde === a.valeDesde ? [texto] : [];
    })
    .sort((a, b) => a.dataDoAviso.localeCompare(b.dataDoAviso));
  if (!marca.padrao || conhecidos.length === 0) return null;

  const maisNovo = conhecidos.length - 1;
  return (
    <section
      aria-label="Aviso sobre os Termos de Uso e a Política de Privacidade"
      className="border-b border-info/30 bg-info/10 text-sm text-info"
    >
      {conhecidos.map((aviso, i) => (
        <LinhaDoAviso
          key={aviso.chave}
          aviso={aviso}
          soNoComputador={i !== maisNovo}
          separada={i > 0}
          onFechar={() => void fechar([aviso.chave])}
        />
      ))}
    </section>
  );
};

const LINK = 'inline-flex items-center font-medium underline underline-offset-2';

function LinhaDoAviso({
  aviso,
  soNoComputador,
  separada,
  onFechar,
}: {
  aviso: Aviso;
  /** Os avisos mais antigos: no celular esperam o mais novo ser fechado. */
  soNoComputador: boolean;
  separada: boolean;
  onFechar: () => void;
}) {
  const data = dataBR(aviso.valeDesde);
  return (
    <div
      data-aviso={aviso.chave}
      className={cn(
        'flex items-start gap-3 px-4 py-2',
        soNoComputador && 'hidden md:flex',
        separada && 'md:border-t md:border-info/20',
      )}
    >
      <FileText className="mt-1 h-4 w-4 flex-shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 self-center">
        <p>{fraseDaFaixa(aviso)}</p>
        <div className="flex flex-wrap gap-x-6 md:gap-x-4">
          <Link
            to={caminhoDosTermos(aviso)}
            target="_blank"
            rel="noopener"
            className={LINK}
            aria-label={`Ler os Termos de Uso que valem a partir de ${data}`}
          >
            <span className="md:hidden">Termos</span>
            <span className="hidden md:inline">Ler os Termos de Uso</span>
          </Link>
          <Link
            to={caminhoDaPolitica(aviso)}
            target="_blank"
            rel="noopener"
            className={LINK}
            aria-label={`Ler a Política de Privacidade que vale a partir de ${data}`}
          >
            <span className="md:hidden">Política</span>
            <span className="hidden md:inline">Ler a Política de Privacidade</span>
          </Link>
        </div>
      </div>
      <button
        type="button"
        onClick={onFechar}
        aria-label={`Fechar o aviso das versões que valem a partir de ${data}`}
        className="inline-flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md hover:bg-info/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
