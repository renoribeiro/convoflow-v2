/**
 * O motor do Agente de IA (supabase/functions/_shared/ia/motor.ts), com a IA
 * simulada: quando começa, quando para, a janela de 24 horas, cada passagem, a
 * trava de segurança, o limite de gasto e o modo sugestão.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  HORAS_COM_PESSOA,
  MINUTOS_DEPOIS_DA_AUTOMACAO,
  atenderMensagem,
  decidirInicio,
  type ContextoDoAgente,
} from '../../../supabase/functions/_shared/ia/motor.ts';
import { dentroDoHorarioDoAgente, quandoAEquipeVolta } from '../../../supabase/functions/_shared/ia/horario.ts';
import { detectarPassagem, mensagensNovas, type MensagemDoBanco } from '../../../supabase/functions/_shared/ia/passagem.ts';
import { criarIASimulada, type IASimulada } from '../../../supabase/functions/_shared/ia/provedores/simulada.ts';

// Quarta, 9 de dezembro de 2026, 14:00 em São Paulo.
const AGORA = new Date('2026-12-09T17:00:00Z');
const NOITE = new Date('2026-12-09T23:30:00Z'); // 20:30
const DIA = { start: '09:00', end: '18:00' };
const GRADE = {
  timezone: 'America/Sao_Paulo',
  schedule: { '0': null, '1': DIA, '2': DIA, '3': DIA, '4': { start: '08:30', end: '18:00' }, '5': DIA, '6': null },
};
const ha = (horas: number) => new Date(AGORA.getTime() - horas * 3_600_000).toISOString();
const msg = (de: MensagemDoBanco['de'], texto: string, tipo = 'text'): MensagemDoBanco => ({ id: 'm1', de, tipo, texto, em: ha(0) });

type Estado = NonNullable<ContextoDoAgente['estado']>;
const estado = (mudar: Partial<Estado> = {}): Estado => ({
  estado: 'agente',
  pausado: false,
  passou_em: null,
  retomado_em: null,
  ultima_tratada: 'm0',
  agente_id: 'ag',
  ...mudar,
});

type Mudar = Omit<Partial<ContextoDoAgente>, 'agente'> & { agente?: Partial<NonNullable<ContextoDoAgente['agente']>> };
const contexto = (mudar: Mudar = {}): ContextoDoAgente => {
  const { agente, ...resto } = mudar;
  return {
    agente: {
      id: 'ag',
      nome: 'Bia',
      funcao: 'atendimento',
      tom: 'amigavel',
      ligado: true,
      horario: { modo: 'sempre' },
      passagem: { palavras: ['encomenda'], mensagem: 'Vou chamar a equipe.' },
      contatos: 'todos',
      modo_sugestao: false,
      site: null,
      ...agente,
    },
    loja: { nome: 'Loja Exemplo', business_hours: GRADE },
    plataforma: { ia_ligada: true, modelo_conversa: 'google/gemini-3.8-flash', modelo_apoio: 'google/gemini-3.5-flash-lite' },
    bloqueios: [],
    conversation_id: 'conv',
    provider: 'evolution',
    canal: 'whatsapp',
    contato_bloqueado: false,
    contato_novo: true,
    chatbot_ativo: false,
    chatbot_transferiu: false,
    humano_ultimo: null,
    estado: null,
    respostas: 1,
    mensagens_cliente: 2,
    dentro_da_janela: true,
    ultima_recebida: 'm1',
    mensagens: [msg('cliente', 'Vocês abrem sábado?')],
    conhecimento: 'Abrimos sábado das 9h às 13h.',
    ...resto,
  };
};

const RESPOSTA = 'Abrimos sim, sábado das 9h às 13h!';
const boa = () => criarIASimulada({ acao: 'responder', texto: RESPOSTA, trecho: 'Abrimos sábado das 9h às 13h.' });

/** Cada leitura do banco devolve o próximo contexto; acabou, repete o último. */
function montar(contextos: ContextoDoAgente[], provedor: IASimulada | null = boa()) {
  let i = 0;
  return {
    provedor,
    contexto: vi.fn(async () => contextos[Math.min(i++, contextos.length - 1)] ?? null),
    esperar: vi.fn(async () => undefined),
    agora: () => AGORA,
    podeEnviar: vi.fn(async () => true),
    reservar: vi.fn(async () => true),
    sugerir: vi.fn(async (..._a: unknown[]) => undefined),
    passar: vi.fn(async (..._a: unknown[]) => undefined),
    registrarGasto: vi.fn(async (..._a: unknown[]) => undefined),
    enviar: vi.fn(async (_t: string) => true),
    marcarAvisoDeParada: vi.fn(async (_c: string) => true),
    avisarFalhaDaIA: vi.fn(async (_c: number) => undefined),
    buscarNoQueSabe: vi.fn(async (..._a: unknown[]) => 'Trecho: abrimos sábado das 9h às 13h.'),
  };
}

describe('quando o agente entra na conversa', () => {
  const casos: Array<[string, Mudar, string | null]> = [
    ['tudo certo', {}, null],
    ['agente desligado', { agente: { ligado: false } }, 'sem_agente'],
    ['IA desligada na plataforma', { plataforma: { ia_ligada: false, modelo_conversa: '', modelo_apoio: '' } }, 'ia_nao_configurada'],
    ['complemento desligado', { bloqueios: ['complemento_desligado'] }, 'bloqueado'],
    ['sem limite definido', { bloqueios: ['sem_teto'] }, 'bloqueado'],
    ['limite atingido: entra, para passar a conversa', { bloqueios: ['teto_atingido'] }, null],
    ['conversa do Instagram', { canal: 'instagram' }, 'canal'],
    ['número do Instagram', { provider: 'instagram' }, 'canal'],
    ['número WAHA', { provider: 'waha' }, null],
    ['número oficial', { provider: 'official' }, null],
    ['contato bloqueado ou que pediu para sair', { contato_bloqueado: true }, 'contato_bloqueado'],
    ['pausado nesta conversa', { estado: estado({ pausado: true }) }, 'pausado'],
    ['chatbot atendendo', { chatbot_ativo: true }, 'chatbot'],
    ['chatbot acabou de passar para a equipe', { chatbot_transferiu: true }, 'chatbot'],
    ['uma automação mandou mensagem agora', { automacao_ultima: ha(0) }, 'automacao'],
    ['uma automação mandou mensagem há 9 minutos', { automacao_ultima: ha(9 / 60) }, 'automacao'],
    ['uma automação mandou mensagem há 11 minutos', { automacao_ultima: ha(11 / 60) }, null],
    ['nenhuma automação na conversa', { automacao_ultima: null }, null],
    ['uma pessoa escreveu há pouco', { humano_ultimo: ha(1) }, 'pessoa_atendendo'],
    ['uma pessoa escreveu há mais de 12 horas', { humano_ultimo: ha(HORAS_COM_PESSOA + 1) }, null],
    ['só contatos novos, e este é novo', { agente: { contatos: 'novos' } }, null],
    ['só contatos novos, e este é antigo', { agente: { contatos: 'novos' }, contato_novo: false }, 'contato_antigo'],
    ['só contatos novos, e o agente já conversava com ele', { agente: { contatos: 'novos' }, contato_novo: false, estado: estado() }, null],
  ];
  it.each(casos)('%s', (_n, mudar, esperado) => {
    expect(decidirInicio(contexto(mudar), AGORA)).toBe(esperado);
  });

  it('sem contexto ou sem agente: nada', () => {
    expect(decidirInicio(null, AGORA)).toBe('sem_agente');
    expect(decidirInicio({ ...contexto(), agente: null }, AGORA)).toBe('sem_agente');
  });

  it('conversa passada para a equipe: espera uma pessoa responder, por mais tempo que passe', () => {
    const passada = estado({ estado: 'com_pessoa', passou_em: ha(20) });
    const com = (humano_ultimo: string | null) => decidirInicio(contexto({ estado: passada, humano_ultimo }), AGORA);
    expect(com(null)).toBe('pessoa_atendendo');
    expect(com(ha(30))).toBe('pessoa_atendendo');
    expect(com(ha(3))).toBe('pessoa_atendendo');
    expect(com(ha(13))).toBeNull();
  });

  it('"Retomar agente" passa por cima da pessoa que escreveu antes, não da que escreveu depois', () => {
    const retomada = estado({ retomado_em: ha(1) });
    expect(decidirInicio(contexto({ humano_ultimo: ha(2), estado: retomada }), AGORA)).toBeNull();
    expect(decidirInicio(contexto({ humano_ultimo: ha(0.5), estado: retomada }), AGORA)).toBe('pessoa_atendendo');
  });
});

describe('horário', () => {
  it.each([
    [{ modo: 'sempre' }, AGORA, true],
    [{ modo: 'fora_do_horario' }, AGORA, false],
    [{ modo: 'fora_do_horario' }, NOITE, true],
    [{ modo: 'dentro_do_horario' }, AGORA, true],
    [{ modo: 'dentro_do_horario' }, NOITE, false],
    [{ modo: 'personalizado', dias: [3], inicio: '13:00', fim: '15:00' }, AGORA, true],
    [{ modo: 'personalizado', dias: [2], inicio: '13:00', fim: '15:00' }, AGORA, false],
    [{ modo: 'personalizado', dias: [3], inicio: '08:00', fim: '14:00' }, AGORA, false],
    [{ modo: 'inventado' }, AGORA, false],
    [null, AGORA, true],
  ])('%j em %s: %s', (horario, quando, esperado) => {
    expect(dentroDoHorarioDoAgente(horario, GRADE, quando)).toBe(esperado);
  });

  it('diz quando a equipe volta, só com a Loja fechada e com horário salvo', () => {
    expect(quandoAEquipeVolta(GRADE, AGORA)).toBeNull();
    expect(quandoAEquipeVolta(GRADE, NOITE)).toBe('Nossa equipe volta amanhã, às 8:30.');
    expect(quandoAEquipeVolta(GRADE, new Date('2026-12-09T10:00:00Z'))).toBe('Nossa equipe volta hoje, às 9:00.');
    expect(quandoAEquipeVolta(GRADE, new Date('2026-12-11T23:30:00Z'))).toBe('Nossa equipe volta na segunda, às 9:00.');
    expect(quandoAEquipeVolta(null, NOITE)).toBeNull();
    expect(quandoAEquipeVolta({ schedule: {} }, NOITE)).toBeNull();
  });
});

describe('quando passa sem nem perguntar à IA', () => {
  it.each([
    ['Quero falar com um atendente', 'pediu_pessoa'],
    ['atendente', 'pediu_pessoa'],
    ['Me passa para alguém da equipe por favor', 'pediu_pessoa'],
    ['não quero falar com robô', 'pediu_pessoa'],
    ['Isso é um absurdo, vou no Procon', 'reclamacao'],
    ['o vestido veio com defeito', 'reclamacao'],
    ['Segue o comprovante', 'pagamento'],
    ['me manda a chave pix', 'pagamento'],
    ['pode gerar o boleto?', 'pagamento'],
    ['Como anda minha encomenda?', 'palavra'],
    ['Vocês abrem sábado?', null],
    ['Vocês aceitam pix?', null],
    ['Tem vestido para gente alta?', null],
    ['Qual o preço do corte?', null],
  ])('%s: %s', (texto, motivo) => {
    expect(detectarPassagem([msg('cliente', texto)], { palavras: ['encomenda'] }, 0, 1)).toBe(motivo);
  });

  it.each([
    ['audio', ''],
    ['image', 'foto'],
    ['document', 'x.pdf'],
    ['video', ''],
    ['text', '[Áudio]'],
    ['text', '[Imagem] olha isso'],
    ['text', '[Documento]'],
  ])('arquivo: %s %s', (tipo, texto) => {
    expect(detectarPassagem([msg('cliente', texto, tipo)], null, 0, 1)).toBe('audio_ou_arquivo');
  });

  it('mensagens demais: o número de mensagens do cliente que a Loja escolheu, e nunca mais de 15 respostas', () => {
    const oi = [msg('cliente', 'oi')];
    expect(detectarPassagem(oi, { depoisDeMensagens: 3 }, 0, 3)).toBe('muitas_respostas');
    expect(detectarPassagem(oi, { depoisDeMensagens: 3 }, 2, 2)).toBeNull();
    expect(detectarPassagem(oi, { depoisDeMensagens: 50 }, 15, 16)).toBe('muitas_respostas');
    expect(detectarPassagem(oi, null, 15, 16)).toBe('muitas_respostas');
    expect(detectarPassagem(oi, null, 14, 40)).toBeNull();
  });

  it('olha só o que o cliente mandou desde a última resposta', () => {
    const l = [msg('cliente', 'quero falar com atendente'), msg('equipe', 'oi'), msg('cliente', 'a'), msg('cliente', 'b')];
    expect(mensagensNovas(l).map((m) => m.texto)).toEqual(['a', 'b']);
  });
});

describe('o caminho inteiro, com a IA simulada', () => {
  it('responde sozinho quando o modo sugestão está desligado', async () => {
    const d = montar([contexto()]);
    expect(await atenderMensagem(d)).toEqual({ fez: 'respondeu' });
    expect(d.enviar).toHaveBeenCalledWith(RESPOSTA);
    expect(d.registrarGasto).toHaveBeenCalledWith('conversa', 'conv', 'ag', 'google/gemini-3.8-flash', expect.anything());
    expect(d.sugerir).not.toHaveBeenCalled();
  });

  it('modo sugestão: escreve a sugestão e não envia nada', async () => {
    const d = montar([contexto({ agente: { modo_sugestao: true } })]);
    expect(await atenderMensagem(d)).toEqual({ fez: 'sugeriu' });
    expect(d.sugerir).toHaveBeenCalledWith('conv', 'ag', 'm1', 'resposta', RESPOSTA);
    expect(d.enviar).not.toHaveBeenCalled();
  });

  it('sem a chave da IA: nem lê o banco', async () => {
    const d = montar([contexto()], null);
    expect(await atenderMensagem(d)).toEqual({ fez: 'nada', motivo: 'ia_nao_configurada' });
    expect(d.contexto).not.toHaveBeenCalled();
  });

  it('Conta sem acesso ou sem envios no teste grátis: nada, e a IA nem é chamada', async () => {
    const ia = boa();
    const d = montar([contexto()], ia);
    d.podeEnviar.mockResolvedValue(false);
    expect(await atenderMensagem(d)).toEqual({ fez: 'nada', motivo: 'sem_acesso' });
    expect(ia.pedidos).toHaveLength(0);
  });

  it('cliente escrevendo em pedaços: a primeira mensagem desiste, a última responde', async () => {
    const d = montar([contexto(), contexto({ ultima_recebida: 'm2' })]);
    expect(await atenderMensagem(d)).toEqual({ fez: 'nada', motivo: 'mais_nova' });
    expect(d.esperar).toHaveBeenCalled();
    expect(d.reservar).not.toHaveBeenCalled();
  });

  it('a mesma mensagem duas vezes: a segunda não responde', async () => {
    const ia = boa();
    const d = montar([contexto()], ia);
    d.reservar.mockResolvedValue(false);
    expect(await atenderMensagem(d)).toEqual({ fez: 'nada', motivo: 'ja_tratada' });
    expect(ia.pedidos).toHaveLength(0);
  });

  it('figurinha sozinha não pede resposta', async () => {
    const d = montar([contexto({ mensagens: [msg('cliente', '', 'sticker')] })]);
    expect(await atenderMensagem(d)).toEqual({ fez: 'nada', motivo: 'sem_mensagem' });
  });

  it.each<[string, Mudar]>([
    ['uma pessoa escreveu', { humano_ultimo: AGORA.toISOString() }],
    ['alguém pausou', { estado: estado({ pausado: true }) }],
    ['um chatbot começou', { chatbot_ativo: true }],
    ['uma automação mandou mensagem', { automacao_ultima: AGORA.toISOString() }],
    ['chegou mensagem nova', { ultima_recebida: 'm2' }],
    ['a Loja desligou o agente', { agente: { ligado: false } }],
  ])('enquanto a IA pensava, %s: não envia', async (_n, mudar) => {
    const d = montar([contexto(), contexto(), contexto(mudar)]);
    expect(await atenderMensagem(d)).toEqual({ fez: 'nada', motivo: 'mudou' });
    expect(d.enviar).not.toHaveBeenCalled();
    expect(d.sugerir).not.toHaveBeenCalled();
  });

  it('pessoa assumiu enquanto o agente ia passar: não avisa o cliente nem toca o sino', async () => {
    const pede = { mensagens: [msg('cliente', 'quero falar com um atendente')] };
    const d = montar([contexto(pede), contexto(pede), contexto({ ...pede, humano_ultimo: AGORA.toISOString() })]);
    expect(await atenderMensagem(d)).toEqual({ fez: 'nada', motivo: 'mudou' });
    expect(d.passar).not.toHaveBeenCalled();
    expect(d.enviar).not.toHaveBeenCalled();
  });

  it('número oficial fora das 24 horas: não envia, passa em silêncio', async () => {
    const d = montar([
      contexto({ provider: 'official' }),
      contexto({ provider: 'official' }),
      contexto({ provider: 'official', dentro_da_janela: false }),
    ]);
    expect(await atenderMensagem(d)).toEqual({ fez: 'passou', motivo: 'fora_da_janela', avisouCliente: false });
    expect(d.enviar).not.toHaveBeenCalled();
  });

  it('fora das 24 horas, a mensagem de passar também não sai', async () => {
    const d = montar([contexto({ provider: 'official', dentro_da_janela: false, mensagens: [msg('cliente', '', 'audio')] })]);
    expect(await atenderMensagem(d)).toEqual({ fez: 'passou', motivo: 'audio_ou_arquivo', avisouCliente: false });
    expect(d.enviar).not.toHaveBeenCalled();
  });

  it('cliente pede uma pessoa: avisa, resume e passa', async () => {
    const ia = criarIASimulada();
    const d = montar([contexto({ mensagens: [msg('cliente', 'Quero falar com um atendente')] })], ia);
    expect(await atenderMensagem(d)).toEqual({ fez: 'passou', motivo: 'pediu_pessoa', avisouCliente: true });
    expect(d.passar).toHaveBeenCalledWith('conv', 'ag', 'pediu_pessoa', 'O cliente pediu para falar com uma pessoa', expect.stringContaining('Resumo'));
    expect(d.enviar).toHaveBeenCalledWith('Vou chamar a equipe.');
    expect(ia.pedidos.map((p) => p.formato)).toEqual(['texto']); // só o resumo, no modelo barato
    expect(d.registrarGasto).toHaveBeenCalledWith('resumo', 'conv', 'ag', 'google/gemini-3.5-flash-lite', expect.anything());
  });

  it('com a Loja fechada, diz quando a equipe volta', async () => {
    const d = { ...montar([contexto({ mensagens: [msg('cliente', '', 'audio')] })]), agora: () => NOITE };
    await atenderMensagem(d);
    expect(d.enviar).toHaveBeenCalledWith('Vou chamar a equipe.\n\nNossa equipe volta amanhã, às 8:30.');
  });

  it('no modo sugestão, a mensagem de passar também é sugestão', async () => {
    const d = montar([contexto({ agente: { modo_sugestao: true }, mensagens: [msg('cliente', 'Segue o comprovante')] })]);
    expect(await atenderMensagem(d)).toEqual({ fez: 'passou', motivo: 'pagamento', avisouCliente: false });
    expect(d.sugerir).toHaveBeenCalledWith('conv', 'ag', 'm1', 'passagem', 'Vou chamar a equipe.');
    // A passagem aposenta a sugestão anterior: a nova é gravada depois dela.
    expect(d.passar.mock.invocationCallOrder[0]).toBeLessThan(d.sugerir.mock.invocationCallOrder[0]!);
    expect(d.enviar).not.toHaveBeenCalled();
  });

  it('a IA não sabe: passa', async () => {
    const d = montar([contexto()], criarIASimulada({ acao: 'passar', motivo: 'nao_sabe', texto: '' }));
    expect(await atenderMensagem(d)).toEqual({ fez: 'passou', motivo: 'nao_sabe', avisouCliente: true });
  });

  it.each(['O corte custa R$ 45.', 'Faça um pix para confirmar', 'Veja https://outra.com.br', 'Dou 20% de desconto'])(
    'a trava de segurança segura "%s" e passa',
    async (texto) => {
      const d = montar([contexto()], criarIASimulada({ acao: 'responder', texto }));
      expect(await atenderMensagem(d)).toMatchObject({ fez: 'passou', motivo: 'resposta_segurada' });
      expect(d.enviar.mock.calls).toEqual([['Vou chamar a equipe.']]);
    },
  );

  it('limite do mês atingido: não chama a IA, avisa a equipe e o cliente recebe a mensagem de passagem (2026-12-27)', async () => {
    const ia = boa();
    const d = montar([contexto({ bloqueios: ['teto_atingido'] })], ia);
    expect(await atenderMensagem(d)).toEqual({ fez: 'passou', motivo: 'teto_atingido', avisouCliente: true });
    expect(ia.pedidos).toHaveLength(0);
    expect(d.passar).toHaveBeenCalledTimes(1);
    expect(d.marcarAvisoDeParada).toHaveBeenCalledWith('conv');
    expect(d.enviar.mock.calls).toEqual([['Vou chamar a equipe.']]);
  });

  it('primeira mensagem já vai para a equipe: ele se apresenta antes (C40)', async () => {
    const d = montar([contexto({ respostas: 0, mensagens: [msg('cliente', 'Quero fazer uma encomenda')] })]);
    expect(await atenderMensagem(d)).toMatchObject({ fez: 'passou', avisouCliente: true });
    expect(d.enviar.mock.calls).toEqual([['Oi! Aqui é Bia, assistente virtual da Loja Exemplo.\n\nVou chamar a equipe.']]);
  });

  describe('o aviso de parada: uma vez por conversa, só dentro das 24 horas', () => {
    it('já avisado nesta conversa: não manda de novo', async () => {
      const d = montar([contexto({ bloqueios: ['teto_atingido'], parada_avisada: true })]);
      expect(await atenderMensagem(d)).toEqual({ fez: 'passou', motivo: 'teto_atingido', avisouCliente: false });
      expect(d.enviar).not.toHaveBeenCalled();
      expect(d.marcarAvisoDeParada).not.toHaveBeenCalled();
    });

    it('outra chamada ganhou a marca ao mesmo tempo: esta não manda', async () => {
      const d = montar([contexto({ bloqueios: ['teto_atingido'] })]);
      d.marcarAvisoDeParada.mockResolvedValue(false);
      expect(await atenderMensagem(d)).toEqual({ fez: 'passou', motivo: 'teto_atingido', avisouCliente: false });
      expect(d.enviar).not.toHaveBeenCalled();
    });

    it('número oficial fora das 24 horas: não manda e não gasta a marca', async () => {
      const d = montar([contexto({ bloqueios: ['teto_atingido'], dentro_da_janela: false })]);
      expect(await atenderMensagem(d)).toEqual({ fez: 'passou', motivo: 'teto_atingido', avisouCliente: false });
      expect(d.enviar).not.toHaveBeenCalled();
      expect(d.marcarAvisoDeParada).not.toHaveBeenCalled();
    });

    it('modo sugestão: vira sugestão para a equipe, nada sai', async () => {
      const d = montar([contexto({ bloqueios: ['teto_atingido'], agente: { modo_sugestao: true } })]);
      expect(await atenderMensagem(d)).toEqual({ fez: 'passou', motivo: 'teto_atingido', avisouCliente: false });
      expect(d.sugerir).toHaveBeenCalledWith('conv', 'ag', expect.any(String), 'passagem', 'Vou chamar a equipe.');
      expect(d.enviar).not.toHaveBeenCalled();
    });

    it('o WhatsApp não aceitou a resposta: segue em silêncio (não é parada da IA)', async () => {
      const d = montar([contexto()]);
      d.enviar.mockResolvedValue(false);
      expect(await atenderMensagem(d)).toEqual({ fez: 'passou', motivo: 'nao_enviou', avisouCliente: false });
      expect(d.marcarAvisoDeParada).not.toHaveBeenCalled();
    });
  });

  describe('o aviso aos Superadmins: só chave, crédito ou permissão', () => {
    it.each([401, 402, 403])('Gateway %i: avisa, e o cliente recebe a passagem', async (codigo) => {
      const d = montar([contexto()], criarIASimulada(new Error(`gateway ${codigo}`)));
      expect(await atenderMensagem(d)).toEqual({ fez: 'passou', motivo: 'falha_da_ia', avisouCliente: true });
      expect(d.avisarFalhaDaIA).toHaveBeenCalledWith(codigo);
    });

    it('Gateway fora do ar (503): não avisa o Superadmin', async () => {
      const d = montar([contexto()], criarIASimulada(new Error('gateway 503')));
      await atenderMensagem(d);
      expect(d.avisarFalhaDaIA).not.toHaveBeenCalled();
    });

    it('a busca falhou por crédito: avisa', async () => {
      const d = montar([contexto({ busca: true, conhecimento: '' })]);
      d.buscarNoQueSabe.mockRejectedValue(new Error('gateway 402'));
      await atenderMensagem(d);
      expect(d.avisarFalhaDaIA).toHaveBeenCalledWith(402);
    });
  });

  it('agente que sabe muito: a IA recebe só os trechos achados', async () => {
    const provedor = boa();
    const d = montar([contexto({ busca: true, conhecimento: '' })], provedor);
    expect(await atenderMensagem(d)).toMatchObject({ fez: 'respondeu' });
    expect(d.buscarNoQueSabe).toHaveBeenCalledWith([expect.objectContaining({ texto: 'Vocês abrem sábado?' })], 'conv', 'ag');
    expect(JSON.stringify(provedor.pedidos[0])).toContain('Trecho: abrimos sábado das 9h às 13h.');
  });

  it('a busca falhou: passa sem inventar e sem chamar a IA; o cliente recebe a passagem', async () => {
    const provedor = boa();
    const d = montar([contexto({ busca: true, conhecimento: '' })], provedor);
    d.buscarNoQueSabe.mockRejectedValue(new Error('banco'));
    expect(await atenderMensagem(d)).toEqual({ fez: 'passou', motivo: 'falha_da_ia', avisouCliente: true });
    expect(provedor.pedidos).toHaveLength(0);
    expect(d.enviar.mock.calls).toEqual([['Vou chamar a equipe.']]);
    expect(d.avisarFalhaDaIA).not.toHaveBeenCalled();
  });

  it('agente que sabe pouco: não procura, manda tudo', async () => {
    const d = montar([contexto()]);
    await atenderMensagem(d);
    expect(d.buscarNoQueSabe).not.toHaveBeenCalled();
  });

  it('IA fora do ar: passa, e o cliente recebe a passagem em vez de silêncio', async () => {
    const d = montar([contexto()], criarIASimulada(new Error('gateway 503')));
    expect(await atenderMensagem(d)).toEqual({ fez: 'passou', motivo: 'falha_da_ia', avisouCliente: true });
    expect(d.enviar.mock.calls).toEqual([['Vou chamar a equipe.']]);
  });

  it('o WhatsApp não aceitou a mensagem: passa em silêncio', async () => {
    const d = montar([contexto()]);
    d.enviar.mockResolvedValue(false);
    expect(await atenderMensagem(d)).toEqual({ fez: 'passou', motivo: 'nao_enviou', avisouCliente: false });
  });

  it('para a IA vai só a conversa: nem id, nem telefone', async () => {
    const ia = boa();
    await atenderMensagem(montar([contexto()], ia));
    expect(ia.pedidos[0]?.conversa).toEqual([{ de: 'cliente', texto: 'Vocês abrem sábado?' }]);
    expect(JSON.stringify(ia.pedidos)).not.toMatch(/"conv"|"m1"|phone|contact/);
  });
});

describe('agente e automação na mesma conversa (item 13)', () => {
  it('são 10 minutos', () => {
    expect(MINUTOS_DEPOIS_DA_AUTOMACAO).toBe(10);
  });

  it('logo depois da automação: não chama a IA, não envia, não passa, não avisa', async () => {
    const ia = boa();
    const d = montar([contexto({ automacao_ultima: ha(2 / 60) })], ia);
    expect(await atenderMensagem(d)).toEqual({ fez: 'nada', motivo: 'automacao' });
    expect(ia.pedidos).toHaveLength(0);
    expect(d.enviar).not.toHaveBeenCalled();
    expect(d.passar).not.toHaveBeenCalled();
    expect(d.sugerir).not.toHaveBeenCalled();
    expect(d.reservar).not.toHaveBeenCalled();
  });

  it('a mensagem não se perde: depois dos 10 minutos, a próxima do cliente é respondida com as duas na conversa', async () => {
    const duas = [msg('agente', 'Oi! Recebemos seu cadastro.'), { ...msg('cliente', 'Vocês abrem sábado?'), id: 'm0' }, msg('cliente', 'E o endereço?')];
    const ia = boa();
    const d = montar([contexto({ automacao_ultima: ha(12 / 60), mensagens: duas })], ia);
    expect(await atenderMensagem(d)).toEqual({ fez: 'respondeu' });
    expect(mensagensNovas(duas).map((m) => m.texto)).toEqual(['Vocês abrem sábado?', 'E o endereço?']);
    const pedido = JSON.stringify(ia.pedidos[0]);
    expect(pedido).toContain('Vocês abrem sábado?');
    expect(pedido).toContain('E o endereço?');
  });
});
