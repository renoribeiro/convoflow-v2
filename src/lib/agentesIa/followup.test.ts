/**
 * O follow up do Agente de IA: quando a mensagem pode sair, quando espera e
 * quando para (supabase/functions/_shared/ia/followup.ts). Quem inscreve é o
 * banco: docs/teste_agentes_ia_fase4.sql.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MOTIVOS,
  conferirFollowup,
  decidirFollowup,
  proximaHoraBoa,
  type ContextoDoFollowup,
} from '../../../supabase/functions/_shared/ia/followup.ts';
import { isFreeFormBlocked } from '../../../supabase/functions/_shared/followup-logic.ts';

// Quarta, 14h em São Paulo.
const AGORA = new Date('2026-12-09T17:00:00Z');
const ha = (horas: number) => new Date(AGORA.getTime() - horas * 3_600_000).toISOString();
const SEQ = 'aaaaaaaa-0000-4000-8000-000000000401';
const INSCRICAO = { sequence_id: SEQ, enrolled_at: ha(24) };

type Mudar = Partial<Omit<ContextoDoFollowup, 'agente'>> & { agente?: Partial<NonNullable<ContextoDoFollowup['agente']>> | null };
const contexto = ({ agente, ...resto }: Mudar = {}): ContextoDoFollowup => ({
  ia_ligada: true,
  bloqueios: [],
  canal: 'whatsapp',
  contato_bloqueado: false,
  chatbot: false,
  estado: 'agente',
  pausado: false,
  humano_ultimo: null,
  cliente_ultimo: ha(25),
  fuso: 'America/Sao_Paulo',
  conhecimento: 'Corte: R$ 50. Entregamos em 2 dias.',
  agente:
    agente === null
      ? null
      : { id: 'ag', ligado: true, modo_sugestao: false, site: 'loja.example', followup_ligado: true, followup_sequencia_id: SEQ, ...agente },
  ...resto,
});
const decidir = (mudar: Mudar = {}, agora = AGORA) => decidirFollowup(contexto(mudar), INSCRICAO, agora);

describe('pode sair agora?', () => {
  it('tudo em ordem, de dia: envia', () => {
    expect(decidir()).toEqual({ faz: 'enviar' });
  });

  it('sem resposta do banco: para', () => {
    expect(decidirFollowup(null, INSCRICAO, AGORA)).toEqual({ faz: 'parar', motivo: MOTIVOS.desligado });
  });

  it.each<[string, Mudar, string]>([
    ['o agente foi apagado ou saiu do número', { agente: null }, MOTIVOS.desligado],
    ['o agente foi desligado', { agente: { ligado: false } }, MOTIVOS.desligado],
    ['o follow up foi desligado', { agente: { followup_ligado: false } }, MOTIVOS.desligado],
    ['a Loja trocou a sequência', { agente: { followup_sequencia_id: 'outra' } }, MOTIVOS.desligado],
    ['modo sugestão', { agente: { modo_sugestao: true } }, MOTIVOS.desligado],
    ['Instagram', { canal: 'instagram' }, MOTIVOS.desligado],
    ['a IA foi desligada', { ia_ligada: false }, MOTIVOS.bloqueado],
    ['a IA sem resposta', { ia_ligada: null }, MOTIVOS.bloqueado],
    ['a Loja chegou no limite de gasto', { bloqueios: ['teto_atingido'] }, MOTIVOS.bloqueado],
    ['o contato pediu para parar', { contato_bloqueado: true }, MOTIVOS.contato],
    ['não sei se o contato pediu para parar', { contato_bloqueado: null }, MOTIVOS.contato],
    ['a conversa foi passada para uma pessoa', { estado: 'com_pessoa' }, MOTIVOS.pessoa],
    ['alguém pausou o agente', { pausado: true }, MOTIVOS.pessoa],
    ['uma pessoa escreveu depois da inscrição', { humano_ultimo: ha(20) }, MOTIVOS.pessoa],
    ['uma pessoa escreveu há pouco', { humano_ultimo: ha(1) }, MOTIVOS.pessoa],
    ['o cliente respondeu', { cliente_ultimo: ha(3) }, MOTIVOS.respondeu],
    ['a conversa está com o chatbot', { chatbot: true }, MOTIVOS.chatbot],
  ])('%s: para', (_nome, mudar, motivo) => {
    expect(decidir(mudar)).toEqual({ faz: 'parar', motivo });
  });

  it('a pessoa que escreveu antes da inscrição, há muito tempo, não atrapalha', () => {
    expect(decidir({ humano_ultimo: ha(48) })).toEqual({ faz: 'enviar' });
  });

  it('nada do que para vira espera: de madrugada, quem tem de parar para', () => {
    expect(decidir({ contato_bloqueado: true }, new Date('2026-12-09T05:00:00Z'))).toEqual({ faz: 'parar', motivo: MOTIVOS.contato });
  });

  it('nenhum motivo que a pessoa lê tem hífen ou travessão', () => {
    for (const m of Object.values(MOTIVOS)) expect(m).not.toMatch(/[-‐‑‒–—―]/);
  });
});

describe('das 8 às 20 horas da Loja', () => {
  const hora = (utc: string, fuso = 'America/Sao_Paulo') => proximaHoraBoa(new Date(utc), fuso)?.toISOString() ?? null;

  it.each([
    ['às 7h59: espera até as 8', '2026-12-09T10:59:00Z', '2026-12-09T11:00:00.000Z'],
    ['às 8h: sai', '2026-12-09T11:00:00Z', null],
    ['às 19h59: sai', '2026-12-09T22:59:00Z', null],
    ['às 20h: espera até as 8 do outro dia', '2026-12-09T23:00:00Z', '2026-12-10T11:00:00.000Z'],
    ['às 3h da manhã: espera até as 8', '2026-12-09T06:00:00Z', '2026-12-09T11:00:00.000Z'],
  ])('%s', (_nome, quando, esperado) => {
    expect(hora(quando)).toBe(esperado);
  });

  it('vale o fuso da Loja; fuso estragado vale o de São Paulo', () => {
    expect(hora('2026-12-09T11:30:00Z', 'America/Manaus')).toBe('2026-12-09T12:00:00.000Z');
    expect(hora('2026-12-09T11:30:00Z', 'Lugar/Nenhum')).toBeNull();
    expect(hora('2026-12-09T11:30:00Z', '')).toBeNull();
  });

  it('a decisão de esperar leva a hora', () => {
    expect(decidir({}, new Date('2026-12-10T01:00:00Z'))).toEqual({ faz: 'adiar', ate: new Date('2026-12-10T11:00:00Z') });
  });
});

describe('a mesma conferência das respostas', () => {
  it.each([
    ['Ainda posso ajudar?', null],
    ['O corte sai por R$ 50. Quer marcar?', null],
    ['Veja em https://loja.example/cortes', null],
    ['Corte por R$ 35 só hoje', 'preço'],
    ['Pague com a chave pix da Loja', 'PIX'],
    ['Veja em https://outro.example.com/x', 'link'],
    ['Aqui é gente de verdade: sou uma pessoa da equipe', 'pessoa'],
  ])('%s', (texto, pedaco) => {
    const r = conferirFollowup(texto, contexto());
    if (pedaco === null) expect(r).toBeNull();
    else {
      expect(r).toContain(pedaco);
      expect(r).toMatch(/^A mensagem/);
    }
  });

  it('sem site e sem nada ensinado, link e preço não saem', () => {
    const c = contexto({ conhecimento: null, agente: { site: null } });
    expect(conferirFollowup('Corte: R$ 50', c)).not.toBeNull();
    expect(conferirFollowup('loja.example.com', c)).not.toBeNull();
    expect(conferirFollowup('Oi, tudo bem?', c)).toBeNull();
  });
});

describe('quem manda a mensagem (process-followup-dispatch)', () => {
  const fonte = fs.readFileSync(path.resolve(__dirname, '../../../supabase/functions/process-followup-dispatch/index.ts'), 'utf8');

  it('só mexe na inscrição do agente: a da equipe segue como sempre', () => {
    expect(fonte).toContain('if (enr.agente_ia_id) {');
    expect(fonte).toContain('let doAgente: ContextoDoFollowup | null = null');
    expect(fonte.match(/agente_ia_followup_contexto/g)).toHaveLength(1);
  });

  it('confere antes de criar tarefa e antes de mandar; sem resposta do banco, não manda', () => {
    const decide = fonte.indexOf('decidirFollowup(doAgente');
    expect(decide).toBeGreaterThan(0);
    expect(fonte.indexOf("step.action_type === 'manual_task'")).toBeGreaterThan(decide);
    const confere = fonte.indexOf('conferirFollowup(texto');
    expect(confere).toBeGreaterThan(decide);
    expect(fonte.indexOf('await sendWhatsApp(supabase, instanceRow, phone, {\n            messageBody: step.message_body'.replace(/\n/g, fonte.includes('\r\n') ? '\r\n' : '\n'))).toBeGreaterThan(confere);
    expect(fonte).toMatch(/if \(ctxError\) \{[\s\S]{0,200}?continue/);
  });

  it('número oficial fora das 24 horas: texto livre não sai, modelo aprovado sai', () => {
    expect(isFreeFormBlocked({ isOfficial: true, isTemplate: false, inWindow: false })).toBe(true);
    expect(isFreeFormBlocked({ isOfficial: true, isTemplate: false, inWindow: true })).toBe(false);
    expect(isFreeFormBlocked({ isOfficial: true, isTemplate: true, inWindow: false })).toBe(false);
    expect(isFreeFormBlocked({ isOfficial: false, isTemplate: false, inWindow: false })).toBe(false);
    // A regra fica dentro do envio, que é um só para a equipe e para o agente.
    expect(fonte.match(/async function sendWhatsApp/g)).toHaveLength(1);
    expect(fonte.match(/isFreeFormBlocked\(\{/g)).toHaveLength(1);
  });
});
