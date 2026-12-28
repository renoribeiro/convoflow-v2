import { Fragment } from 'react';
import { cn } from '@/lib/utils';

/**
 * Endereço de e-mail que, sem caber na linha, quebra depois do "@" e antes de
 * cada ponto, nunca no meio de uma palavra (T34: o fim do domínio caía sozinho na linha de baixo).
 * `break-words` fica só para o caso de um pedaço sozinho não caber.
 */
export function pedacosDoEmail(email: string | null | undefined): string[] {
  // Conta sem email (convite antigo, dado incompleto) não pode derrubar a tela.
  if (typeof email !== 'string' || !email) return [];
  // Sem lookbehind de regex: o build ainda atende Safari 14 (vite.config.ts),
  // que não entende "(?<=)" e mostraria a página em branco.
  const pedacos: string[] = [];
  let atual = '';
  for (const c of email) {
    if (c === '.' && atual) {
      pedacos.push(atual);
      atual = '';
    }
    atual += c;
    if (c === '@') {
      pedacos.push(atual);
      atual = '';
    }
  }
  if (atual) pedacos.push(atual);
  return pedacos;
}

export function EmailQuebravel({ email, className }: { email: string | null | undefined; className?: string }) {
  const pedacos = pedacosDoEmail(email);
  if (pedacos.length === 0) return null;
  return (
    <span className={cn('break-words', className)}>
      {pedacos.map((p, i) => (
        <Fragment key={i}>
          {i > 0 && <wbr />}
          {p}
        </Fragment>
      ))}
    </span>
  );
}
