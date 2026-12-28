import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { fraseDoErro, motivoDoErro } from '@/lib/errors/mensagemDoErro';

interface ErroAoCarregarProps {
  /** O que não carregou, com o artigo: "os chatbots", "as etapas do funil", "sua Conta". */
  oQue: string;
  /** Lê de novo (o `refetch` da consulta). */
  onTentarDeNovo: () => void;
  /** Enquanto lê de novo: o botão diz "Tentando..." e não aceita outro clique. */
  tentando?: boolean;
  /** Dentro de cartão ou janela: menos espaço em volta. */
  compacto?: boolean;
  /**
   * Dentro de um cartão pequeno (um número do Dashboard): o aviso e o
   * "Tentar de novo", sem a frase longa. Lote D do checkup.
   */
  cartao?: boolean;
  /** Troca o título "Não foi possível carregar {oQue}." por uma frase própria. */
  titulo?: string;
  /**
   * O erro da leitura. Só aparece quando diz algo útil para a pessoa (sem
   * permissão, sem internet, ou uma frase em pt-BR das nossas funções); o
   * texto técnico fica no log de quem leu.
   */
  erro?: unknown;
  className?: string;
}

/** A frase de quando não há o que dizer além de "tente de novo". */
const MOTIVO_GENERICO = motivoDoErro(null);

export const FRASE_DO_ERRO_AO_CARREGAR =
  'Seus dados continuam salvos. Foi só a leitura que falhou agora. Tente de novo em alguns segundos.';

/**
 * A leitura falhou (checkup 2026-12, lote B). Fica no lugar da lista, do
 * cartão ou do formulário, desenhado como o EmptyState para caber no mesmo
 * lugar: assim um erro nunca parece "nenhum item", e um formulário que não
 * leu os dados nunca mostra o Salvar (salvar por cima apagaria o que existe).
 *
 * A ordem em toda tela é carregando, erro, vazio, lista (`estadoDaLista`).
 */
export const ErroAoCarregar = ({ oQue, onTentarDeNovo, tentando, compacto, cartao, titulo, erro, className }: ErroAoCarregarProps) => {
  const motivo = erro === undefined ? null : fraseDoErro(erro);
  const mostrarMotivo = !!motivo && motivo !== MOTIVO_GENERICO;
  const tituloFinal = titulo ?? `Não foi possível carregar ${oQue}.`;

  if (cartao) {
    return (
      <div
        role="alert"
        data-testid="erro-ao-carregar"
        className={cn('flex flex-col items-start gap-1.5 text-left', className)}
      >
        <p className="flex items-start gap-1.5 text-sm font-medium text-foreground">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
          {tituloFinal}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={(e) => {
            // Dentro de cartão clicável: tentar de novo não abre a tela do cartão.
            e.stopPropagation();
            onTentarDeNovo();
          }}
          disabled={tentando}
          className="h-8 gap-1.5 text-xs"
        >
          <RefreshCw className={cn('h-3.5 w-3.5', tentando && 'animate-spin')} aria-hidden="true" />
          {tentando ? 'Tentando...' : 'Tentar de novo'}
        </Button>
      </div>
    );
  }

  return (
    <div
      role="alert"
      data-testid="erro-ao-carregar"
      className={cn('flex flex-col items-center justify-center px-4 text-center', compacto ? 'py-6' : 'py-16', className)}
    >
      <div
        aria-hidden="true"
        className={cn(
          'flex items-center justify-center text-destructive [&_svg]:h-full [&_svg]:w-full',
          compacto ? 'mb-2 h-8 w-8' : 'mb-4 h-12 w-12',
        )}
      >
        <AlertTriangle />
      </div>
      <h3 className={cn('font-semibold text-foreground mb-1', compacto ? 'text-sm' : 'text-base')}>
        {tituloFinal}
      </h3>
      <p className="text-sm text-muted-foreground max-w-sm">{FRASE_DO_ERRO_AO_CARREGAR}</p>
      {mostrarMotivo && <p className="mt-2 text-sm text-muted-foreground max-w-sm">{motivo}</p>}
      <Button
        variant="outline"
        size="sm"
        onClick={onTentarDeNovo}
        disabled={tentando}
        className={cn('gap-2', compacto ? 'mt-3' : 'mt-6')}
      >
        <RefreshCw className={cn('h-4 w-4', tentando && 'animate-spin')} aria-hidden="true" />
        {tentando ? 'Tentando...' : 'Tentar de novo'}
      </Button>
    </div>
  );
};

export default ErroAoCarregar;
