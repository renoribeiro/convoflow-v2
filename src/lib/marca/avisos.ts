/**
 * Os avisos que aparecem no canto da tela (Sonner) com o nome da marca.
 *
 * Muitos trazem a frase que o servidor mandou ("fale com o suporte do
 * ConvoFlow"), e dezenas de telas chamam `toast.error(frase)` direto. Em vez de
 * lembrar de `comMarca` em cada uma, o endereço de uma Revenda embrulha o
 * `toast` UMA vez, ao abrir. Nos endereços do ConvoFlow isto nem roda
 * (iniciarMarca volta antes). O outro sistema de aviso (ui/toaster.tsx) passa
 * pelo comMarca na hora de desenhar.
 */
import { toast } from 'sonner';
import { comMarca } from './atual';

const TIPOS = ['success', 'error', 'info', 'warning', 'message', 'loading'] as const;
let embrulhado = false;

const texto = (v: unknown) => (typeof v === 'string' ? comMarca(v) : v);

export function avisosComAMarca(): void {
  if (embrulhado) return;
  embrulhado = true;
  const alvo = toast as unknown as Record<string, (m: unknown, o?: Record<string, unknown>) => unknown>;
  for (const tipo of TIPOS) {
    const original = alvo[tipo];
    if (typeof original !== 'function') continue;
    alvo[tipo] = (mensagem, opcoes) =>
      original(texto(mensagem), opcoes && 'description' in opcoes ? { ...opcoes, description: texto(opcoes.description) } : opcoes);
  }
}
