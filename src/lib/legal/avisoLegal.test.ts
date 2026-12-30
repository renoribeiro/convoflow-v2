/**
 * Os avisos de mudança nos Termos e na Política (registro em avisoDosTermos.ts).
 *
 *   1. As datas: 30 dias certos entre o aviso e a validade, escritas igual nas
 *      páginas, na faixa e no email.
 *   2. O email: o texto combinado, os dois links e para onde vai a resposta.
 *   3. O envio: primeiro o teste, depois espera, depois um por Conta. Nunca
 *      dois para a mesma Conta; nenhum endereço no que é registrado.
 *
 * O lado do banco está em docs/teste_aviso_legal.sql.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AVISOS_DOS_TERMOS, avisoDoDia, avisoPelaChave, dataBR, fraseDaFaixa } from './avisoDosTermos';
import { dataPorExtenso } from './versions';
import {
  CAIXA_DO_TESTE,
  NOME_DO_REMETENTE,
  RESPONDER_PARA,
  TETO_POR_DISPARO,
  diaDeBrasilia,
  impressaoDoEmail,
  montarEmailDoAviso,
  remetenteDoAviso,
  rodarAvisoLegal,
  type AvisoLegal,
  type DepsDoAviso,
  type EmailDoAviso,
} from '../../../supabase/functions/_shared/aviso-legal.ts';
import { sendViaResend } from '../../../supabase/functions/_shared/report-core.ts';

const AVISO = avisoPelaChave('termos-2026-12-10')!;
const CHAVE_DO_AVISO = AVISO.chave;
const DATA_DO_AVISO = AVISO.dataDoAviso;
const VALE_DESDE = AVISO.valeDesde;
const NO_DIA = new Date(`${DATA_DO_AVISO}T15:00:00-03:00`);

describe('as datas', () => {
  it.each(AVISOS_DOS_TERMOS.map((a) => [a.chave, a] as const))('%s: os textos passam a valer 30 dias depois do aviso', (_c, a) => {
    const dias = (Date.parse(a.valeDesde) - Date.parse(a.dataDoAviso)) / 86_400_000;
    expect(dias).toBe(30);
  });

  it('cada dia tem no máximo um aviso, e a chave diz o dia', () => {
    const dias = AVISOS_DOS_TERMOS.map((a) => a.dataDoAviso);
    expect(new Set(dias).size).toBe(dias.length);
    for (const a of AVISOS_DOS_TERMOS) {
      expect(a.chave).toBe(`termos-${a.dataDoAviso}`);
      expect(avisoDoDia(a.dataDoAviso)).toBe(a);
    }
    expect(avisoDoDia('2026-12-11')).toBeNull();
  });

  it('dd/mm/aaaa, sem o fuso mudar o dia', () => {
    expect(dataBR('2027-01-09')).toBe('09/01/2027');
    expect(() => dataBR('09/01/2027')).toThrow();
    expect(fraseDaFaixa(AVISO)).toContain('passam a valer em 09/01/2027.');
  });

  it('o dia é o de Brasília, não o de UTC', () => {
    expect(diaDeBrasilia(new Date('2026-12-11T02:30:00Z'))).toBe('2026-12-10');
    expect(diaDeBrasilia(new Date('2026-12-11T03:00:00Z'))).toBe('2026-12-11');
  });
});

describe('o email', () => {
  const { subject, html, text } = montarEmailDoAviso(AVISO);

  it('o assunto e o texto combinados, sem hífen nem travessão', () => {
    expect(subject).toBe('Atualizamos os Termos de Uso e a Política de Privacidade');
    for (const corpo of [html, text]) {
      expect(corpo).toContain(
        'Olá! Atualizamos os Termos de Uso e a Política de Privacidade do ConvoFlow para incluir o novo Agente de IA, um complemento opcional que responde clientes pelo WhatsApp com o conhecimento que a sua Loja ensinar.',
      );
      expect(corpo).toContain('Nada muda para quem não usar o complemento. As novas versões passam a valer em 09/01/2027.');
      expect(corpo).toContain('Se tiver dúvidas, é só responder este email.');
    }
    expect(`${subject} ${text.replace(/https?:\S+/g, '')}`).not.toMatch(/[-–—]/);
  });

  it('os dois links levam à versão que o aviso anuncia', () => {
    expect(html).toContain('href="https://www.convoflow.com.br/terms-of-service?versao=2026-12-10"');
    expect(html).toContain('href="https://www.convoflow.com.br/privacy-policy?versao=2026-12-10"');
    expect(text).toContain('https://www.convoflow.com.br/terms-of-service?versao=2026-12-10');
    expect(text).toContain('https://www.convoflow.com.br/privacy-policy?versao=2026-12-10');
  });

  it.each(AVISOS_DOS_TERMOS.map((a) => [a.chave, a] as const))('%s: sem hífen nem travessão em nenhum texto', (_c, a) => {
    const textos = [
      a.faixa,
      a.assunto,
      a.emailAbertura,
      ...a.emailDetalhes,
      ...(a.emailEmTopicos?.explicam ?? []).flatMap((t) => [t.rotulo, t.texto]),
      ...(a.emailEmTopicos?.datas ?? []).map((d) => d.texto),
      a.emailEmTopicos?.depoisDosLinks ?? '',
    ];
    for (const t of textos) expect(t).not.toMatch(/[-–—]/);
  });
});

describe('o aviso de 29/12/2026 (terceira versão)', () => {
  const terceiro = avisoPelaChave('termos-2026-12-29')!;
  const { subject, html, text } = montarEmailDoAviso(terceiro);

  it('aviso em 29/12/2026, vale em 28/01/2027, faixa para os três cargos', () => {
    expect(terceiro).toMatchObject({ dataDoAviso: '2026-12-29', valeDesde: '2027-01-28' });
    expect([...terceiro.cargosDaFaixa].sort()).toEqual(['atendente', 'gerente', 'gestor']);
    expect(avisoDoDia('2026-12-29')?.chave).toBe('termos-2026-12-29');
  });

  it('o email em tópicos, exatamente como sai (texto puro)', () => {
    expect(subject).toBe('Nova atualização dos Termos de Uso e da Política de Privacidade');
    expect(text).toBe(
      [
        'Olá! Atualizamos de novo os Termos de Uso e a Política de Privacidade do ConvoFlow, para explicar com mais detalhe o que o sistema já faz hoje. Os preços não mudam.',
        '',
        'O que os textos novos explicam:',
        '• Boleto: prazo para pagar, atraso, suspensão e devolução.',
        '• Cancelamento: o que acontece quando há mensalidade em atraso ou quando a assinatura é cancelada por falta de pagamento.',
        '• Lojas adicionais: a Loja contratada no meio do ciclo é cobrada só pelos dias que faltam, na fatura seguinte. Para reduzir, escreva para contato@convoflow.com.br.',
        '• WhatsApp oficial: a Meta cobra pelas mensagens direto de você, pelas regras dela, fora do ConvoFlow.',
        '• Agente de IA: os fornecedores de inteligência artificial não usam as conversas para treinar modelos. Isso vale sempre, e não só no serviço pago, como dizia a versão anterior.',
        '• Dados: a lista completa dos serviços que recebem dados, as mensagens diretas do Instagram e o que o servidor da conexão por QR Code guarda.',
        '',
        'Quando passa a valer:',
        '• 09/01/2027: a versão anunciada em 10/12/2026, com o Agente de IA.',
        '• 28/01/2027: as versões novas deste aviso.',
        '',
        'Leia os textos completos:',
        'Termos de Uso: https://www.convoflow.com.br/terms-of-service?versao=2026-12-29',
        'Política de Privacidade: https://www.convoflow.com.br/privacy-policy?versao=2026-12-29',
        '',
        'No topo da página deve aparecer a data de 29 de dezembro de 2026. Se aparecer outra data, atualize a página.',
        '',
        'Se tiver dúvidas, é só responder este email.',
      ].join('\n'),
    );
  });

  it('a frase depois dos links cita a data que o topo das duas páginas mostra', () => {
    const frase = terceiro.emailEmTopicos!.depoisDosLinks!;
    expect(frase).toBe(
      'No topo da página deve aparecer a data de 29 de dezembro de 2026. Se aparecer outra data, atualize a página.',
    );
    // PaginaLegal.tsx: "Última atualização: {dataPorExtenso(versao)}".
    expect(frase).toContain(`a data de ${dataPorExtenso(terceiro.versaoDosTermos)}.`);
    expect(frase).toContain(`a data de ${dataPorExtenso(terceiro.versaoDaPolitica)}.`);
    // No HTML, logo depois do link da Política e antes do fecho.
    const semTags = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    const iPolitica = semTags.indexOf('Política de Privacidade', semTags.indexOf('Leia os textos completos:'));
    const iFrase = semTags.indexOf(frase);
    expect(iPolitica).toBeGreaterThan(0);
    expect(iFrase).toBeGreaterThan(iPolitica);
    expect(semTags.indexOf('Se tiver dúvidas, é só responder este email.')).toBeGreaterThan(iFrase);
  });

  it('o aviso de 10/12, que já saiu, não ganha a frase', () => {
    expect(montarEmailDoAviso(AVISO).text).not.toContain('No topo da página');
  });

  it('as datas da lista são as do registro: a do aviso de 10/12 e a deste', () => {
    const datas = terceiro.emailEmTopicos!.datas.map((d) => d.dia);
    expect(datas).toEqual([AVISO.valeDesde, terceiro.valeDesde]);
    expect(terceiro.emailDetalhes).toEqual([]);
  });

  it('o HTML tem o mesmo texto, em listas, e lê no celular', () => {
    expect(html).toContain('<meta name="viewport" content="width=device-width,initial-scale=1">');
    expect(html).toContain('max-width:600px');
    expect(html).toContain('font-size:16px');
    expect(html).toContain('<strong>WhatsApp oficial:</strong> a Meta cobra pelas mensagens direto de você, pelas regras dela, fora do ConvoFlow.');
    expect(html).toContain('<strong>28/01/2027:</strong> as versões novas deste aviso.');
    const semTags = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    for (const t of terceiro.emailEmTopicos!.explicam) expect(semTags).toContain(`${t.rotulo}: ${t.texto}`);
    expect(semTags).toContain(terceiro.emailAbertura);
    expect(semTags).toContain('Se tiver dúvidas, é só responder este email.');
  });

  it('não repete a frase do aviso anterior', () => {
    expect(text).not.toContain('Nada muda para quem não usar o complemento');
  });

  it('faixa curta (decidida em 22/12/2026), com "Valem a partir de"; o email fica com a frase longa', () => {
    expect(fraseDaFaixa(terceiro)).toBe(
      'Atualizamos de novo os Termos de Uso e a Política de Privacidade do ConvoFlow: boleto, cancelamento com ' +
        'mensalidade em atraso, lojas adicionais, cobrança da Meta, Instagram, serviços que recebem dados e ' +
        'mensagens guardadas na conexão por QR Code. Valem a partir de 28/01/2027.',
    );
    expect(text).not.toContain('Valem a partir de');
    // O aviso de 10/12 já saiu: a faixa dele não muda.
    expect(fraseDaFaixa(AVISO)).toBe(
      'Atualizamos os Termos de Uso e a Política de Privacidade do ConvoFlow para incluir o novo Agente de IA, ' +
        'um complemento opcional. Nada muda para quem não usar o complemento. As novas versões passam a valer em 09/01/2027.',
    );
  });

  it('faixa e email citam as lojas adicionais (4.1) e a cobrança da Meta (4.7)', () => {
    expect(terceiro.faixa).toContain('lojas adicionais, cobrança da Meta');
    expect(text).toContain('a Loja contratada no meio do ciclo é cobrada só pelos dias que faltam, na fatura seguinte');
    expect(text).toContain('Para reduzir, escreva para contato@convoflow.com.br.');
    expect(text).toContain('a Meta cobra pelas mensagens direto de você, pelas regras dela, fora do ConvoFlow');
    // A Meta cobra por mensagem desde 01/07/2025: nada de cobrança por conversa.
    expect(`${terceiro.faixa} ${text}`).not.toMatch(/por conversa|cobra as conversas|cobra pelas conversas/);
  });

  it('o email conta que a regra de não treinar com as conversas deixou de depender do serviço pago', () => {
    expect(text).toContain(
      '• Agente de IA: os fornecedores de inteligência artificial não usam as conversas para treinar modelos. Isso vale sempre, e não só no serviço pago, como dizia a versão anterior.',
    );
    expect(terceiro.faixa).not.toMatch(/intelig|Agente/);
  });

  it('os links levam à terceira versão', () => {
    expect(html).toContain('href="https://www.convoflow.com.br/terms-of-service?versao=2026-12-29"');
    expect(html).toContain('href="https://www.convoflow.com.br/privacy-policy?versao=2026-12-29"');
  });
});

describe('o remetente (desde 29/12/2026)', () => {
  it('só o nome muda para "ConvoFlow"; o endereço é o mesmo do secret', () => {
    expect(NOME_DO_REMETENTE).toBe('ConvoFlow');
    expect(remetenteDoAviso('ConvoFlow Relatórios <relatorios@exemplo.com.br>')).toBe('ConvoFlow <relatorios@exemplo.com.br>');
    expect(remetenteDoAviso('"ConvoFlow Relatórios" <relatorios@exemplo.com.br>')).toBe('ConvoFlow <relatorios@exemplo.com.br>');
    expect(remetenteDoAviso('relatorios@exemplo.com.br')).toBe('ConvoFlow <relatorios@exemplo.com.br>');
    expect(remetenteDoAviso('  relatorios@exemplo.com.br  ')).toBe('ConvoFlow <relatorios@exemplo.com.br>');
  });

  it('formato desconhecido: null, e a função não envia', () => {
    for (const ruim of ['', 'ConvoFlow', 'ConvoFlow <>', 'a b@exemplo.com.br', 'Nome <relatorios@exemplo.com.br> sobra']) {
      expect(remetenteDoAviso(ruim)).toBeNull();
    }
  });

  it('a edge function manda com o remetente novo, e só ela (o secret não muda)', () => {
    const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
    const funcao = fs.readFileSync(path.join(raiz, 'supabase/functions/aviso-legal/index.ts'), 'utf8');
    expect(funcao).toContain('const remetente = remetenteDoAviso(from);');
    expect(funcao).toContain('sendViaResend({ apiKey, from: remetente, ...email })');
    expect(funcao).not.toMatch(/sendViaResend\(\{ apiKey, from, /);
  });
});

describe('a chave do email de teste', () => {
  const terceiro = avisoPelaChave('termos-2026-12-29')!;

  it('muda quando o texto muda (E2 do runbook repete o teste com outra chave)', async () => {
    const corpo = montarEmailDoAviso(terceiro);
    const enviados: EmailDoAviso[] = [];
    const deps = {
      agora: new Date('2026-12-29T15:00:00-03:00'),
      caixaDeTeste: ['dono@example.com'],
      lerAviso: async () => ({
        chave: terceiro.chave, data_do_aviso: terceiro.dataDoAviso, vale_desde: terceiro.valeDesde,
        teste_enviado_em: null, liberado_em: null,
      }),
      marcarTeste: async () => {},
      proximaConta: async () => null,
      marcarConta: async () => {},
      enviar: async (e: EmailDoAviso) => { enviados.push(e); },
      registrar: () => {},
      esperar: async () => {},
    } satisfies DepsDoAviso;
    const r = await rodarAvisoLegal(deps);
    expect(r).toEqual({ etapa: 'teste_enviado', impressao: impressaoDoEmail(corpo) });
    expect(enviados[0]!.idempotencyKey).toBe(`termos-2026-12-29/teste/${impressaoDoEmail(corpo)}`);
    // A chave do primeiro teste (03h57 UTC de 29/12) não volta.
    expect(enviados[0]!.idempotencyKey).not.toBe('termos-2026-12-29/teste');
    expect(impressaoDoEmail({ ...corpo, text: `${corpo.text} ` })).not.toBe(impressaoDoEmail(corpo));
    expect(impressaoDoEmail(corpo)).toMatch(/^[0-9a-f]{8}$/);
  });
});

describe('o pedido ao Resend', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('leva a resposta, o texto puro e a chave de idempotência', async () => {
    const fetchFalso = vi.fn(async (_url: string, _init: RequestInit) => new Response('{"id":"x"}', { status: 200 }));
    vi.stubGlobal('fetch', fetchFalso);
    await sendViaResend({
      apiKey: 'k', from: 'f', to: ['a@example.com'], subject: 's', html: '<p>h</p>',
      text: 'h', replyTo: RESPONDER_PARA, idempotencyKey: 'aviso/conta',
    });
    const init = fetchFalso.mock.calls[0]![1];
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe('aviso/conta');
    expect(JSON.parse(String(init.body))).toMatchObject({ reply_to: RESPONDER_PARA, text: 'h' });
  });

  it('quem não pede nada disso continua mandando o pedido de antes', async () => {
    const fetchFalso = vi.fn(async (_url: string, _init: RequestInit) => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchFalso);
    await sendViaResend({ apiKey: 'k', from: 'f', to: ['a@example.com'], subject: 's', html: 'h' });
    const init = fetchFalso.mock.calls[0]![1];
    expect(init.headers).toEqual({ Authorization: 'Bearer k', 'Content-Type': 'application/json' });
    expect(JSON.parse(String(init.body))).toEqual({ from: 'f', to: ['a@example.com'], subject: 's', html: 'h' });
  });
});

describe('o envio', () => {
  /** O banco de mentira, com as mesmas regras de aviso_legal_proxima_conta. */
  function cenario(aviso: Partial<AvisoLegal> | null = {}, opcoes: { falham?: string[]; agora?: Date; caixa?: string[] } = {}) {
    const linha: AvisoLegal | null = aviso && {
      chave: CHAVE_DO_AVISO,
      data_do_aviso: DATA_DO_AVISO,
      vale_desde: VALE_DESDE,
      teste_enviado_em: null,
      liberado_em: null,
      ...aviso,
    };
    const contas = ['conta1', 'conta2', 'conta3'];
    const envios = new Map<string, { situacao: string; tentativas: number }>();
    const emails: EmailDoAviso[] = [];
    const registros: unknown[][] = [];
    const deps: DepsDoAviso = {
      agora: opcoes.agora ?? NO_DIA,
      caixaDeTeste: opcoes.caixa ?? ['dono@example.com'],
      lerAviso: async () => linha,
      marcarTeste: async () => { linha!.teste_enviado_em = NO_DIA.toISOString(); },
      proximaConta: async () => {
        const proxima = contas
          .filter((c) => !envios.has(c) || (envios.get(c)!.situacao === 'falhou' && envios.get(c)!.tentativas < 3))
          .sort((a, b) => (envios.get(a)?.tentativas ?? 0) - (envios.get(b)?.tentativas ?? 0))[0];
        if (!proxima) return null;
        envios.set(proxima, { situacao: 'enviando', tentativas: (envios.get(proxima)?.tentativas ?? 0) + 1 });
        return { contaId: proxima, emails: [`${proxima}@example.com`] };
      },
      marcarConta: async (_chave, conta, situacao) => { envios.get(conta)!.situacao = situacao; },
      enviar: async (email) => {
        if (opcoes.falham?.includes(email.to[0]!)) throw new Error(`recusou ${email.to[0]}`);
        emails.push(email);
      },
      registrar: (...r) => { registros.push(r); },
      esperar: async () => {},
    };
    return { deps, emails, envios, registros, linha };
  }
  const LIBERADO = { teste_enviado_em: NO_DIA.toISOString(), liberado_em: NO_DIA.toISOString() };

  it('a primeira chamada manda só o teste, para a caixa do dono', async () => {
    const c = cenario();
    expect(await rodarAvisoLegal(c.deps)).toMatchObject({ etapa: 'teste_enviado' });
    expect(c.emails.map((e) => e.to)).toEqual([['dono@example.com']]);
    expect(c.emails[0]).toMatchObject({ ...montarEmailDoAviso(AVISO), replyTo: RESPONDER_PARA });
    expect(c.envios.size).toBe(0);
  });

  it('o email de teste vai só para contato@, fixo no código (não para o secret da policy-watch)', async () => {
    expect(CAIXA_DO_TESTE).toEqual(['contato@convoflow.com.br']);
    const c = cenario({}, { caixa: [...CAIXA_DO_TESTE] });
    await rodarAvisoLegal(c.deps);
    expect(c.emails.map((e) => e.to)).toEqual([['contato@convoflow.com.br']]);
  });

  it('"é só responder este email": a resposta vai para contato@, no teste e em cada Conta', async () => {
    expect(RESPONDER_PARA).toBe('contato@convoflow.com.br');
    const c = cenario(LIBERADO);
    await rodarAvisoLegal(c.deps);
    expect(c.emails.length).toBeGreaterThan(0);
    for (const e of c.emails) expect(e.replyTo).toBe('contato@convoflow.com.br');
    expect(montarEmailDoAviso(AVISO).text).toContain('Se tiver dúvidas, é só responder este email.');
  });

  it('com o teste enviado e sem liberar, nada sai, quantas vezes chamar', async () => {
    const c = cenario();
    await rodarAvisoLegal(c.deps);
    expect(await rodarAvisoLegal(c.deps)).toEqual({ etapa: 'aguardando_liberacao' });
    expect(c.emails).toHaveLength(1);
  });

  it('liberado: um email por Conta, e chamar de novo não manda outro', async () => {
    const c = cenario(LIBERADO);
    expect(await rodarAvisoLegal(c.deps)).toEqual({ etapa: 'envio', enviados: 3, falhas: 0 });
    expect(await rodarAvisoLegal(c.deps)).toEqual({ etapa: 'envio', enviados: 0, falhas: 0 });
    expect(c.emails.map((e) => e.to[0])).toEqual(['conta1@example.com', 'conta2@example.com', 'conta3@example.com']);
    expect(new Set(c.emails.map((e) => e.idempotencyKey)).size).toBe(3);
  });

  it('dois disparos ao mesmo tempo também não repetem Conta', async () => {
    const c = cenario(LIBERADO);
    await Promise.all([rodarAvisoLegal(c.deps), rodarAvisoLegal(c.deps)]);
    expect(c.emails.map((e) => e.to[0]).sort()).toEqual(['conta1@example.com', 'conta2@example.com', 'conta3@example.com']);
  });

  it('a Conta que falha não segura as outras, repete com a MESMA chave e para na terceira', async () => {
    const c = cenario(LIBERADO, { falham: ['conta2@example.com'] });
    const pedidos: string[] = [];
    const enviar = c.deps.enviar;
    c.deps.enviar = async (e) => { pedidos.push(e.idempotencyKey); return enviar(e); };
    expect(await rodarAvisoLegal(c.deps)).toEqual({ etapa: 'envio', enviados: 2, falhas: 3 });
    expect(pedidos.filter((k) => k === `${CHAVE_DO_AVISO}/conta2`)).toHaveLength(3);
    expect(c.envios.get('conta2')).toEqual({ situacao: 'falhou', tentativas: 3 });
  });

  it('se parar depois de enviar e antes de marcar, a Conta não recebe de novo', async () => {
    const c = cenario(LIBERADO);
    const marcar = c.deps.marcarConta;
    c.deps.marcarConta = async () => { throw new Error('banco caiu'); };
    await expect(rodarAvisoLegal(c.deps)).rejects.toThrow();
    c.deps.marcarConta = marcar;
    await rodarAvisoLegal(c.deps);
    expect(c.emails.filter((e) => e.to[0] === 'conta1@example.com')).toHaveLength(1);
  });

  it('só a Conta e a situação são registradas, nunca o endereço', async () => {
    const c = cenario(LIBERADO, { falham: ['conta1@example.com'] });
    await rodarAvisoLegal(c.deps);
    expect(JSON.stringify(c.registros)).not.toContain('@');
    expect(c.registros).toContainEqual(['conta2', 'enviado']);
  });

  it('fora do dia do aviso nada sai: os 30 dias não fechariam', async () => {
    const c = cenario(LIBERADO, { agora: new Date(`${DATA_DO_AVISO}T23:59:00-03:00`) });
    expect((await rodarAvisoLegal(c.deps)).etapa).toBe('envio');
    const tarde = cenario(LIBERADO, { agora: new Date('2026-12-11T00:01:00-03:00') });
    expect(await rodarAvisoLegal(tarde.deps)).toEqual({ etapa: 'recusado', motivo: 'fora_do_dia' });
    expect(tarde.emails).toHaveLength(0);
  });

  it('data do banco diferente da data das páginas: recusa', async () => {
    const c = cenario({ ...LIBERADO, vale_desde: '2027-01-10' });
    expect(await rodarAvisoLegal(c.deps)).toEqual({ etapa: 'recusado', motivo: 'datas_diferentes' });
    expect(c.emails).toHaveLength(0);
  });

  it('no dia de um aviso, lê a linha DELE', async () => {
    const c = cenario();
    const lidas: string[] = [];
    const ler = c.deps.lerAviso;
    c.deps.lerAviso = async (chave) => { lidas.push(chave); return ler(chave); };
    await rodarAvisoLegal(c.deps);
    expect(lidas).toEqual([CHAVE_DO_AVISO]);
  });

  it('sem aviso no banco, ou sem caixa de teste: recusa', async () => {
    expect(await rodarAvisoLegal(cenario(null).deps)).toEqual({ etapa: 'recusado', motivo: 'sem_aviso' });
    expect(await rodarAvisoLegal(cenario({}, { caixa: [] }).deps)).toEqual({ etapa: 'recusado', motivo: 'sem_caixa_de_teste' });
  });

  it('um banco que devolvesse sempre a mesma Conta não vira envio sem fim', async () => {
    const c = cenario(LIBERADO);
    c.deps.proximaConta = async () => ({ contaId: 'conta1', emails: ['conta1@example.com'] });
    c.deps.marcarConta = async () => {};
    const r = await rodarAvisoLegal(c.deps);
    expect(r).toMatchObject({ etapa: 'envio', enviados: TETO_POR_DISPARO });
  });
});
