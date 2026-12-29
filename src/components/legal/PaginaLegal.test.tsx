/**
 * As páginas dos Termos e da Política: sem escolha abrem a versão em vigor no
 * dia; ?versao= abre outra, sempre dizendo a situação dela (achado C09).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { PaginaLegal } from './PaginaLegal';
import TermsOfService from '@/pages/TermsOfService';
import PrivacyPolicy from '@/pages/PrivacyPolicy';
import type { VersaoDoTexto } from '@/lib/legal/versions';

const VERSOES: VersaoDoTexto[] = [
  { versao: '2026-11-09', valeDesde: null },
  { versao: '2026-12-10', valeDesde: '2027-01-09' },
  { versao: '2026-12-29', valeDesde: '2027-01-28' },
];
const TEXTOS = {
  '2026-11-09': () => <p>texto de novembro</p>,
  '2026-12-10': () => <p>texto de dezembro</p>,
  '2026-12-29': () => <p>texto do fim de dezembro</p>,
};

function abrir(hoje: string, endereco = '/terms-of-service') {
  return render(
    <MemoryRouter initialEntries={[endereco]}>
      <PaginaLegal titulo="Termos de Uso" caminho="/terms-of-service" versoes={VERSOES} textos={TEXTOS} hoje={hoje} />
    </MemoryRouter>,
  );
}
const situacao = () => document.querySelector('[data-situacao-da-versao]');

describe('PaginaLegal', () => {
  it('sem escolha, abre a em vigor e anuncia as duas que vêm', () => {
    abrir('2026-12-30');
    expect(screen.getByText('texto de novembro')).toBeInTheDocument();
    expect(screen.getByText('Última atualização: 9 de novembro de 2026')).toBeInTheDocument();
    expect(situacao()).toHaveAttribute('data-situacao-da-versao', 'em_vigor');
    expect(situacao()).toHaveTextContent('Versão em vigor até 08/01/2027.');
    expect(situacao()).toHaveTextContent('Nova versão, de 10 de dezembro de 2026: passa a valer em 09/01/2027.');
    expect(situacao()).toHaveTextContent('Nova versão, de 29 de dezembro de 2026: passa a valer em 28/01/2027.');
    expect(screen.getByRole('link', { name: 'Ler a versão de 29/12/2026' })).toHaveAttribute(
      'href',
      '/terms-of-service?versao=2026-12-29',
    );
  });

  it('a versão anunciada diz quando passa a valer e o que vale até lá', () => {
    abrir('2026-12-30', '/terms-of-service?versao=2026-12-29');
    expect(screen.getByText('texto do fim de dezembro')).toBeInTheDocument();
    expect(situacao()).toHaveAttribute('data-situacao-da-versao', 'futura');
    expect(situacao()).toHaveTextContent(
      'Esta versão passa a valer em 28/01/2027. Até lá, vale a versão de 9 de novembro de 2026 e, a partir de 09/01/2027, a de 10 de dezembro de 2026.',
    );
    expect(screen.getByRole('link', { name: 'Ler a versão em vigor, de 09/11/2026' })).toHaveAttribute(
      'href',
      '/terms-of-service',
    );
  });

  it('a do meio, anunciada, diz até quando vale', () => {
    abrir('2026-12-30', '/terms-of-service?versao=2026-12-10');
    expect(situacao()).toHaveTextContent('Esta versão passa a valer em 09/01/2027 e vale até 27/01/2027.');
  });

  it('no dia em que a nova vale, ela abre sozinha; a antiga diz que não vale mais', () => {
    abrir('2027-01-09');
    expect(screen.getByText('texto de dezembro')).toBeInTheDocument();
    expect(situacao()).toHaveTextContent('Versão em vigor até 27/01/2027.');
    document.body.innerHTML = '';
    abrir('2027-01-09', '/terms-of-service?versao=2026-11-09');
    expect(situacao()).toHaveAttribute('data-situacao-da-versao', 'anterior');
    expect(situacao()).toHaveTextContent('Esta versão valeu até 08/01/2027. Ela não vale mais.');
  });

  it('a última, já valendo, diz só "Versão em vigor."', () => {
    abrir('2027-02-01');
    expect(screen.getByText('texto do fim de dezembro')).toBeInTheDocument();
    expect(situacao()).toHaveTextContent(/^Versão em vigor\.$/);
  });

  it('versão desconhecida no endereço cai na em vigor', () => {
    abrir('2026-12-30', '/terms-of-service?versao=2020-01-01');
    expect(screen.getByText('texto de novembro')).toBeInTheDocument();
  });
});

describe('as páginas de verdade', () => {
  afterEach(() => vi.useRealTimers());

  it.each([
    ['Termos de Uso', TermsOfService, '/terms-of-service'],
    ['Política de Privacidade', PrivacyPolicy, '/privacy-policy'],
  ])('%s: antes de 09/01/2027 vale a de 9/11 e a de 10/12 é anunciada', (_nome, Pagina, caminho) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-22T15:00:00Z'));
    render(
      <MemoryRouter initialEntries={[caminho]}>
        <Pagina />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Última atualização: 9 de novembro de 2026/)).toBeInTheDocument();
    expect(situacao()).toHaveTextContent('Versão em vigor até 08/01/2027.');
    expect(screen.getByRole('link', { name: 'Ler a versão de 10/12/2026' })).toHaveAttribute(
      'href',
      `${caminho}?versao=2026-12-10`,
    );
  });

  it.each([
    ['Termos de Uso', TermsOfService, '/terms-of-service'],
    ['Política de Privacidade', PrivacyPolicy, '/privacy-policy'],
  ])('%s: a partir de 09/01/2027 (Brasília) abre a de 10/12', (_nome, Pagina, caminho) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    // 03h00 UTC = 00h00 em Brasília.
    vi.setSystemTime(new Date('2027-01-09T03:00:00Z'));
    render(
      <MemoryRouter initialEntries={[caminho]}>
        <Pagina />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Última atualização: 10 de dezembro de 2026/)).toBeInTheDocument();
  });
});

describe('links entre Termos e Política dentro de uma versão', () => {
  afterEach(() => vi.useRealTimers());
  const linksPara = (destino: string) =>
    screen
      .getAllByRole('link')
      .map((a) => a.getAttribute('href') ?? '')
      .filter((h) => h.startsWith(destino));

  it.each([
    ['Termos de Uso', TermsOfService, '/terms-of-service', '/privacy-policy'],
    ['Política de Privacidade', PrivacyPolicy, '/privacy-policy', '/terms-of-service'],
  ])('%s de 29/12: os links para o outro texto abrem a mesma versão', (_nome, Pagina, caminho, outro) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-30T15:00:00Z'));
    render(
      <MemoryRouter initialEntries={[`${caminho}?versao=2026-12-29`]}>
        <Pagina />
      </MemoryRouter>,
    );
    const links = linksPara(outro);
    expect(links.length).toBeGreaterThan(0);
    for (const h of links) expect(h).toBe(`${outro}?versao=2026-12-29`);
  });

  it.each([
    ['Termos de Uso', TermsOfService, '/terms-of-service', '/privacy-policy'],
    ['Política de Privacidade', PrivacyPolicy, '/privacy-policy', '/terms-of-service'],
  ])('%s sem escolha, depois de 28/01/2027: os links abrem a em vigor', (_nome, Pagina, caminho, outro) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-28T15:00:00Z'));
    render(
      <MemoryRouter initialEntries={[caminho]}>
        <Pagina />
      </MemoryRouter>,
    );
    expect(screen.getByText(/Última atualização: 29 de dezembro de 2026/)).toBeInTheDocument();
    const links = linksPara(outro);
    expect(links.length).toBeGreaterThan(0);
    for (const h of links) expect(h).toBe(outro);
  });
});
