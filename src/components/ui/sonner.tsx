import { useTheme } from "next-themes"
import { Toaster as Sonner, toast } from "sonner"

type ToasterProps = React.ComponentProps<typeof Sonner>

/**
 * Onde os avisos aparecem (checkup 2026-12, item 8): logo abaixo da barra do
 * topo, à direita (no celular, a faixa inteira). Embaixo, eles cobriam o campo
 * de mensagem, o clipe e o microfone da conversa; colados no topo, a seta de
 * voltar. O mesmo lugar do outro sistema de aviso (ui/toast.tsx), e a regra do
 * celular estreito está em index.css (o Sonner fixa 20 px ali).
 */
export const DISTANCIA_DO_TOPO = "calc(env(safe-area-inset-top, 0px) + 4.5rem)"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      position="top-right"
      offset={DISTANCIA_DO_TOPO}
      containerAriaLabel="Avisos"
      toastOptions={{
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-background group-[.toaster]:text-foreground group-[.toaster]:border-border group-[.toaster]:shadow-lg",
          description: "group-[.toast]:text-muted-foreground",
          actionButton:
            "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton:
            "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
        },
      }}
      {...props}
    />
  )
}

export { Toaster, toast }
