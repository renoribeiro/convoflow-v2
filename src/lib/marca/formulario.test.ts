import { describe, expect, it } from 'vitest';
import { desligadaPorFaltaDosTermos, mensagemDoErroDaMarca, normalizarSite, validarMarca, type DadosDaMarca } from './formulario';
import { dominioDoConvoFlow, normalizarDominio, pareceDominioRaiz, problemaDoDominio } from './dominio';

const BOA: DadosDaMarca = {
  nome: 'Alfa Atende',
  cor_primaria: '#1e6fd9',
  cor_secundaria: '#f59e0b',
  email_suporte: 'suporte@alfa.example',
  whatsapp_suporte: '',
  logo_path: null,
  logo_escuro_path: null,
  icone_path: null,
  site_url: '',
  termos_url: 'https://www.alfa.example/termos',
  ativa: true,
};

describe('Termos da Revenda', () => {
  it('marca ligada sem o endereço não passa; desligada passa', () => {
    expect(validarMarca({ ...BOA, termos_url: '' }).termos_url).toMatch(/precisa do endereço dos Termos/);
    expect(validarMarca({ ...BOA, termos_url: '', ativa: false })).toEqual({});
    expect(validarMarca(BOA)).toEqual({});
  });

  it('só https completo, e nunca os Termos do ConvoFlow', () => {
    for (const u of ['http://www.alfa.example/termos', 'www.alfa.example/termos', 'javascript:alert(1)']) {
      expect(validarMarca({ ...BOA, termos_url: u }).termos_url).toMatch(/https/);
    }
    for (const u of ['https://www.convoflow.com.br/terms-of-service', 'https://convoflow.com.br']) {
      expect(validarMarca({ ...BOA, termos_url: u }).termos_url).toMatch(/própria Revenda/);
    }
    expect(validarMarca({ ...BOA, termos_url: 'https://naoconvoflow.com.br/termos' })).toEqual({});
  });

  it('diz quando a marca está desligada por falta do endereço', () => {
    expect(desligadaPorFaltaDosTermos({ ativa: false, termos_url: '' })).toBe(true);
    expect(desligadaPorFaltaDosTermos({ ativa: false, termos_url: null })).toBe(true);
    expect(desligadaPorFaltaDosTermos({ ativa: false, termos_url: 'https://www.alfa.example/termos' })).toBe(false);
    expect(desligadaPorFaltaDosTermos({ ativa: true, termos_url: 'https://www.alfa.example/termos' })).toBe(false);
  });

  it('a recusa do banco aparece como veio; erro de regra da tabela, não', () => {
    const frase = 'Para ligar a marca, informe o endereço dos Termos de Uso da própria Revenda.';
    expect(mensagemDoErroDaMarca({ code: '23514', message: frase })).toBe(frase);
    expect(mensagemDoErroDaMarca({ code: '23514', message: 'violates check constraint "marcas_ativa_so_com_termos"' })).toMatch(/Algum campo/);
  });
});

describe('domínios', () => {
  it('normaliza o que a pessoa cola', () => {
    expect(normalizarDominio(' https://App.Alfa.com.br:443/login ')).toBe('app.alfa.com.br');
  });

  it('domínio do ConvoFlow nunca vira marca de Revenda', () => {
    for (const d of [
      'convoflow.com.br',
      'www.convoflow.com.br',
      'api.convoflow.com.br',
      'convoflow.vercel.app',
      'www.convoflow.vercel.app',
      'convoflow-revenda-teste.vercel.app',
    ]) {
      expect(dominioDoConvoFlow(d)).toBe(true);
      expect(problemaDoDominio(d)).toMatch(/ConvoFlow/);
    }
    expect(problemaDoDominio('revenda-alfa-teste.vercel.app')).toBeNull();
    expect(problemaDoDominio('sem ponto')).toMatch(/não é um domínio/);
  });

  it('recomenda subdomínio: reconhece o domínio raiz', () => {
    expect(pareceDominioRaiz('alfa.com.br')).toBe(true);
    expect(pareceDominioRaiz('alfa.com')).toBe(true);
    expect(pareceDominioRaiz('app.alfa.com.br')).toBe(false);
    expect(pareceDominioRaiz('app.alfa.com')).toBe(false);
  });
});

describe('formulário da marca', () => {
  it('marca completa passa', () => {
    expect(validarMarca(BOA)).toEqual({});
    expect(validarMarca({ ...BOA, site_url: 'HTTPS://WWW.Alfa.example/' })).toEqual({});
  });

  it('cada regra do banco vira frase', () => {
    const erros = validarMarca({
      ...BOA,
      nome: 'A',
      cor_primaria: 'azul',
      email_suporte: '',
      whatsapp_suporte: 'http://outro.site',
      site_url: 'http://alfa.example',
    });
    expect(Object.keys(erros).sort()).toEqual(['cor_primaria', 'email_suporte', 'nome', 'site_url', 'whatsapp_suporte']);
    expect(mensagemDoErroDaMarca({ code: '42501' })).toMatch(/Superadmin/);
  });

  it('site da Revenda: endereço https normalizado', () => {
    expect(normalizarSite(' HTTPS://WWW.Alfa.example/ ')).toBe('https://www.alfa.example');
    expect(normalizarSite('https://alfa.example/Contato')).toBe('https://alfa.example/Contato');
    expect(normalizarSite('')).toBe('');
    expect(validarMarca({ ...BOA, site_url: 'javascript:alert(1)' }).site_url).toBeTruthy();
  });
});
