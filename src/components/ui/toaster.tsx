import { comMarca } from '@/lib/marca/atual';
import { useToast } from "@/hooks/use-toast"
import {
  Toast,
  ToastClose,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from "@/components/ui/toast"

export function Toaster() {
  const { toasts } = useToast()

  return (
    <ToastProvider label="Aviso">
      {toasts.map(function ({ id, title, description, action, ...props }) {
        return (
          <Toast key={id} {...props}>
            <div className="grid gap-1">
              {title && <ToastTitle>{typeof title === 'string' ? comMarca(title) : title}</ToastTitle>}
              {description && (
                <ToastDescription>{typeof description === 'string' ? comMarca(description) : description}</ToastDescription>
              )}
            </div>
            {action}
            <ToastClose />
          </Toast>
        )
      })}
      {/* Sem o rótulo, o leitor de tela lia "Notifications (F8)" (T38). */}
      <ToastViewport label="Avisos ({hotkey})" />
    </ToastProvider>
  )
}
