/**
 * A limpeza dos dados antes de qualquer conversa ir para a IA
 * (supabase/functions/_shared/ia/anonimizar.ts). Um caso por tipo de dado, do
 * jeito que as pessoas escrevem no WhatsApp. Tudo inventado.
 */
import { describe, expect, it } from 'vitest';
import { anonimizar, temMarcador } from '../../../supabase/functions/_shared/ia/anonimizar.ts';

describe('telefone', () => {
  it.each([
    '(11) 99999-9999',
    '11 99999-9999',
    '11999999999',
    '+55 (11) 99999-9999',
    '+5511999999999',
    '5585999990201',
    '99999-9999',
    '3333-3333',
    '999999999',
    '11 9 9999 9999',
    '11.99999.9999',
  ])('%s', (t) => {
    const r = anonimizar(`Me liga no ${t} por favor`);
    expect(r).not.toMatch(/\d/);
    expect(r).toContain('[TELEFONE]');
    expect(r).toContain('por favor');
  });

  it('ditado por extenso', () => {
    expect(anonimizar('é nove nove oito sete seis cinco, anota')).toBe('é [NÚMERO], anota');
  });
});

describe('e-mail, link e perfil', () => {
  it('e-mail', () => {
    expect(anonimizar('manda pra fulano.teste+loja@exemplo.com.br ok')).toBe('manda pra [EMAIL] ok');
    expect(anonimizar('fulano @ example.com')).toBe('[EMAIL]');
  });
  it.each(['https://exemplo.com.br/pedido/12?x=1', 'www.exemplo.com.br', 'exemplo.com.br/fulano'])('link %s', (l) => {
    expect(anonimizar(`veja ${l} aqui`)).toBe('veja [LINK] aqui');
  });
  it('perfil', () => expect(anonimizar('meu insta é @fulana.exemplo')).toBe('meu insta é [NOME]'));
});

describe('CPF e CNPJ', () => {
  it.each(['111.111.111-11', '111111111-11', '111 111 111 11', 'CPF 11111111111', 'cpf: 111.111.111-11'])('CPF %s', (c) => {
    const r = anonimizar(`segue ${c}`);
    expect(r).toContain('[CPF]');
    expect(r).not.toMatch(/\d/);
  });
  it('CPF sem ponto e sem dizer que é CPF também some', () => expect(anonimizar('12312312312')).not.toMatch(/\d/));
  it.each(['11.111.111/1111-11', '11111111111111', 'CNPJ: 11 111 111 1111 11'])('CNPJ %s', (c) => {
    const r = anonimizar(`o da empresa é ${c}`);
    expect(r).toContain('[CNPJ]');
    expect(r).not.toMatch(/\d/);
  });
});

describe('endereço', () => {
  it.each([
    ['Rua das Flores, 123, apto 45', /Flores|123|45/],
    ['entrega na av. Brasil 1000 perto da padaria', /Brasil|1000|padaria/],
    ['moro no centro, perto da praça', /centro|praça/],
    ['Bairro Jardim Exemplo, casa 7', /Exemplo|7/],
    ['R. Exemplo 10', /Exemplo|10/],
    ['meu endereço é travessa do sol, 8', /sol|8/],
    ['cep 01001-000', /\d/],
    ['01001-000', /\d/],
    ['bloco 3 ap 12', /\d/],
    ['Condomínio Vale Exemplo, quadra 4', /Vale|Exemplo|4/],
    ['Praça da Sé', /Sé/],
  ])('%s', (t, proibido) => {
    const r = anonimizar(t);
    expect(r).toContain('[ENDEREÇO]');
    expect(r).not.toMatch(proibido);
  });
});

describe('valores', () => {
  it.each([
    'R$ 150,00',
    'R$1.200',
    'r$ 90',
    '150 reais',
    '89,90',
    '1.500',
    'cinquenta reais',
    'mil e duzentos reais',
    'R$ 2 mil',
    '10%',
    'dez por cento',
    '3x de 50,00',
    '12x',
    '30 conto',
    '50 pila',
  ])('%s', (v) => {
    const r = anonimizar(`olha: ${v} mesmo`);
    expect(r).toContain('[VALOR]');
    expect(r).not.toMatch(/\d|reais|cinquenta|mil|dez|cento/);
  });
  it('número solto com palavra de preço', () => {
    expect(anonimizar('o corte custa 45')).toBe('o corte custa [VALOR]');
    expect(anonimizar('fica por 80 à vista')).toBe('fica por [VALOR] à vista');
    expect(anonimizar('90')).toBe('[VALOR]');
  });
  it('hora e quantidade pequena ficam', () => {
    expect(anonimizar('Abrimos às 9h, são 2 vagas')).toBe('Abrimos às 9h, são 2 vagas');
  });
});

describe('nome', () => {
  it('o do contato e o da equipe, com ou sem maiúscula e acento', () => {
    const nomes = ['Xérxia Pindorama 🌸', 'Zulmirinha Teste'];
    expect(anonimizar('oi xerxia, tudo bem?', nomes)).toBe('oi [NOME], tudo bem?');
    expect(anonimizar('A PINDORAMA já pagou', nomes)).toBe('A [NOME] já pagou');
    expect(anonimizar('fala com a zulmirinha', nomes)).toBe('fala com a [NOME]');
  });
  it('nomes comuns que o banco não conhece', () => {
    expect(anonimizar('a maria e o joão vão amanhã')).toBe('a [NOME] e o [NOME] vão amanhã');
    expect(anonimizar('é pro meu filho, o Enzo Gabriel da Silva')).toBe('é pro meu filho, o [NOME]');
  });
  it('a pessoa diz o nome', () => {
    for (const t of ['me chamo krisnaia', 'meu nome é Krisnaia Uxbridge', 'Nome: krisnaia', 'aqui é a Krisnaia', 'Dona Krisnaia', 'Sr. Krisnaia', 'sou a Krisnaia']) {
      const r = anonimizar(t);
      expect(r, t).toContain('[NOME]');
      expect(r.toLowerCase(), t).not.toMatch(/krisnaia|uxbridge/);
    }
  });
  it('cumprimento com nome, e duas palavras com maiúscula', () => {
    expect(anonimizar('Oi, krisnaia!')).toBe('Oi, [NOME]!');
    expect(anonimizar('Bom dia Krisnaia')).toBe('Bom dia [NOME]');
    expect(anonimizar('Falei com Krisnaia Uxbridge ontem')).toBe('Falei com [NOME] ontem');
  });
  it('o que não é nome fica', () => {
    for (const t of ['Oi, tudo bem?', 'Bom dia!', 'Boa Tarde', 'Obrigada pela preferência 😊', 'Claro! Pode vir sim', 'Oi, gente!', 'OI BOM DIA TUDO BEM?']) {
      expect(anonimizar(t)).toBe(t);
    }
  });
});

describe('outros dados', () => {
  it.each([
    ['nasci em 01/02/1990', '[DATA]'],
    ['placa ABC1D23', '[NÚMERO]'],
    ['pedido 4455', '[NÚMERO]'],
    ['agência 1234 conta 56789-0', '[NÚMERO]'],
    ['00020126330014br.gov.bcb.pix0111', '[NÚMERO]'],
    ['aaaaaaaa-0000-4000-8000-000000000001', '[NÚMERO]'],
  ])('%s', (t, marca) => {
    const r = anonimizar(t);
    expect(r).toContain(marca);
    expect(r).not.toMatch(/\d{3}/);
  });

  it('vazio, e caractere invisível no meio do dado', () => {
    expect(anonimizar('')).toBe('');
    expect(anonimizar('   ')).toBe('');
    expect(anonimizar('11\u200b99999\u200b9999')).toBe('[TELEFONE]');
  });

  it('temMarcador', () => {
    expect(temMarcador('Oi, [NOME]')).toBe(true);
    expect(temMarcador('Oi [aqui]')).toBe(false);
  });

  it('tudo junto, numa mensagem só', () => {
    const r = anonimizar(
      'Oi, aqui é a Maria Silva, meu cpf é 111.111.111-11, moro na Rua das Flores, 12. Meu zap: (11) 99999-9999 e email maria@example.com. Pago 150 reais',
      ['Maria Silva'],
    );
    expect(r).not.toMatch(/maria|silva|flores|\d/i);
    for (const m of ['[NOME]', '[CPF]', '[ENDEREÇO]', '[TELEFONE]', '[EMAIL]', '[VALOR]']) expect(r).toContain(m);
  });
});
