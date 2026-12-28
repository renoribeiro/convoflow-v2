/**
 * A página de vendas com as chaves LIGADAS (teste grátis, entrega 4).
 *
 * As chaves de verdade estão ligadas desde 2026-11-10; aqui elas são fixadas
 * ligadas para o teste não depender do arquivo.
 * O mock não inventa comportamento: ele chama as funções reais de
 * src/lib/signup/release.ts com o valor da chave que o cenário pede, que é
 * exatamente o que elas fazem com a chave no arquivo. O lado desligado (o
 * desligar de emergência) está em src/lib/signup/release.test.tsx.
 */
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const chaves = vi.hoisted(() => ({ signup: true, trial: true }));

vi.mock('@/lib/signup/release', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/signup/release')>();
  return {
    ...real,
    PUBLIC_SIGNUP_ENABLED: chaves.signup,
    signupEntryPath: () => real.signupEntryPath(chaves.signup),
    salesTrialOn: () => real.salesTrialOn(chaves.signup, chaves.trial),
    startCtaLabel: (on?: boolean) =>
      real.startCtaLabel(on ?? real.salesTrialOn(chaves.signup, chaves.trial)),
  };
});

import LandingPage from '@/pages/LandingPage';
import { COMO_CANCELAR_NO_TESTE, TRIAL_DAYS } from '@/lib/billing/trialOffer';
import { LIMITES_PADRAO } from '@/lib/billing/limitesDoTesteTexto';
import { BOLETO_PRAZOS, BOLETO_SEM_OFERTA, BOLETO_SEM_TESTE, CANCELAMENTO_NA_VENDA } from '@/lib/landing/boletoSemTeste';

function renderPagina() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/auth" element={<p>tela de login</p>} />
        <Route path="/cadastro" element={<p>formulário de cadastro</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

// Os que levam a outra página são links com cara de botão (T40, asChild); o do
// preço navega por clique e continua botão.
const botoesDeComecar = () => [
  ...screen.queryAllByRole('link', { name: /^Começar/ }),
  ...screen.queryAllByRole('button', { name: /^Começar/ }),
];

describe('página de vendas com o cadastro e o teste ligados', () => {
  beforeEach(() => {
    chaves.signup = true;
    chaves.trial = true;
  });

  it('todo "Começar" diz "Começar teste grátis" e leva ao cadastro', () => {
    renderPagina();
    const comecar = botoesDeComecar();
    expect(comecar).toHaveLength(4); // menu, topo, preço, fim
    for (const b of comecar) expect(b).toHaveTextContent(/^Começar teste grátis$/);

    const links = comecar.map((b) => b.closest('a')).filter(Boolean);
    expect(links).toHaveLength(3);
    for (const a of links) expect(a!.getAttribute('href')).toBe('/cadastro');

    fireEvent.click(comecar.find((b) => !b.closest('a'))!);
    expect(screen.getByText('formulário de cadastro')).toBeInTheDocument();
  });

  it('o menu do celular segue a mesma regra', () => {
    renderPagina();
    const abrir = screen
      .getAllByRole('button')
      .find((b) => b.closest('nav') && b.textContent === '' && b.querySelector('svg'))!;
    fireEvent.click(abrir);
    const comecar = botoesDeComecar();
    expect(comecar).toHaveLength(5);
    for (const b of comecar) expect(b).toHaveTextContent(/^Começar teste grátis$/);
  });

  it('o teste aparece como vantagem no topo, no preço e no fim', () => {
    renderPagina();
    expect(screen.getByTestId('hero-teste-gratis')).toHaveTextContent(`${TRIAL_DAYS} dias grátis.`);
    expect(screen.getByTestId('preco-teste-gratis-selo')).toHaveTextContent(`${TRIAL_DAYS} dias grátis para testar`);
    expect(screen.getByTestId('cta-teste-gratis')).toHaveTextContent(`${TRIAL_DAYS} dias grátis`);

    // O preço explica o que os Termos (cláusula 4.3) dizem: cartão no começo,
    // cobrança só no fim, como não pagar nada, um teste por CNPJ ou CPF e os
    // limites do teste (sessão 2).
    const preco = screen.getByTestId('preco-teste-gratis');
    expect(preco).toHaveTextContent('Você cadastra o cartão ao começar');
    expect(preco).toHaveTextContent('só é cobrada no dia em que o teste termina');
    expect(preco).toHaveTextContent(COMO_CANCELAR_NO_TESTE);
    expect(preco).toHaveTextContent('Um teste por CNPJ ou CPF, com limites de uso até o primeiro pagamento.');
    // C03/T06 do checkup de dezembro: o boleto não tem teste, e a página diz.
    expect(preco).toHaveTextContent(BOLETO_SEM_TESTE);
    // Item 11: os prazos do boleto e o cancelamento como ele é.
    expect(preco).toHaveTextContent(BOLETO_PRAZOS);
    expect(screen.getByTestId('preco-cancelamento')).toHaveTextContent(CANCELAMENTO_NA_VENDA);
    expect(document.body.textContent).not.toMatch(/Cancele quando quiser/);
  });

  it('a FAQ ganha "Como funciona o teste grátis?" e o cancelamento cita o teste', () => {
    renderPagina();
    fireEvent.click(screen.getByText('Como funciona o teste grátis?'));
    const teste = screen.getByText(/A primeira assinatura de cada Conta paga no cartão começa com/);
    expect(teste).toHaveTextContent(`${TRIAL_DAYS} dias grátis`);
    expect(teste).toHaveTextContent(BOLETO_SEM_TESTE);
    expect(teste).toHaveTextContent('nada é cobrado durante o teste');
    expect(teste).toHaveTextContent(COMO_CANCELAR_NO_TESTE);
    expect(teste).toHaveTextContent('uma vez por CNPJ ou CPF');
    // Os limites do teste com os números com que a tabela nasce, e o fim deles.
    expect(teste).toHaveTextContent(`até ${LIMITES_PADRAO.teste_lojas} Lojas`);
    expect(teste).toHaveTextContent(`até ${LIMITES_PADRAO.teste_mensagens_dia} mensagens enviadas por dia`);
    expect(teste).toHaveTextContent('tudo isso acaba no primeiro pagamento');
    expect(teste).toHaveTextContent('em até 7 dias da primeira cobrança');

    fireEvent.click(screen.getByText('Posso cancelar a qualquer momento?'));
    const cancelar = screen.getByText(/Gerente da Conta cancela sozinho/);
    expect(cancelar).toHaveTextContent('até o fim do teste grátis ou do ciclo já pago');
    // A exceção do botão (Termos 4.5) e a saída por email: nada novo é cobrado, o vencido continua devido.
    expect(cancelar).toHaveTextContent('Com a mensalidade em dia');
    expect(cancelar).toHaveTextContent('Quando uma mensalidade fica em atraso, o botão deixa de aparecer');
    expect(cancelar).toHaveTextContent('peça o cancelamento pelo email contato@convoflow.com.br');
    expect(cancelar).toHaveTextContent('nenhuma mensalidade nova é cobrada a partir do pedido, e a que já venceu continua devida');
  });
});

describe('só a oferta do teste ligada, sem o cadastro pelo site', () => {
  beforeEach(() => {
    chaves.signup = false;
    chaves.trial = true;
  });

  it('a página não promete o teste: o visitante não teria onde pegá-lo', () => {
    const { container } = renderPagina();
    for (const b of botoesDeComecar()) expect(b).toHaveTextContent(/^Começar Agora$/);
    for (const a of botoesDeComecar().map((b) => b.closest('a')).filter(Boolean)) {
      expect(a!.getAttribute('href')).toBe('/auth');
    }
    expect(container.textContent).not.toMatch(/grátis|teste/i);
  });
});

describe('cadastro ligado sem a oferta (combinação que outro teste proíbe)', () => {
  beforeEach(() => {
    chaves.signup = true;
    chaves.trial = false;
  });

  it('os botões levam ao cadastro, mas nada promete teste', () => {
    const { container } = renderPagina();
    for (const b of botoesDeComecar()) expect(b).toHaveTextContent(/^Começar Agora$/);
    for (const a of botoesDeComecar().map((b) => b.closest('a')).filter(Boolean)) {
      expect(a!.getAttribute('href')).toBe('/cadastro');
    }
    expect(container.textContent).not.toMatch(/grátis|teste/i);
  });

  it('sem a oferta, o preço ainda diz os prazos do boleto e o cancelamento como ele é (item 11)', () => {
    renderPagina();
    expect(screen.getByTestId('preco-boleto')).toHaveTextContent(BOLETO_SEM_OFERTA);
    expect(screen.getByTestId('preco-cancelamento')).toHaveTextContent(CANCELAMENTO_NA_VENDA);
    expect(document.body.textContent).not.toMatch(/Cancele quando quiser/);
  });
});
