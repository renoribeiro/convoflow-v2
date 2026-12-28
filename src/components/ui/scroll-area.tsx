import * as React from "react"
import * as ScrollAreaPrimitive from "@radix-ui/react-scroll-area"

import { cn } from "@/lib/utils"

const FOCAVEL =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),[contenteditable="true"]'

/**
 * Área que rola e não tem nada focável dentro (lista de atividades, texto)
 * não era alcançada por quem usa só o teclado: as setas não tinham onde
 * agir (checkup T39). Quando rola e não tem foco dentro, a própria área
 * entra no Tab; quando tem botões ou links, fica fora (eles já levam o foco).
 */
export function useRolavelPeloTeclado(area: React.RefObject<HTMLElement>) {
  React.useEffect(() => {
    const el = area.current
    if (!el) return
    const conferir = () => {
      const rola = el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1
      if (rola && !el.querySelector(FOCAVEL)) {
        if (el.tabIndex !== 0) el.tabIndex = 0
      } else if (el.hasAttribute("tabindex")) {
        el.removeAttribute("tabindex")
      }
    }
    conferir()
    const observadores: Array<{ disconnect: () => void }> = []
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(conferir)
      ro.observe(el)
      if (el.firstElementChild) ro.observe(el.firstElementChild)
      observadores.push(ro)
    }
    if (typeof MutationObserver !== "undefined") {
      const mo = new MutationObserver(conferir)
      mo.observe(el, { childList: true, subtree: true })
      observadores.push(mo)
    }
    return () => observadores.forEach((o) => o.disconnect())
  }, [area])
}

const ScrollArea = React.forwardRef<
  React.ElementRef<typeof ScrollAreaPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.Root>
>(({ className, children, ...props }, ref) => {
  const viewport = React.useRef<HTMLDivElement>(null)
  useRolavelPeloTeclado(viewport)
  return (
  <ScrollAreaPrimitive.Root
    ref={ref}
    className={cn("relative overflow-hidden", className)}
    {...props}
  >
    <ScrollAreaPrimitive.Viewport
      ref={viewport}
      className="h-full w-full rounded-[inherit] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      {children}
    </ScrollAreaPrimitive.Viewport>
    <ScrollBar />
    <ScrollAreaPrimitive.Corner />
  </ScrollAreaPrimitive.Root>
  )
})
ScrollArea.displayName = ScrollAreaPrimitive.Root.displayName

const ScrollBar = React.forwardRef<
  React.ElementRef<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>,
  React.ComponentPropsWithoutRef<typeof ScrollAreaPrimitive.ScrollAreaScrollbar>
>(({ className, orientation = "vertical", ...props }, ref) => (
  <ScrollAreaPrimitive.ScrollAreaScrollbar
    ref={ref}
    orientation={orientation}
    className={cn(
      "flex touch-none select-none transition-colors",
      orientation === "vertical" &&
        "h-full w-2.5 border-l border-l-transparent p-[1px]",
      orientation === "horizontal" &&
        "h-2.5 flex-col border-t border-t-transparent p-[1px]",
      className
    )}
    {...props}
  >
    <ScrollAreaPrimitive.ScrollAreaThumb className="relative flex-1 rounded-full bg-border" />
  </ScrollAreaPrimitive.ScrollAreaScrollbar>
))
ScrollBar.displayName = ScrollAreaPrimitive.ScrollAreaScrollbar.displayName

export { ScrollArea, ScrollBar }
