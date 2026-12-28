import { describe, expect, it } from 'vitest';
import { TELAS, caminhoDaTela } from '@/lib/access/telas';
import { definirNomeDoSite, definirTelaDoTitulo, montarTitulo, nomeDaTelaDoCaminho, tituloAtual } from './tituloDaAba';

describe('título da aba (T22)', () => {
  it('cada tela do painel tem o próprio nome, e nenhum se repete', () => {
    const nomes = TELAS.map((t) => nomeDaTelaDoCaminho(caminhoDaTela(t)));
    expect(nomes).toEqual(TELAS.map((t) => t.nome));
    expect(new Set(nomes).size).toBe(nomes.length);
  });

  it('páginas públicas, construtor, endereço desconhecido e página inicial', () => {
    expect(nomeDaTelaDoCaminho('/auth')).toBe('Entrar');
    expect(nomeDaTelaDoCaminho('/cadastro/')).toBe('Cadastro');
    expect(nomeDaTelaDoCaminho('/terms-of-service')).toBe('Termos de Uso');
    expect(nomeDaTelaDoCaminho('/api')).toBe('API e integrações');
    expect(nomeDaTelaDoCaminho('/dashboard/chatbots/aaaaaaaa-0000-4000-8000-000000000001/builder')).toBe('Construtor de chatbot');
    expect(nomeDaTelaDoCaminho('/dashboard/conversations/qualquer')).toBe('Conversas');
    expect(nomeDaTelaDoCaminho('/nao-existe')).toBe('Página não encontrada');
    expect(nomeDaTelaDoCaminho('/')).toBeNull();
  });

  it('monta "Tela · Site", guarda o título do index para a página inicial e aceita outro nome de site', () => {
    document.title = 'ConvoFlow - Gestão Inteligente de WhatsApp';
    definirTelaDoTitulo('Contatos');
    expect(document.title).toBe('Contatos · ConvoFlow');
    definirTelaDoTitulo(null);
    expect(document.title).toBe('ConvoFlow - Gestão Inteligente de WhatsApp');
    definirTelaDoTitulo('Funil de Vendas');
    definirNomeDoSite('Marca Exemplo');
    expect(document.title).toBe('Funil de Vendas · Marca Exemplo');
    expect(tituloAtual()).toBe('Funil de Vendas · Marca Exemplo');
    expect(montarTitulo('Ajuda')).toBe('Ajuda · Marca Exemplo');
    definirNomeDoSite('ConvoFlow');
  });
});
