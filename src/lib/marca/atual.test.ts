import { afterEach, describe, expect, it } from 'vitest';
import { comMarca, definirMarca, definirSuporte, emailDeSuporte, nomeDaMarca, objetoComMarca } from './atual';
import { MARCA_PADRAO, type Marca } from './padrao';
import { FEATURE_HELP } from '@/lib/help/featureHelp';
import { TUTORIALS } from '@/lib/help/tutorials';

const ALFA: Marca = {
  padrao: false,
  nome: 'Alfa Atende',
  logoClaro: null,
  logoEscuro: null,
  icone: null,
  corPrimaria: '#1e6fd9',
  corSecundaria: '#f59e0b',
  site: null,
  termos: null,
  suporte: { email: 'suporte@alfa.example', whatsapp: null },
};

afterEach(() => definirMarca(MARCA_PADRAO));

describe('comMarca', () => {
  it('aviso do banco sem texto não derruba a tela', () => {
    expect(comMarca(null)).toBeNull();
    expect(comMarca(undefined, ALFA)).toBeUndefined();
    expect(comMarca('')).toBe('');
  });

  it('na marca padrão o texto fica igual (e o marcador fixo vira ConvoFlow)', () => {
    expect(comMarca('Fale com o ConvoFlow: contato@convoflow.com.br')).toBe('Fale com o ConvoFlow: contato@convoflow.com.br');
    expect(comMarca('Escolha o [[ConvoFlow]] no roteamento')).toBe('Escolha o ConvoFlow no roteamento');
  });

  it('na marca da Revenda troca o nome e o email, e respeita o marcador fixo', () => {
    expect(comMarca('O ConvoFlow confere o número. Escolha o [[ConvoFlow]] na Meta.', ALFA)).toBe(
      'O Alfa Atende confere o número. Escolha o ConvoFlow na Meta.',
    );
    expect(comMarca('fale com o ConvoFlow (contato@convoflow.com.br).', ALFA)).toBe('fale com o Alfa Atende (suporte@alfa.example).');
    expect(comMarca('cabeçalho X-[[ConvoFlow]]-Signature', ALFA)).toBe('cabeçalho X-ConvoFlow-Signature');
  });

  it('sem email da Revenda carregado, o email do ConvoFlow some da frase', () => {
    const semEmail = { ...ALFA, suporte: { email: null, whatsapp: null } };
    expect(comMarca('fale com o ConvoFlow (contato@convoflow.com.br).', semEmail)).toBe('fale com o Alfa Atende.');
    expect(comMarca('Para trocar, escreva para contato@convoflow.com.br.', semEmail)).toBe('Para trocar, fale com o suporte.');
    expect(comMarca('fale com o ConvoFlow: contato@convoflow.com.br', semEmail)).toBe('fale com o Alfa Atende');
  });
});

describe('uma fonte só', () => {
  it('nomeDaMarca e emailDeSuporte seguem a marca definida', () => {
    expect(nomeDaMarca()).toBe('ConvoFlow');
    expect(emailDeSuporte()).toBe('contato@convoflow.com.br');
    definirMarca({ ...ALFA, suporte: { email: null, whatsapp: null } });
    expect(nomeDaMarca()).toBe('Alfa Atende');
    expect(emailDeSuporte()).toBeNull();
    definirSuporte({ email: 'suporte@alfa.example', whatsapp: null });
    expect(emailDeSuporte()).toBe('suporte@alfa.example');
  });

  it('definirSuporte não mexe na marca padrão', () => {
    definirSuporte({ email: 'outro@exemplo.com.br', whatsapp: null });
    expect(emailDeSuporte()).toBe('contato@convoflow.com.br');
  });
});

describe('ajuda e tutoriais com a marca da Revenda', () => {
  const contar = (t: string, agulha: RegExp) => (t.match(agulha) ?? []).length;
  const bruto = JSON.stringify({ FEATURE_HELP, TUTORIALS });
  const comAlfa = JSON.stringify(objetoComMarca({ FEATURE_HELP, TUTORIALS }, ALFA));
  const padrao = JSON.stringify(objetoComMarca({ FEATURE_HELP, TUTORIALS }, MARCA_PADRAO));

  it('"ConvoFlow" só sobra onde está marcado como fixo', () => {
    expect(contar(comAlfa, /ConvoFlow/g)).toBe(contar(bruto, /\[\[ConvoFlow\]\]/g));
    expect(comAlfa).not.toContain('[[');
    expect(comAlfa).not.toContain('contato@convoflow.com.br');
    expect(comAlfa).toContain('Alfa Atende');
  });

  it('na marca padrão sai o mesmo texto de antes, sem marcador', () => {
    expect(padrao).toBe(bruto.replace(/\[\[ConvoFlow\]\]/g, 'ConvoFlow'));
  });
});
