/**
 * Mensagens que os webhooks não gravam (2026-12-31).
 *
 * Caso real de 30/12 19h01: a Loja mandou uma mensagem do próprio celular num
 * número QR Code (Evolution 2.3.7). O endereço era @lid e o Evolution pôs no
 * remoteJidAlt o número da PRÓPRIA Loja e o copiou para o remoteJid antes de
 * chamar o webhook. O webhook achou que era "mensagem para si mesmo" e
 * descartou sem deixar rastro.
 *
 * Os corpos abaixo têm o formato real das chamadas do Evolution 2.3.7, do
 * /chat/findMessages, do WAHA e da Meta, com números e ids inventados.
 */
import { describe, expect, it } from 'vitest';
import {
  horaDoProvedor,
  linhaDaIgnorada,
  registrarIgnorada,
  tipoDeEndereco,
} from '../../../supabase/functions/_shared/mensagem-ignorada.ts';
import {
  depsDoEvolution,
  resolverPeloServidor,
  telefoneRevelado,
  type RegistroEvolution,
} from '../../../supabase/functions/_shared/evolution-lid.ts';
import { resolverRemetenteEvolution, numerosDaInstancia } from '../../../supabase/functions/_shared/evolution-remetente.ts';
import { remetenteWaha } from '../../../supabase/functions/_shared/waha-remetente.ts';
import { bsuidDaMensagemMeta } from '../../../supabase/functions/_shared/meta-sem-telefone.ts';

const PROPRIO = '5585999990000';
const CLIENTE = '5585999990201';
const OUTRO = '5585999990302';
const LID = '99999000001111@lid';
const LID_2 = '99999000002222@lid';
const SENDER = `${PROPRIO}@s.whatsapp.net`;

// O corpo de messages.upsert que o Evolution 2.3.7 mandou às 19h01 de 30/12
// (formato; valores inventados): o @lid já trocado pelo remoteJidAlt.
const upsertDoCelularComAltProprio = {
  event: 'messages.upsert',
  instance: 'loja_teste_0001',
  sender: SENDER,
  data: {
    key: {
      remoteJid: `${PROPRIO}@s.whatsapp.net`,
      remoteJidAlt: `${PROPRIO}@s.whatsapp.net`,
      fromMe: true,
      id: '3EB0FAKE0000000000000001',
      participant: '',
      addressingMode: 'lid',
    },
    pushName: 'Loja Teste',
    message: { conversation: 'texto inventado' },
    messageType: 'conversation',
    messageTimestamp: 1798668060,
    source: 'android',
  },
};

describe('o endereço da mensagem (evolution-remetente)', () => {
  const resolver = (key: Record<string, unknown>) =>
    resolverRemetenteEvolution({ key, sender: SENDER, instancia: 'loja_teste_0001' });

  it('o caso de 30/12: @lid trocado pelo número da própria Loja não é "para si mesmo"', () => {
    const r = resolver(upsertDoCelularComAltProprio.data.key);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.motivo).toBe('alt_do_proprio_numero');
  });

  it('@lid sem remoteJidAlt: sem telefone, nunca os dígitos do @lid', () => {
    const r = resolver({ remoteJid: LID, fromMe: true, id: 'X', addressingMode: 'lid' });
    expect(!r.ok && r.motivo).toBe('lid_sem_telefone');
  });

  it('senderPn não vale mais: na mensagem da Loja ele é o próprio número', () => {
    const r = resolver({ remoteJid: LID, senderPn: `${CLIENTE}@s.whatsapp.net`, fromMe: false });
    expect(!r.ok && r.motivo).toBe('lid_sem_telefone');
  });

  it('formato da 2.4.0 (remoteJid telefone, remoteJidAlt @lid) resolve pelo telefone', () => {
    const r = resolver({ remoteJid: `${CLIENTE}@s.whatsapp.net`, remoteJidAlt: LID, fromMe: true, addressingMode: 'lid' });
    expect(r.ok && r.telefone).toBe(CLIENTE);
  });

  it('mensagem para si mesmo de verdade (sem @lid) continua numero_da_instancia', () => {
    const r = resolver({ remoteJid: SENDER, fromMe: true, addressingMode: 'pn' });
    expect(!r.ok && r.motivo).toBe('numero_da_instancia');
  });
});

describe('a linha do registro nunca leva texto, telefone ou nome', () => {
  it('só os campos da lista, mesmo que venha mais coisa', () => {
    const linha = linhaDaIgnorada({
      tenantId: 'aaaaaaaa-0000-4000-8000-000000000001',
      instanciaId: 'aaaaaaaa-0000-4000-8000-000000000002',
      provedor: 'evolution',
      evento: 'messages.upsert',
      motivo: 'alt_do_proprio_numero',
      idDaMensagem: '3EB0FAKE0000000000000001',
      enviada: true,
      tipoDoEndereco: 'lid',
      tipoDaMensagem: 'text',
      ocorridaEm: 1798668060,
      situacao: 'pendente',
      // o que NUNCA pode ir:
      ...({ texto: 'texto inventado', telefone: CLIENTE, nome: 'Fulana', corpo: upsertDoCelularComAltProprio } as object),
    });
    expect(Object.keys(linha).sort()).toEqual([
      'bsuid', 'enviada', 'evento', 'id_da_mensagem', 'motivo', 'ocorrida_em', 'provedor', 'situacao',
      'tenant_id', 'tipo_da_mensagem', 'tipo_do_endereco', 'whatsapp_instance_id',
    ]);
    const json = JSON.stringify(linha);
    expect(json).not.toContain(CLIENTE);
    expect(json).not.toContain(PROPRIO);
    expect(json).not.toContain('inventado');
    expect(linha.situacao).toBe('pendente');
    expect(linha.ocorrida_em).toBe('2026-12-30T22:01:00.000Z');
  });

  it('BSUID só na Meta; motivo fora do formato vira motivo_invalido; pendente exige id', () => {
    expect(linhaDaIgnorada({ tenantId: null, instanciaId: null, provedor: 'waha', evento: 'message', motivo: 'grupo', bsuid: 'BR.FAKE1' }).bsuid).toBeNull();
    expect(linhaDaIgnorada({ tenantId: null, instanciaId: null, provedor: 'meta', evento: 'messages', motivo: 'meta_sem_telefone', bsuid: 'BR.FAKE1' }).bsuid).toBe('BR.FAKE1');
    expect(linhaDaIgnorada({ tenantId: null, instanciaId: null, provedor: 'meta', evento: 'messages', motivo: 'Texto Livre!' }).motivo).toBe('motivo_invalido');
    expect(linhaDaIgnorada({ tenantId: null, instanciaId: null, provedor: 'evolution', evento: 'x', motivo: 'sem_id', situacao: 'pendente' }).situacao).toBe('ignorada');
  });

  it('hora em segundos, ms, Long do protobuf ou ISO', () => {
    expect(horaDoProvedor(1798668060)).toBe('2026-12-30T22:01:00.000Z');
    expect(horaDoProvedor('1798668060')).toBe('2026-12-30T22:01:00.000Z');
    expect(horaDoProvedor(1798668060000)).toBe('2026-12-30T22:01:00.000Z');
    expect(horaDoProvedor({ low: 1798668060, high: 0, unsigned: false })).toBe('2026-12-30T22:01:00.000Z');
    expect(horaDoProvedor(null)).toBeNull();
    expect(horaDoProvedor('ontem')).toBeNull();
  });

  it('tipo de endereço sem o endereço', () => {
    expect(tipoDeEndereco(LID)).toBe('lid');
    expect(tipoDeEndereco('123@g.us')).toBe('grupo');
    expect(tipoDeEndereco('status@broadcast')).toBe('status');
    expect(tipoDeEndereco('123@newsletter')).toBe('canal');
    expect(tipoDeEndereco(`${CLIENTE}@c.us`)).toBe('pessoa');
    expect(tipoDeEndereco(undefined)).toBe('sem');
  });

  it('grava com upsert pelo (provedor, id) e nunca lança', async () => {
    const chamadas: Array<{ tabela: string; linha: Record<string, unknown>; opcoes: unknown }> = [];
    const banco = {
      from: (tabela: string) => ({
        upsert: (linha: Record<string, unknown>, opcoes: unknown) => {
          chamadas.push({ tabela, linha, opcoes });
          return Promise.resolve({ error: null });
        },
      }),
    };
    const ok = await registrarIgnorada(banco, { tenantId: null, instanciaId: null, provedor: 'evolution', evento: 'messages.upsert', motivo: 'grupo', idDaMensagem: 'ID1' });
    expect(ok).toBe(true);
    expect(chamadas[0]?.tabela).toBe('mensagens_ignoradas');
    expect(chamadas[0]?.opcoes).toEqual({ onConflict: 'provedor,id_da_mensagem', ignoreDuplicates: true });

    const quebrado = { from: () => ({ upsert: () => Promise.reject(new Error('rede')) }) };
    await expect(registrarIgnorada(quebrado as never, { tenantId: null, instanciaId: null, provedor: 'meta', evento: 'messages', motivo: 'x_y' })).resolves.toBe(false);
  });
});

// ---------------------------------------------------------------------------
// O servidor do Evolution (/chat/findMessages), formato real da resposta.
// ---------------------------------------------------------------------------
const registro = (key: Record<string, unknown>, extra: Partial<RegistroEvolution> = {}): RegistroEvolution => ({
  key,
  message: { conversation: 'texto inventado' },
  messageType: 'conversation',
  messageTimestamp: 1798668060,
  ...extra,
});

/** Um Evolution de mentira que responde como o 2.3.7: { messages: { total, pages, currentPage, records } }. */
function evolutionFalso(todos: RegistroEvolution[]) {
  const pedidos: Array<Record<string, unknown>> = [];
  const fetch = async (_url: string, init: { body: string }) => {
    const corpo = JSON.parse(init.body) as { where: { key?: Record<string, unknown> } };
    pedidos.push(corpo);
    const k = corpo.where.key ?? {};
    const achados = todos.filter((r) => {
      const rk = r.key ?? {};
      if (k.id && rk.id !== k.id) return false;
      if (k.remoteJid || k.remoteJidAlt) return rk.remoteJid === k.remoteJid || rk.remoteJidAlt === k.remoteJidAlt;
      return true;
    });
    return { ok: true, status: 200, json: async () => ({ messages: { total: achados.length, pages: 1, currentPage: 1, records: achados } }) };
  };
  return { deps: depsDoEvolution({ baseUrl: 'https://evolution.exemplo.com.br/', apiKey: 'FAKE', instancia: 'loja_teste_0001' }, { fetch }), pedidos };
}

const proprios = numerosDaInstancia(SENDER, null);

describe('achar o telefone pelo servidor (evolution-lid)', () => {
  it('o caso de 30/12: o registro guardado tem o @lid; uma RECEBIDA da pessoa revela o telefone', async () => {
    const { deps, pedidos } = evolutionFalso([
      registro({ id: '3EB0FAKE0000000000000001', remoteJid: LID, remoteJidAlt: `${PROPRIO}@s.whatsapp.net`, fromMe: true, addressingMode: 'lid' }),
      registro({ id: 'IN1', remoteJid: LID, remoteJidAlt: `${CLIENTE}@s.whatsapp.net`, fromMe: false, addressingMode: 'lid' }),
    ]);
    const r = await resolverPeloServidor('3EB0FAKE0000000000000001', proprios, deps);
    expect(r.situacao).toBe('resolvida');
    expect(r.situacao === 'resolvida' && r.telefone).toBe(CLIENTE);
    // Pergunta pelos dois campos com o mesmo @lid (o Evolution junta com OU).
    expect(pedidos[1]).toMatchObject({ where: { key: { remoteJid: LID, remoteJidAlt: LID } } });
  });

  it('mensagem que a LOJA mandou nunca prova o telefone (pode ser o próprio número)', async () => {
    const { deps } = evolutionFalso([
      registro({ id: 'OUT1', remoteJid: LID, remoteJidAlt: `${PROPRIO}@s.whatsapp.net`, fromMe: true }),
      registro({ id: 'OUT2', remoteJid: LID, remoteJidAlt: `${OUTRO}@s.whatsapp.net`, fromMe: true }),
    ]);
    const r = await resolverPeloServidor('OUT1', proprios, deps);
    expect(r).toEqual({ situacao: 'pendente', detalhe: 'telefone_ainda_desconhecido' });
  });

  it('dois telefones para o mesmo @lid: não resolve (nunca chuta)', async () => {
    const { deps } = evolutionFalso([
      registro({ id: 'OUT1', remoteJid: LID, fromMe: true }),
      registro({ id: 'IN1', remoteJid: LID, remoteJidAlt: `${CLIENTE}@s.whatsapp.net`, fromMe: false }),
      registro({ id: 'IN2', remoteJid: LID, remoteJidAlt: `${OUTRO}@s.whatsapp.net`, fromMe: false }),
    ]);
    const r = await resolverPeloServidor('OUT1', proprios, deps);
    expect(r.situacao === 'sem_solucao' && r.detalhe).toBe('lid_ambiguo');
  });

  it('conversa de outro @lid não conta', async () => {
    const { deps } = evolutionFalso([
      registro({ id: 'OUT1', remoteJid: LID, fromMe: true }),
      registro({ id: 'IN9', remoteJid: LID_2, remoteJidAlt: `${OUTRO}@s.whatsapp.net`, fromMe: false }),
    ]);
    expect(await resolverPeloServidor('OUT1', proprios, deps)).toEqual({ situacao: 'pendente', detalhe: 'telefone_ainda_desconhecido' });
  });

  it('mensagem para si mesmo de verdade fecha sem solução', async () => {
    const { deps } = evolutionFalso([registro({ id: 'SELF', remoteJid: SENDER, fromMe: true })]);
    const r = await resolverPeloServidor('SELF', proprios, deps);
    expect(r.situacao === 'sem_solucao' && r.detalhe).toBe('para_si_mesmo');
  });

  it('o servidor não tem o registro, ou falhou: continua pendente', async () => {
    const { deps } = evolutionFalso([]);
    expect(await resolverPeloServidor('NADA', proprios, deps)).toEqual({ situacao: 'pendente', detalhe: 'registro_nao_achado' });
    const quebrado = depsDoEvolution({ baseUrl: 'https://x.exemplo.com.br', apiKey: 'FAKE', instancia: 'i' }, {
      fetch: async () => ({ ok: false, status: 500, json: async () => ({}) }),
    });
    expect(await resolverPeloServidor('NADA', proprios, quebrado)).toEqual({ situacao: 'pendente', detalhe: 'servidor_falhou' });
  });

  it('formato da 2.4.0 guardado (remoteJid telefone, remoteJidAlt @lid) também revela', () => {
    expect(telefoneRevelado(registro({ remoteJid: `${CLIENTE}@s.whatsapp.net`, remoteJidAlt: LID, fromMe: false }), LID)).toBe(CLIENTE);
    expect(telefoneRevelado(registro({ remoteJid: `${CLIENTE}@s.whatsapp.net`, remoteJidAlt: LID, fromMe: true }), LID)).toBeNull();
  });

  it('grupo guardado: sem solução, não vira contato', async () => {
    const { deps } = evolutionFalso([registro({ id: 'G1', remoteJid: '120363000000000000@g.us', fromMe: true })]);
    const r = await resolverPeloServidor('G1', proprios, deps);
    expect(r.situacao === 'sem_solucao' && r.detalhe).toBe('grupo');
  });
});

describe('WAHA: quem escreveu', () => {
  it('@c.us é o telefone', () => {
    expect(remetenteWaha({ from: `${CLIENTE}@c.us` })).toEqual({ ok: true, telefone: CLIENTE, tipoDoEndereco: 'pessoa' });
  });
  it('@lid sem telefone explícito: ignorado, NUNCA os dígitos do @lid (antes virava telefone)', () => {
    const r = remetenteWaha({ from: LID, _data: {} });
    expect(r).toEqual({ ok: false, motivo: 'lid_sem_telefone', tipoDoEndereco: 'lid' });
  });
  it('@lid com remoteJidAlt de telefone (NOWEB): o telefone', () => {
    expect(remetenteWaha({ from: LID, _data: { key: { remoteJidAlt: `${CLIENTE}@s.whatsapp.net` } } }))
      .toEqual({ ok: true, telefone: CLIENTE, tipoDoEndereco: 'lid' });
  });
  it('grupo, canal e status são ignorados com o motivo', () => {
    expect(remetenteWaha({ from: '120363000000000000@g.us' })).toMatchObject({ ok: false, motivo: 'grupo' });
    expect(remetenteWaha({ from: '120363000000000000@newsletter' })).toMatchObject({ ok: false, motivo: 'canal' });
    expect(remetenteWaha({ from: 'status@broadcast' })).toMatchObject({ ok: false, motivo: 'status' });
    expect(remetenteWaha({})).toMatchObject({ ok: false, motivo: 'sem_remetente' });
  });
});

describe('Meta: pessoa com nome de usuário (sem telefone)', () => {
  // Formato da documentação de nomes de usuário: sem from/wa_id, com BSUID.
  const value = {
    messaging_product: 'whatsapp',
    metadata: { display_phone_number: '5585999990000', phone_number_id: 'FAKE_PNID' },
    contacts: [{ profile: { username: 'pessoa.inventada' }, user_id: 'BR.FAKE0000000000001' }],
    messages: [{ from_user_id: 'BR.FAKE0000000000001', id: 'wamid.FAKE1', timestamp: '1798668060', type: 'text', text: { body: 'texto inventado' } }],
  };
  it('o BSUID vem de from_user_id', () => {
    expect(bsuidDaMensagemMeta(value, value.messages[0])).toBe('BR.FAKE0000000000001');
  });
  it('sem from_user_id, o user_id do único contato sem telefone', () => {
    expect(bsuidDaMensagemMeta(value, { ...value.messages[0], from_user_id: undefined })).toBe('BR.FAKE0000000000001');
  });
  it('com telefone, nada de BSUID inventado', () => {
    const comTelefone = { contacts: [{ wa_id: CLIENTE, user_id: 'BR.FAKE2' }] };
    expect(bsuidDaMensagemMeta(comTelefone, { from_user_id: undefined })).toBeNull();
  });
});
