import { describe, expect, it } from 'vitest';
import {
  FUNCOES,
  HORARIO_PADRAO,
  BLOQUEIOS,
  IA_NAO_CONFIGURADA,
  IA_NAO_CONFIGURADA_DETALHE,
  MENSAGEM_PADRAO_AO_PASSAR,
  MODOS_DO_HORARIO,
  OPCOES_DE_CONTATOS,
  PASSA_SEMPRE,
  PASSAGEM_PADRAO,
  PASSOS,
  TONS,
  conferirFollowup,
  conferirOnde,
  SEM_HORARIO_DA_LOJA,
  conferirQuem,
  fraseDoBloqueio,
  impedeOTeste,
  lerHorario,
  lerPassagem,
  lerSite,
  passo,
  passoAnterior,
  passoLiberado,
  proximoPasso,
  separarPalavras,
  textoDosNumeros,
} from './passos';

const TRACO = /[-‐‑‒–—―]/;
const UUID_A = 'aaaaaaaa-0000-4000-8000-000000000001';
const UUID_B = 'aaaaaaaa-0000-4000-8000-000000000002';

describe('os seis passos do painel "Criar novo agente"', () => {
  it('na ordem pedida', () => {
    expect(PASSOS.map((p) => `${p.numero} ${p.titulo}`)).toEqual([
      '1 Quem é',
      '2 O que ele sabe',
      '3 Aprender com a equipe',
      '4 Onde e quando',
      '5 Follow up',
      '6 Testar e ligar',
    ]);
  });

  it('cada passo tem a ajuda própria, com prefixo de tela', () => {
    for (const p of PASSOS) expect(p.helpKey).toBe(`page:ai-agents-${p.chave}`);
    expect(new Set(PASSOS.map((p) => p.helpKey)).size).toBe(PASSOS.length);
  });

  it('anda para frente e para trás e para nas pontas', () => {
    expect(proximoPasso('quem')).toBe('sabe');
    expect(proximoPasso('followup')).toBe('testar');
    expect(proximoPasso('testar')).toBeNull();
    expect(passoAnterior('quem')).toBeNull();
    expect(passoAnterior('onde')).toBe('aprender');
    expect(passo('onde').numero).toBe(4);
  });

  it('só "Quem é" abre antes de o agente ser salvo', () => {
    expect(passoLiberado('quem', false)).toBe(true);
    for (const p of PASSOS.slice(1)) {
      expect(passoLiberado(p.chave, false)).toBe(false);
      expect(passoLiberado(p.chave, true)).toBe(true);
    }
  });

  it('textos sem hífen nem travessão (pedido do dono)', () => {
    const textos = [
      ...PASSOS.flatMap((p) => [p.titulo, p.descricao]),
      ...FUNCOES.flatMap((f) => [f.rotulo, f.descricao]),
      ...TONS.flatMap((t) => [t.rotulo, t.exemplo]),
      ...MODOS_DO_HORARIO.flatMap((m) => [m.rotulo, m.descricao]),
      MENSAGEM_PADRAO_AO_PASSAR,
      ...OPCOES_DE_CONTATOS.flatMap((o) => [o.rotulo, o.descricao]),
      ...PASSA_SEMPRE,
      ...Object.values(BLOQUEIOS),
      IA_NAO_CONFIGURADA,
      IA_NAO_CONFIGURADA_DETALHE,
    ];
    for (const t of textos) expect(t, t).not.toMatch(TRACO);
  });
});

describe('passo 1, Quem é', () => {
  it('nome, função e tom válidos passam, com o nome sem espaço nas pontas', () => {
    expect(conferirQuem({ nome: '  Bia  ', funcao: 'vendas', tom: 'amigavel' })).toEqual({
      ok: true,
      dados: { nome: 'Bia', funcao: 'vendas', tom: 'amigavel' },
    });
  });

  it('cada campo errado tem a sua frase', () => {
    const r = conferirQuem({ nome: 'B', funcao: 'cobranca', tom: '' });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.erros.nome).toBe('Dê um nome com pelo menos 2 letras.');
      expect(r.erros.funcao).toBe('Escolha o trabalho do agente.');
      expect(r.erros.tom).toBe('Escolha o jeito de falar.');
    }
    const longo = conferirQuem({ nome: 'x'.repeat(61), funcao: 'vendas', tom: 'amigavel' });
    expect(!longo.ok && longo.erros.nome).toBe('O nome pode ter até 60 letras.');
  });

  it('as três funções e os três tons pedidos', () => {
    expect(FUNCOES.map((f) => f.valor)).toEqual(['atendimento', 'vendas', 'agendamento']);
    expect(TONS.map((t) => t.valor)).toEqual(['amigavel', 'profissional', 'descontraido']);
  });
});

describe('passo 4, Onde e quando', () => {
  const onde = (mudar: Record<string, unknown> = {}) => ({
    instancias: [UUID_A],
    horario: { ...HORARIO_PADRAO },
    passagem: { ...PASSAGEM_PADRAO },
    ...mudar,
  });

  it('o padrão passa: a qualquer hora, passa quando o cliente pede uma pessoa', () => {
    expect(conferirOnde(onde()).ok).toBe(true);
    expect(PASSAGEM_PADRAO).not.toHaveProperty('clientePedePessoa');
  });

  it('horário escolhido: precisa de dia e de fim depois do início', () => {
    const semDia = conferirOnde(onde({ horario: { modo: 'personalizado', dias: [], inicio: '08:00', fim: '18:00' } }));
    expect(!semDia.ok && semDia.erros['horario.dias']).toBe('Marque pelo menos um dia.');
    const invertido = conferirOnde(onde({ horario: { modo: 'personalizado', dias: [1], inicio: '18:00', fim: '08:00' } }));
    expect(!invertido.ok && invertido.erros['horario.fim']).toBe('A hora de fim tem de ser depois da hora de início.');
    const torto = conferirOnde(onde({ horario: { modo: 'personalizado', dias: [1], inicio: '8h', fim: '18:00' } }));
    expect(!torto.ok && torto.erros['horario.inicio']).toBe('Escreva a hora de início como 08:00.');
  });

  it('a qualquer hora não confere dias nem horas', () => {
    expect(conferirOnde(onde({ horario: { modo: 'sempre', dias: [], inicio: 'x', fim: 'y' } })).ok).toBe(true);
  });

  it('passar para uma pessoa: depois de 1 a 50 mensagens, mensagem de 5 a 300 letras, até 20 palavras', () => {
    const muito = conferirOnde(onde({ passagem: { ...PASSAGEM_PADRAO, depoisDeMensagens: 51 } }));
    expect(!muito.ok && muito.erros['passagem.depoisDeMensagens']).toBe('Escreva um número de 1 a 50.');
    const curta = conferirOnde(onde({ passagem: { ...PASSAGEM_PADRAO, mensagem: 'oi' } }));
    expect(curta.ok).toBe(false);
    const palavras = conferirOnde(onde({ passagem: { ...PASSAGEM_PADRAO, palavras: Array.from({ length: 21 }, (_, i) => `p${i}x`) } }));
    expect(!palavras.ok && palavras.erros['passagem.palavras']).toBe('No máximo 20 palavras.');
  });

  it('modo sugestão ligado e todos os contatos, quando a tela não diz nada', () => {
    const r = conferirOnde(onde());
    expect(r.ok && r.dados).toMatchObject({ modoSugestao: true, contatos: 'todos', site: null });
  });

  it('o site vira só o endereço, e o que não é endereço é recusado', () => {
    const r = conferirOnde(onde({ site: 'https://www.Exemplo.com.br/produtos?x=1' }));
    expect(r.ok && r.dados.site).toBe('exemplo.com.br');
    expect(lerSite('  ')).toBeNull();
    const ruim = conferirOnde(onde({ site: 'meu site' }));
    expect(!ruim.ok && ruim.erros.site).toBe('Escreva só o endereço do site, como exemplo.com.br.');
  });

  it('dentro do horário de atendimento é um modo salvo e lido', () => {
    expect(conferirOnde(onde({ horario: { ...HORARIO_PADRAO, modo: 'dentro_do_horario' } })).ok).toBe(true);
    expect(lerHorario({ modo: 'dentro_do_horario' }).modo).toBe('dentro_do_horario');
  });

  it('números só como identificador válido', () => {
    expect(conferirOnde(onde({ instancias: ['nao-e-id'] })).ok).toBe(false);
    expect(conferirOnde(onde({ instancias: [] })).ok).toBe(true);
  });

  it('separa as palavras por vírgula, ponto e vírgula ou linha, sem repetir', () => {
    expect(separarPalavras(' troca, Devolução;\n reclamação ,troca,,  falar   com gerente ')).toEqual([
      'troca',
      'Devolução',
      'reclamação',
      'falar com gerente',
    ]);
  });

  it('lê o que o banco guardou, com o padrão no que faltar ou vier estragado', () => {
    expect(lerHorario(null)).toEqual(HORARIO_PADRAO);
    expect(lerHorario({ modo: 'personalizado', dias: [1, 1, 9, 'x', 0], inicio: '09:00', fim: '25:00' })).toEqual({
      modo: 'personalizado',
      dias: [1, 0],
      inicio: '09:00',
      fim: '18:00',
    });
    expect(lerPassagem('lixo')).toEqual(PASSAGEM_PADRAO);
    // Agente antigo com a chave que ninguém lia (T26): ela some ao ler.
    expect(lerPassagem({ clientePedePessoa: false, palavras: ['troca', '', 3], depoisDeMensagens: 5, mensagem: 'Já chamo alguém.' })).toEqual({
      palavras: ['troca'],
      depoisDeMensagens: 5,
      mensagem: 'Já chamo alguém.',
    });
    expect(lerPassagem({ depoisDeMensagens: 0 }).depoisDeMensagens).toBeNull();
  });
});

describe('passo 5, Follow up', () => {
  it('desligado passa sem sequência; ligado exige a sequência', () => {
    expect(conferirFollowup({ ligado: false, sequenciaId: null }).ok).toBe(true);
    const sem = conferirFollowup({ ligado: true, sequenciaId: null });
    expect(!sem.ok && sem.erros.sequenciaId).toBe('Escolha a sequência de follow up.');
    expect(conferirFollowup({ ligado: true, sequenciaId: UUID_B }).ok).toBe(true);
  });
});

describe('cartão do agente', () => {
  it('os números em uma linha curta', () => {
    expect(textoDosNumeros([])).toBe('Nenhum número escolhido');
    expect(textoDosNumeros(['Loja Centro'])).toBe('Loja Centro');
    expect(textoDosNumeros(['A', 'B'])).toBe('A e B');
    expect(textoDosNumeros(['A', 'B', 'C', 'D'])).toBe('A, B e mais 2');
  });

  it('a frase do passo 6 é a que o dono pediu', () => {
    expect(IA_NAO_CONFIGURADA).toBe('IA não configurada');
  });
});

describe('passo 6, o que falta para ligar', () => {
  it('cada bloqueio do banco tem a frase, e um código desconhecido não quebra', () => {
    expect(fraseDoBloqueio('ia_nao_configurada')).toBe('IA não configurada');
    expect(fraseDoBloqueio('qualquer')).toBe('Este agente ainda não pode ser ligado.');
  });

  it('sem número escolhido ainda dá para testar; com qualquer outro bloqueio, não', () => {
    expect(impedeOTeste([])).toBe(false);
    expect(impedeOTeste(['sem_numero'])).toBe(false);
    expect(impedeOTeste(['sem_numero', 'sem_teto'])).toBe(true);
  });
});

describe('conferirOnde e o horário da Loja (item 12)', () => {
  const dados = (modo: string) => ({ instancias: [], horario: { modo }, passagem: {}, contatos: 'todos', site: null, modoSugestao: true });

  it('sem horário salvo, recusa escolher "só fora" ou "só dentro"', () => {
    for (const modo of ['fora_do_horario', 'dentro_do_horario']) {
      const r = conferirOnde(dados(modo), { horarioSalvo: false, modoSalvo: 'sempre' });
      expect(r.ok, modo).toBe(false);
      if (!r.ok) expect(r.erros['horario.modo']).toBe(SEM_HORARIO_DA_LOJA);
    }
  });

  it('sem horário salvo, "a qualquer hora" e "personalizado" passam', () => {
    expect(conferirOnde(dados('sempre'), { horarioSalvo: false, modoSalvo: 'sempre' }).ok).toBe(true);
    expect(conferirOnde({ ...dados('personalizado'), horario: { modo: 'personalizado', dias: [1], inicio: '09:00', fim: '12:00' } }, { horarioSalvo: false }).ok).toBe(true);
  });

  it('quem já estava no modo continua salvando o resto', () => {
    expect(conferirOnde(dados('fora_do_horario'), { horarioSalvo: false, modoSalvo: 'fora_do_horario' }).ok).toBe(true);
  });

  it('com horário salvo, tudo passa', () => {
    expect(conferirOnde(dados('dentro_do_horario'), { horarioSalvo: true, modoSalvo: 'sempre' }).ok).toBe(true);
  });
});

describe('a chave "clientePedePessoa" saiu (T26)', () => {
  it('salvar o passo de um agente antigo não grava mais a chave', () => {
    const r = conferirOnde({
      instancias: [],
      horario: { modo: 'sempre' },
      passagem: { clientePedePessoa: false, palavras: [], mensagem: 'Já chamo alguém.' },
      contatos: 'todos',
      site: null,
      modoSugestao: true,
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.dados.passagem).not.toHaveProperty('clientePedePessoa');
  });
});
