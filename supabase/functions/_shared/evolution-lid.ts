// =============================================================================
// evolution-lid.ts — achar o telefone de uma mensagem que chegou sem ele
// =============================================================================
// Correção de 2026-12-31 (docs/RUNBOOK_mensagens_ignoradas.md).
//
// O WhatsApp passou a usar endereços @lid (sem telefone). No Evolution 2.3.7:
//   - o banco do Evolution guarda a mensagem com o remoteJid ORIGINAL (@lid) e,
//     quando sabe, o telefone em remoteJidAlt;
//   - ANTES de chamar o webhook ele copia o remoteJidAlt para o remoteJid. Na
//     mensagem que a Loja manda do celular, o remoteJidAlt às vezes é o número
//     da PRÓPRIA Loja; aí o webhook recebe o próprio número nos dois campos, e
//     o @lid da pessoa só existe no banco do Evolution.
//
// Então, para uma mensagem pendente:
//   1. pede ao Evolution o registro dela pelo id (/chat/findMessages, key.id);
//   2. se o remoteJid guardado for telefone de pessoa (e não o da Loja), é ele;
//      se for o próprio número, era mesmo uma mensagem para si mesmo;
//   3. se for @lid, procura nessa conversa uma mensagem RECEBIDA (fromMe
//      false) que tenha o telefone: só quem escreveu para a Loja revela o par
//      @lid ↔ telefone. Mensagem mandada pela Loja não vale como prova;
//   4. dois telefones diferentes para o mesmo @lid: não resolve (nunca chuta);
//   5. nenhum: continua pendente (o webhook tenta de novo até 7 dias; quando a
//      pessoa responder, o par aparece).
// NUNCA usa os dígitos do @lid como telefone.
// Sem Deno: o Vitest testa com o fetch falso.
// =============================================================================

import { telefoneDoJid, tipoDoJid } from './evolution-remetente.ts';

export interface ChaveDoRegistro {
  id?: unknown;
  remoteJid?: unknown;
  remoteJidAlt?: unknown;
  fromMe?: unknown;
  participant?: unknown;
  addressingMode?: unknown;
}

/** Um registro de /chat/findMessages (só os campos usados). */
export interface RegistroEvolution {
  key?: ChaveDoRegistro;
  message?: unknown;
  messageType?: unknown;
  messageTimestamp?: unknown;
}

export interface DepsDoLid {
  /** O registro da mensagem pelo id, ou null se o Evolution não tem. */
  buscarPorId(id: string): Promise<RegistroEvolution | null>;
  /** Mensagens da conversa com esse @lid (qualquer ordem). */
  buscarDoLid(lid: string): Promise<RegistroEvolution[]>;
}

export type ResultadoDoLid =
  | { situacao: 'resolvida'; telefone: string; registro: RegistroEvolution }
  | { situacao: 'pendente'; detalhe: 'registro_nao_achado' | 'telefone_ainda_desconhecido' | 'servidor_falhou' }
  | {
    situacao: 'sem_solucao';
    detalhe: 'para_si_mesmo' | 'grupo' | 'status' | 'canal' | 'lid_ambiguo' | 'endereco_desconhecido';
    registro?: RegistroEvolution;
  };

const texto = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** O telefone que um registro RECEBIDO revela para o @lid; null se não revela. */
export function telefoneRevelado(r: RegistroEvolution, lid: string): string | null {
  const k = r?.key ?? {};
  if (k.fromMe === true) return null;
  const jid = texto(k.remoteJid);
  const alt = texto(k.remoteJidAlt);
  if (jid === lid) return telefoneDoJid(alt);
  // Formato da 2.4.0: remoteJid = telefone, remoteJidAlt = @lid.
  if (alt === lid) return telefoneDoJid(jid);
  return null;
}

export async function resolverPeloServidor(
  idDaMensagem: string,
  proprios: ReadonlySet<string>,
  deps: DepsDoLid,
): Promise<ResultadoDoLid> {
  let registro: RegistroEvolution | null;
  try {
    registro = await deps.buscarPorId(idDaMensagem);
  } catch {
    return { situacao: 'pendente', detalhe: 'servidor_falhou' };
  }
  if (!registro) return { situacao: 'pendente', detalhe: 'registro_nao_achado' };

  const jid = texto(registro.key?.remoteJid);
  const tipo = tipoDoJid(jid);
  if (tipo === 'grupo' || tipo === 'status' || tipo === 'canal') {
    return { situacao: 'sem_solucao', detalhe: tipo, registro };
  }
  if (tipo === 'pessoa') {
    const tel = telefoneDoJid(jid);
    if (!tel) return { situacao: 'sem_solucao', detalhe: 'endereco_desconhecido', registro };
    if (proprios.has(tel)) {
      // 2.4.0 guarda o @lid no remoteJidAlt: o telefone da pessoa vem de lá.
      const altLid = texto(registro.key?.remoteJidAlt);
      if (tipoDoJid(altLid) !== 'lid') return { situacao: 'sem_solucao', detalhe: 'para_si_mesmo', registro };
      return resolverPeloLid(altLid as string, registro, proprios, deps);
    }
    return { situacao: 'resolvida', telefone: tel, registro };
  }
  if (tipo !== 'lid' || !jid) return { situacao: 'sem_solucao', detalhe: 'endereco_desconhecido', registro };
  return resolverPeloLid(jid, registro, proprios, deps);
}

async function resolverPeloLid(
  lid: string,
  registro: RegistroEvolution,
  proprios: ReadonlySet<string>,
  deps: DepsDoLid,
): Promise<ResultadoDoLid> {
  let conversa: RegistroEvolution[];
  try {
    conversa = await deps.buscarDoLid(lid);
  } catch {
    return { situacao: 'pendente', detalhe: 'servidor_falhou' };
  }
  const telefones = new Set<string>();
  for (const r of conversa ?? []) {
    const tel = telefoneRevelado(r, lid);
    if (tel && !proprios.has(tel)) telefones.add(tel);
  }
  if (telefones.size > 1) return { situacao: 'sem_solucao', detalhe: 'lid_ambiguo', registro };
  const [telefone] = [...telefones];
  if (!telefone) return { situacao: 'pendente', detalhe: 'telefone_ainda_desconhecido' };
  return { situacao: 'resolvida', telefone, registro };
}

type Buscar = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}>;

/** As duas perguntas ao Evolution (/chat/findMessages), com tempo máximo. */
export function depsDoEvolution(
  evo: { baseUrl: string; apiKey: string; instancia: string },
  opcoes: { fetch?: Buscar; timeoutMs?: number } = {},
): DepsDoLid {
  const buscar: Buscar = opcoes.fetch ?? ((url, init) => fetch(url, init as RequestInit));
  const timeoutMs = opcoes.timeoutMs ?? 8_000;
  const url = `${evo.baseUrl.replace(/\/+$/, '')}/chat/findMessages/${encodeURIComponent(evo.instancia)}`;

  const pedir = async (where: Record<string, unknown>, offset: number): Promise<RegistroEvolution[]> => {
    const res = await buscar(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: evo.apiKey },
      body: JSON.stringify({ where, page: 1, offset }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`http ${res.status}`);
    const corpo = await res.json() as { messages?: { records?: unknown } } | null;
    const registros = corpo?.messages?.records;
    return Array.isArray(registros) ? registros as RegistroEvolution[] : [];
  };

  return {
    async buscarPorId(id) {
      const registros = await pedir({ key: { id } }, 5);
      // Confere aqui: o filtro do Evolution não é a única garantia.
      return registros.find((r) => r?.key?.id === id) ?? null;
    },
    async buscarDoLid(lid) {
      // Os dois campos com o mesmo @lid: o Evolution junta remoteJid e
      // remoteJidAlt com OU; com um só, a outra metade do OU casa tudo.
      const registros = await pedir({ key: { remoteJid: lid, remoteJidAlt: lid } }, 50);
      return registros.filter((r) => r?.key?.remoteJid === lid || r?.key?.remoteJidAlt === lid);
    },
  };
}
