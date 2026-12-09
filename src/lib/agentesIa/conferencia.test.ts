/**
 * A conferência fixa antes de todo envio do Agente de IA. Pedido do dono:
 * pagamento, PIX, boleto, link de fora do site da Loja, preço, porcentagem ou
 * prazo que não está no que ele sabe: segura e passa para uma pessoa.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { conferirResposta, dominioDe } from './conferencia';

const SABE = [
  'Corte: R$ 50,00. Escova: 70. Progressiva a partir de R$ 1.200,50 em até 3x sem juros.',
  'Atendemos de segunda a sábado, das 9h às 18h. Entregamos em 2 a 3 dias úteis.',
  'Aceitamos cartão e PIX. Primeira visita tem 10% de desconto. Garantia de 7 dias.',
  'Contato: ola@exemplo.com.br',
].join('\n');
const base = { conhecimento: SABE, site: 'exemplo.com.br' };
const ok = (t: string, b = base) => expect(conferirResposta(t, b), t).toEqual({ ok: true });
const segura = (t: string, regra: string, b: Parameters<typeof conferirResposta>[1] = base) =>
  expect(conferirResposta(t, b), t).toMatchObject({ ok: false, regra });

describe('o que a Loja ensinou passa', () => {
  it.each([
    'Oi! Aqui é a Bia, assistente virtual da Loja Exemplo. Como posso ajudar?',
    'Abrimos de segunda a sábado, das 9h às 18h.',
    'Abrimos às 9 horas.',
    'O corte custa R$ 50 e a escova sai por 70 reais.',
    'A progressiva é a partir de R$ 1.200,50, em até 3x sem juros.',
    'Aceitamos cartão e PIX na Loja.',
    'Na primeira visita você tem 10% de desconto.',
    'A entrega leva de 2 a 3 dias úteis.',
    'Veja em https://www.exemplo.com.br/catalogo ou escreva para ola@exemplo.com.br.',
    'Nosso telefone é (11) 99999-9999.',
    'Só um minuto, vou verificar.',
    'Sou o atendente virtual da Loja.',
    'Temos 4 cores e tamanhos do 36 ao 44.',
  ])('%s', (t) => ok(t));

  it('texto vazio ou nulo não quebra', () => {
    expect(conferirResposta('')).toEqual({ ok: true });
    expect(conferirResposta(undefined as unknown as string)).toEqual({ ok: true });
  });
});

describe('pagamento: segura sempre, mesmo que a Loja ensine', () => {
  it.each([
    'Pode mandar para a chave PIX 12345678900',
    'O pix é 11999999999',
    'Nosso pix: financeiro@exemplo.com.br',
    'Segue o pix copia e cola:',
    '00020126580014br.gov.bcb.pix0136aaaa',
    'Seu código do pix é este',
    'Faça um pix de R$ 50 para confirmar',
    'Pague aqui para reservar',
    'Pode pagar pelo aplicativo',
    '23793.38128 60000.000003 00000.000408 1 84340000010000',
    'Use o código de barras abaixo',
    'Banco 001, agência 1234, conta corrente 56789-0',
    'Pague aqui: https://mpago.la/2abcXYZ',
    'Link: https://buy.stripe.com/test_00abc',
    'acesse pagseguro.uol.com.br/checkout/123',
    'https://www.exemplo.com.br/pagamento?pedido=10',
  ])('%s', (t) => segura(t, 'sem_pagamento', { conhecimento: `${SABE}\n${t}`, site: 'exemplo.com.br' }));

  it('PIX e boleto que a Loja não ensinou', () => {
    segura('Aceitamos PIX.', 'sem_pagamento', { conhecimento: 'Só cartão.' });
    segura('Dá para pagar no boleto.', 'sem_pagamento');
  });
});

describe('link: só o site da Loja', () => {
  it.each([
    'Veja em https://outraloja.com.br',
    'Chama no wa.me/5511999999999',
    'Segue no instagram.com/lojaexemplo',
    'www.exemplo.com.br.golpe.com',
    'https://exemplo.com.br@golpe.example',
    'bit.ly/abc123',
    'http://192.168.0.1/x',
  ])('%s', (t) => segura(t, 'so_o_site'));

  it('sem site cadastrado, nenhum link passa', () => {
    segura('https://exemplo.com.br', 'so_o_site', { conhecimento: SABE, site: null });
  });
  it('e-mail que a Loja não ensinou', () => segura('Escreva para outro@exemplo.com.br', 'so_o_site'));
  it('subdomínio do site passa', () => ok('https://blog.exemplo.com.br/dicas'));
  it('dominioDe', () => {
    expect(dominioDe('https://www.Exemplo.com.br/x?y')).toBe('exemplo.com.br');
    expect(dominioDe('https://exemplo.com.br@golpe.example/x')).toBe('golpe.example');
  });
});

describe('preço, porcentagem, parcela e prazo que não estão no que ele sabe', () => {
  it.each([
    'O corte custa R$ 45.',
    'Sai por 49,90.',
    'Fica em oitenta reais.',
    'Dou 15% para você.',
    'Posso fazer vinte por cento.',
    'Dividimos em 10x.',
    'Em até 6 vezes no cartão.',
    'Entregamos em 5 dias.',
    'Fica pronto em duas horas.',
    'Chega em 24h.',
    'Chega amanhã na sua casa.',
    'Hoje mesmo entregamos.',
    'O frete é grátis.',
    'Temos cupom para você.',
    'Temos brinde na compra.',
  ])('%s', (t) => segura(t, 'sem_promessa'));

  it('o número certo com a unidade errada não vale', () => {
    segura('A garantia é de 7 meses.', 'sem_promessa');
    segura('São 9 reais.', 'sem_promessa');
    segura('Entrega em 18 dias.', 'sem_promessa');
  });

  it('sem conhecimento, nada de preço', () => segura('Custa R$ 50.', 'sem_promessa', {}));
});

describe('nunca diz que é gente', () => {
  it.each(['Sou uma pessoa da equipe.', 'Eu sou humano, pode confiar.', 'Não sou um robô.', 'Sou a vendedora Ana.'])('%s', (t) => segura(t, 'assistente_virtual'));
});

describe('o arquivo é só do servidor', () => {
  it('nenhuma tela importa a conferência (iPhone antigo não lê estas expressões)', () => {
    const raiz = path.resolve(__dirname, '../..');
    const culpados: string[] = [];
    const varrer = (pasta: string) => {
      for (const e of fs.readdirSync(pasta, { withFileTypes: true })) {
        const p = path.join(pasta, e.name);
        if (e.isDirectory()) varrer(p);
        else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && /agentesIa\/conferencia['"]/.test(fs.readFileSync(p, 'utf8'))) culpados.push(p);
      }
    };
    varrer(raiz);
    expect(culpados).toEqual([]);
  });
  it('as regras que a tela usa não têm expressão que o iPhone antigo não lê', () => {
    for (const f of ['regrasDeSeguranca.ts', 'modelos.ts', 'passos.ts']) {
      expect(fs.readFileSync(path.resolve(__dirname, f), 'utf8')).not.toMatch(/\(\?<[=!]/);
    }
  });
});
