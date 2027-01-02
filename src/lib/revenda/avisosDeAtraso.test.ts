/**
 * Os emails da tolerância da Revenda (F5): o texto de cada aviso e a rodada
 * (reserva, ensaio, falha que tenta de novo, sem destino). O banco que decide
 * o que está devido é provado em docs/teste_revenda_bloqueio.sql (grupo V).
 */
import { describe, expect, it, vi } from 'vitest';
import {
  SemComoEnviar,
  dataBr,
  destinosDoAviso,
  emailDoAviso,
  enviarAvisosPendentes,
  type AvisoDevido,
} from '../../../supabase/functions/_shared/avisos-de-atraso.ts';
import { transporteDeEmail } from '../../../supabase/functions/_shared/envio-de-email.ts';

const CTX = { supabaseUrl: 'https://projeto-teste.supabase.co', siteConvoFlow: 'https://site-teste.example' };
const REVENDA = 'aaaaaaaa-0000-4000-8000-0000000000a1';

const aviso = (extra: Partial<AvisoDevido> = {}): AvisoDevido => ({
  revenda_id: REVENDA,
  atraso_numero: 1,
  dia: 1,
  em_atraso_desde: '2026-11-26',
  dias_de_atraso: 1,
  bloqueia_em: '2026-12-04',
  contas_afetadas: 2,
  marca_ativa: true,
  nome: 'Alfa Atende',
  logo_path: `${REVENDA}/logo.png`,
  cor_primaria: '#1d4ed8',
  cor_secundaria: '#f59e0b',
  email_suporte: 'suporte@alfa.revenda-teste.example',
  ...extra,
});

describe('o email do aviso', () => {
  it('dia 1: com a marca da Revenda, as datas e as Contas afetadas', () => {
    const e = emailDoAviso(aviso(), CTX)!;
    expect(e.para).toBe('suporte@alfa.revenda-teste.example');
    expect(e.assunto).toBe('Alfa Atende: pagamento em atraso, seus clientes funcionam até 03/12/2026');
    expect(e.html).toContain(`${CTX.supabaseUrl}/storage/v1/object/public/marcas/${REVENDA}/logo.png`);
    expect(e.texto).toContain('em atraso desde 26/11/2026');
    expect(e.texto).toContain('até 03/12/2026 (faltam 6 dias)');
    expect(e.texto).toContain('a partir de 04/12/2026 2 Contas de cliente ficam bloqueadas');
    expect(e.texto).toContain('Equipe ConvoFlow · contato@convoflow.com.br');
  });

  it('dia 7: o último dia', () => {
    const e = emailDoAviso(aviso({ dia: 7, dias_de_atraso: 7 }), CTX)!;
    expect(e.assunto).toBe('Alfa Atende: hoje é o último dia antes do bloqueio dos seus clientes');
    expect(e.texto).toContain('Último dia antes do bloqueio');
    expect(e.texto).toContain('Hoje é o último dia de tolerância');
  });

  it('dia 5 com uma Conta só: singular e um dia de folga a mais', () => {
    const e = emailDoAviso(aviso({ dia: 5, dias_de_atraso: 6, contas_afetadas: 1 }), CTX)!;
    expect(e.texto).toContain('(falta 1 dia)');
    expect(e.texto).toContain('1 Conta de cliente fica bloqueada');
  });

  it('marca desligada: o desenho do ConvoFlow, mesmo destino', () => {
    const e = emailDoAviso(aviso({ marca_ativa: false }), CTX)!;
    expect(e.html).not.toContain('/storage/v1/object/public/marcas/');
    expect(e.html).toContain('Convo<span');
  });

  it('sem email de suporte válido: nada a enviar', () => {
    expect(emailDoAviso(aviso({ email_suporte: null }), CTX)).toBeNull();
    expect(emailDoAviso(aviso({ email_suporte: 'sem arroba' }), CTX)).toBeNull();
    expect(emailDoAviso(aviso({ email_suporte: 'a@b.example, c@d.example' }), CTX)).toBeNull();
  });

  it('nome da marca escapado no HTML; sem hífen nem travessão no texto', () => {
    const e = emailDoAviso(aviso({ nome: 'Alfa <b>x</b>' }), CTX)!;
    expect(e.html).not.toContain('<b>x</b>');
    const limpo = emailDoAviso(aviso(), CTX)!;
    expect(limpo.texto.replace(/https?:\S+/g, '')).not.toMatch(/[–—]| - /);
  });

  it('data brasileira', () => {
    expect(dataBr('2026-01-09')).toBe('09/01/2026');
  });
});

/** Banco de mentira: o que revendas_para_avisar devolve e o que foi reservado. */
function banco(devidos: AvisoDevido[]) {
  const reservas = new Map<string, string>();
  const chamadas: string[] = [];
  return {
    reservas,
    chamadas,
    rpc(fn: string, args: Record<string, unknown> = {}) {
      chamadas.push(fn);
      const chave = `${args.p_revenda_id}:${args.p_atraso_numero}:${args.p_dia}`;
      if (fn === 'revendas_para_avisar') return Promise.resolve({ data: devidos, error: null });
      if (fn === 'revenda_aviso_reservar') {
        if (reservas.has(chave)) return Promise.resolve({ data: false, error: null });
        reservas.set(chave, 'enviando');
        return Promise.resolve({ data: true, error: null });
      }
      if (fn === 'revenda_aviso_concluir') {
        if (args.p_resultado === 'falhou') reservas.delete(chave);
        else reservas.set(chave, String(args.p_resultado));
        return Promise.resolve({ data: null, error: null });
      }
      return Promise.resolve({ data: null, error: { message: 'desconhecida' } });
    },
  };
}

describe('a rodada dos avisos', () => {
  it('ensaio: guarda o email com o remetente do ConvoFlow e fecha a reserva', async () => {
    const db = banco([aviso()]);
    const guardados: string[] = [];
    const enviar = transporteDeEmail((k) => (k === 'EMAIL_ENSAIO' ? '1' : undefined), async (_n, c) => {
      guardados.push(c);
    });
    const r = await enviarAvisosPendentes({ db, ctx: CTX, remetente: 'ConvoFlow <acesso@convoflow.example>', enviar });
    expect(r).toMatchObject({ devidos: 1, ensaio: 1, falhas: 0 });
    expect(db.reservas.get(`${REVENDA}:1:1`)).toBe('ensaio');
    expect(guardados).toHaveLength(1);
    const guardado = JSON.parse(guardados[0] ?? '{}');
    expect(guardado.de).toBe('ConvoFlow <acesso@convoflow.example>');
    expect(guardado.para).toEqual(['suporte@alfa.revenda-teste.example']);
  });

  it('já reservado por outra rodada: não envia de novo', async () => {
    const db = banco([aviso()]);
    db.reservas.set(`${REVENDA}:1:1`, 'enviando');
    const enviar = vi.fn();
    const r = await enviarAvisosPendentes({ db, ctx: CTX, remetente: 'x@convoflow.example', enviar });
    expect(r).toMatchObject({ ja_reservados: 1, enviados: 0 });
    expect(enviar).not.toHaveBeenCalled();
  });

  it('envio que falha solta a reserva (a próxima rodada tenta de novo)', async () => {
    const db = banco([aviso()]);
    const enviar = vi.fn().mockRejectedValue(new Error('provedor fora do ar'));
    const r = await enviarAvisosPendentes({ db, ctx: CTX, remetente: 'x@convoflow.example', enviar });
    expect(r).toMatchObject({ falhas: 1 });
    expect(db.reservas.has(`${REVENDA}:1:1`)).toBe(false);
  });

  it('sem email de suporte: fecha como sem destino, sem enviar', async () => {
    const db = banco([aviso({ email_suporte: null })]);
    const enviar = vi.fn();
    const r = await enviarAvisosPendentes({ db, ctx: CTX, remetente: 'x@convoflow.example', enviar });
    expect(r).toMatchObject({ sem_destino: 1 });
    expect(db.reservas.get(`${REVENDA}:1:1`)).toBe('sem_destino');
    expect(enviar).not.toHaveBeenCalled();
  });

  it('envio de verdade (Resend): conta como enviado', async () => {
    const db = banco([aviso(), aviso({ revenda_id: 'aaaaaaaa-0000-4000-8000-0000000000b1', dia: 5 })]);
    const enviar = vi.fn().mockResolvedValue('re_id_falso');
    const r = await enviarAvisosPendentes({ db, ctx: CTX, remetente: 'x@convoflow.example', enviar });
    expect(r).toMatchObject({ devidos: 2, enviados: 2 });
  });

  it('sem provedor ou sem remetente: recusa antes de reservar qualquer aviso', async () => {
    const db = banco([aviso()]);
    await expect(enviarAvisosPendentes({ db, ctx: CTX, remetente: 'x@convoflow.example', enviar: null })).rejects.toBeInstanceOf(SemComoEnviar);
    await expect(enviarAvisosPendentes({ db, ctx: CTX, remetente: '', enviar: vi.fn() })).rejects.toBeInstanceOf(SemComoEnviar);
    expect(db.chamadas).toEqual([]);
  });
});

describe('para quem vai o aviso (F7: também os logins da Revenda)', () => {
  it('suporte e logins ativos, sem repetir e em minúsculas, num email só', () => {
    const a = aviso({ emails_logins: ['revenda.alfa@revenda-teste.example', 'SUPORTE@alfa.revenda-teste.example', 'Revenda.Alfa.Dois@revenda-teste.example'] });
    expect(destinosDoAviso(a)).toEqual([
      'suporte@alfa.revenda-teste.example', 'revenda.alfa@revenda-teste.example', 'revenda.alfa.dois@revenda-teste.example',
    ]);
    const e = emailDoAviso(a, CTX)!;
    expect(e.destinos).toHaveLength(3);
    expect(e.texto).toContain('o seu login no painel da Revenda');
  });

  it('sem suporte válido, mas com login: vai para o login', () => {
    const e = emailDoAviso(aviso({ email_suporte: 'quebrado', emails_logins: ['revenda.alfa@revenda-teste.example'] }), CTX)!;
    expect(e.destinos).toEqual(['revenda.alfa@revenda-teste.example']);
    expect(e.para).toBe('revenda.alfa@revenda-teste.example');
  });

  it('nem suporte nem login: sem destino', () => {
    expect(emailDoAviso(aviso({ email_suporte: null, emails_logins: [] }), CTX)).toBeNull();
    expect(emailDoAviso(aviso({ email_suporte: null, emails_logins: null }), CTX)).toBeNull();
  });

  it('a rodada manda para todos os destinos de uma vez, com a marca da Revenda', async () => {
    const enviados: Array<{ para: string[]; html: string; assunto: string }> = [];
    const db = {
      rpc: vi.fn(async (fn: string) => {
        if (fn === 'revendas_para_avisar') {
          return { data: [aviso({ emails_logins: ['revenda.alfa@revenda-teste.example'] })], error: null };
        }
        return { data: true, error: null };
      }),
    };
    const r = await enviarAvisosPendentes({
      db, ctx: CTX, remetente: 'ConvoFlow <avisos@site-teste.example>',
      enviar: async (e) => { enviados.push(e); return 'id-1'; },
    });
    expect(r.enviados).toBe(1);
    const e = enviados[0]!;
    expect(e.para).toEqual(['suporte@alfa.revenda-teste.example', 'revenda.alfa@revenda-teste.example']);
    expect(e.html).toContain(`${REVENDA}/logo.png`);
    expect(e.assunto).toContain('Alfa Atende');
    expect(`${e.assunto} ${e.html}`).not.toMatch(/Beta/);
  });
});
