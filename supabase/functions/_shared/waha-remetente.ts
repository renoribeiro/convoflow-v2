// =============================================================================
// waha-remetente.ts — quem escreveu, num evento "message" do WAHA
// =============================================================================
// Correção de 2026-12-31. Até aqui o waha-webhook tirava o telefone de
// `from` trocando "@c.us" por nada: um endereço @lid (formato novo do
// WhatsApp, sem telefone) virava os dígitos do @lid como se fossem telefone,
// e a resposta iria para outra pessoa. Canal (@newsletter) e status
// (@broadcast) também viravam "telefone".
//
// Agora:
//   - "<numero>@c.us" ou "<numero>@s.whatsapp.net": o telefone;
//   - "@lid": só vale um telefone EXPLÍCITO que o motor mande junto
//     (`_data.key.remoteJidAlt` no NOWEB, o mesmo Baileys do Evolution). Sem
//     ele, a mensagem é registrada como ignorada (lid_sem_telefone). NUNCA os
//     dígitos do @lid;
//   - grupo, canal, status: ignorados com o motivo.
// Sem I/O: o Vitest testa sem Deno.
// =============================================================================

import { telefoneDoJid, tipoDoJid } from './evolution-remetente.ts';
import type { TipoDoEndereco } from './mensagem-ignorada.ts';

export type RemetenteWaha =
  | { ok: true; telefone: string; tipoDoEndereco: TipoDoEndereco }
  | {
    ok: false;
    motivo: 'sem_remetente' | 'grupo' | 'canal' | 'status' | 'lid_sem_telefone' | 'sem_telefone';
    tipoDoEndereco: TipoDoEndereco;
  };

const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

export function remetenteWaha(msg: { from?: unknown; _data?: unknown } | null | undefined): RemetenteWaha {
  const from = texto(msg?.from);
  if (!from) return { ok: false, motivo: 'sem_remetente', tipoDoEndereco: 'sem' };
  const tipo = tipoDoJid(from);
  if (tipo === 'grupo') return { ok: false, motivo: 'grupo', tipoDoEndereco: 'grupo' };
  if (tipo === 'canal') return { ok: false, motivo: 'canal', tipoDoEndereco: 'canal' };
  if (tipo === 'status') return { ok: false, motivo: 'status', tipoDoEndereco: 'status' };
  if (tipo === 'lid') {
    const dados = (msg?._data ?? null) as { key?: { remoteJidAlt?: unknown } } | null;
    const telefone = telefoneDoJid(texto(dados?.key?.remoteJidAlt));
    return telefone
      ? { ok: true, telefone, tipoDoEndereco: 'lid' }
      : { ok: false, motivo: 'lid_sem_telefone', tipoDoEndereco: 'lid' };
  }
  const telefone = telefoneDoJid(from);
  return telefone
    ? { ok: true, telefone, tipoDoEndereco: 'pessoa' }
    : { ok: false, motivo: 'sem_telefone', tipoDoEndereco: tipo === 'pessoa' ? 'pessoa' : 'outro' };
}
