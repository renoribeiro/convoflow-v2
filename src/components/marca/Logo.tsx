/**
 * O logo do site, em UM lugar. Mostra o da marca em uso (ConvoFlow ou a
 * Revenda do domínio, src/lib/marca). Ninguém mais importa os arquivos de
 * src/assets/logos para mostrar o logo do produto.
 *
 * Variantes: horizontal (menu, topo), vertical (login, senha) e ícone (menu
 * recolhido). Cada uma tem a versão do tema claro e a do escuro, trocadas
 * pela classe `dark`, como sempre foi.
 */
import logoHorizontal from '@/assets/logos/logo-horizontal.svg';
import logoHorizontalDark from '@/assets/logos/logo-horizontal-dark.svg';
import logoVertical from '@/assets/logos/logo-vertical.svg';
import logoVerticalDark from '@/assets/logos/logo-vertical-dark.svg';
import iconGreen from '@/assets/logos/icon-green.svg';
import iconWhite from '@/assets/logos/icon-white.svg';
import { cn } from '@/lib/utils';
import { useMarca } from '@/lib/marca/atual';
import { MARCA_PADRAO } from '@/lib/marca/padrao';

export type VarianteDoLogo = 'horizontal' | 'vertical' | 'icone';

const ARQUIVOS_CONVOFLOW: Record<VarianteDoLogo, { claro: string; escuro: string }> = {
  horizontal: { claro: logoHorizontal, escuro: logoHorizontalDark },
  vertical: { claro: logoVertical, escuro: logoVerticalDark },
  icone: { claro: iconGreen, escuro: iconWhite },
};

export interface LogoProps {
  variante: VarianteDoLogo;
  /** Tamanho, aplicado à imagem (ex.: "h-7 w-auto"). */
  className?: string;
  /** "escuro": sempre a versão para fundo escuro (faixa carvão da página de vendas). */
  tema?: 'auto' | 'escuro';
  /**
   * Sempre ConvoFlow, em qualquer domínio: página de vendas e cadastro
   * público, que ficam fora da marca de Revenda (fase F1).
   */
  sempreConvoFlow?: boolean;
}

export function Logo({ variante, className, tema = 'auto', sempreConvoFlow = false }: LogoProps) {
  const emUso = useMarca();
  const marca = sempreConvoFlow ? MARCA_PADRAO : emUso;
  const alt = marca.nome;

  let claro: string | null;
  let escuro: string | null;
  if (marca.padrao) {
    ({ claro, escuro } = ARQUIVOS_CONVOFLOW[variante]);
  } else if (variante === 'icone') {
    claro = escuro = marca.icone;
  } else {
    claro = marca.logoClaro;
    escuro = marca.logoEscuro ?? marca.logoClaro;
  }

  // Revenda sem imagem: o nome escrito (ou a inicial, no ícone).
  if (!claro || !escuro) {
    if (variante === 'icone') {
      return (
        <span
          role="img"
          aria-label={alt}
          className={cn(
            'inline-flex items-center justify-center rounded-md bg-primary text-primary-foreground font-bold',
            className,
          )}
        >
          {alt.trim().charAt(0).toUpperCase()}
        </span>
      );
    }
    return (
      <span className={cn('inline-flex items-center font-display font-extrabold text-foreground leading-none', className)}>
        <span className={variante === 'vertical' ? 'text-3xl' : 'text-xl'}>{alt}</span>
      </span>
    );
  }

  const imagem = cn(!marca.padrao && 'max-w-full object-contain', className);
  if (tema === 'escuro') return <img src={escuro} alt={alt} className={imagem} />;
  return (
    <>
      <img src={claro} alt={alt} className={cn(imagem, 'dark:hidden')} />
      <img src={escuro} alt={alt} className={cn(imagem, 'hidden dark:block')} />
    </>
  );
}
