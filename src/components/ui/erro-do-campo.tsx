import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * Erro do campo ligado ao campo (checkup 2026-12, item 8).
 *
 * A mensagem vermelha aparecia embaixo do campo, mas o leitor de tela não a
 * ligava a ele: ao voltar ao campo, lia só "inválido" (quando lia). A regra
 * é uma só e mora aqui:
 *
 * - a mensagem tem o id `<id do campo>-erro` (use `<ErroDoCampo campoId>`);
 * - `Input`, `Textarea` e `SelectTrigger` com `aria-invalid` e `id` apontam
 *   `aria-describedby` para esse id sozinhos (`comDescricaoDoErro`).
 *
 * Assim a tela só precisa dar `id` e `aria-invalid` ao campo e usar
 * `<ErroDoCampo>`; o elo é automático.
 */
export const idDoErro = (campoId: string) => `${campoId}-erro`

type PropsComErro = {
  id?: string
  "aria-invalid"?: React.AriaAttributes["aria-invalid"]
  "aria-describedby"?: string
}

/** Acrescenta `<id>-erro` ao aria-describedby quando o campo está inválido. */
export function comDescricaoDoErro(props: PropsComErro): string | undefined {
  const invalido = props["aria-invalid"] === true || props["aria-invalid"] === "true"
  const atual = props["aria-describedby"]
  if (!invalido || !props.id) return atual
  const erro = idDoErro(props.id)
  if (atual?.split(/\s+/).includes(erro)) return atual
  return atual ? `${atual} ${erro}` : erro
}

export interface ErroDoCampoProps extends React.HTMLAttributes<HTMLParagraphElement> {
  /** O id do campo; a mensagem ganha `<campoId>-erro`. */
  campoId: string
}

/**
 * A mensagem de erro de um campo. Sem conteúdo, não desenha nada.
 * role="alert": aparece lida na hora em que surge (ao enviar o formulário).
 */
export const ErroDoCampo = React.forwardRef<HTMLParagraphElement, ErroDoCampoProps>(
  ({ campoId, className, children, ...props }, ref) => {
    if (!children) return null
    return (
      <p
        ref={ref}
        id={idDoErro(campoId)}
        role="alert"
        className={cn("text-sm text-destructive", className)}
        {...props}
      >
        {children}
      </p>
    )
  }
)
ErroDoCampo.displayName = "ErroDoCampo"
