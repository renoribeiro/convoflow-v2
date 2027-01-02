/**
 * No domínio de uma Revenda, o cliente aceita os Termos DELA (decisão dos
 * donos, 01/01/2027). O endereço vem da marca; marca sem endereço não liga,
 * então esta linha só falta enquanto a marca guardada no navegador é antiga.
 * No domínio do ConvoFlow não aparece: lá valem os links das nossas páginas.
 */
import { useMarca } from '@/lib/marca/atual';

export function TermosDaMarca({ inicio }: { inicio: string }) {
  const marca = useMarca();
  if (marca.padrao || !marca.termos) return null;
  return (
    <p className="mt-6 text-center text-sm leading-7 text-muted-foreground" data-testid="termos-da-marca">
      {inicio}, você concorda com os{' '}
      <a href={marca.termos} target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground">
        Termos de Uso de {marca.nome}
      </a>
    </p>
  );
}
