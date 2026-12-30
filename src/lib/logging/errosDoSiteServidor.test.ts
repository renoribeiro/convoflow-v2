/**
 * Regras da função erros-do-site (supabase/functions/_shared/erros-do-site.ts)
 * e a limpeza do texto livre (src/lib/logging/limparTexto.ts). Checkup
 * 2026-12, S11 passo 2. Dados inventados.
 */
import { describe, expect, it } from 'vitest';
import {
  MAXIMO_DE_REGISTROS,
  errosDoSiteLigado,
  hashDaOrigem,
  ipDoPedido,
  navegadorDoUA,
  normalizarLote,
  origemPermitida,
  pareceJwtDeSessao,
} from '../../../supabase/functions/_shared/erros-do-site.ts';
import { limparTextoLivre } from './limparTexto';

describe('limparTextoLivre', () => {
  it.each([
    ['falhou para fulano@exemplo.com.br', 'falhou para :email'],
    ['telefone (11) 99999-9999 inválido', 'telefone :numero inválido'],
    ['documento 123.456.789-09', 'documento :numero'],
    ['contato aaaaaaaa-0000-4000-8000-000000000001 sumiu', 'contato :id sumiu'],
    ['token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.assinatura', 'token :codigo'],
    ['chave sb_secret_FAKE123 recusada', 'chave :codigo recusada'],
    ['cliente cus_FAKE123 sem cartão', 'cliente :codigo sem cartão'],
    ['abriu https://exemplo.com.br/definir-senha#access_token=x', 'abriu :endereco'],
    ['erro 500 na linha 42', 'erro 500 na linha 42'],
  ])('%s', (entrada, saida) => {
    expect(limparTextoLivre(entrada, 300)).toBe(saida);
  });

  it('corta no tamanho e devolve nulo para vazio ou não texto', () => {
    expect(limparTextoLivre('a'.repeat(10), 5)).toBe('aaaa…');
    expect(limparTextoLivre('   ', 10)).toBeNull();
    expect(limparTextoLivre(42, 10)).toBeNull();
  });
});

describe('normalizarLote', () => {
  it('fica só com error e warn, campos fechados, caminho e texto limpos', () => {
    const lote = normalizarLote({
      registros: [
        {
          nivel: 'error', categoria: 'ui', mensagem: 'quebrou para fulano@exemplo.com.br',
          erro_nome: 'TypeError', erro_mensagem: 'x', componente: 'ContactsTable', acao: 'excluir',
          caminho: '/dashboard/contacts/aaaaaaaa-0000-4000-8000-000000000001?contact=1#access_token=abc',
          contactName: 'Fulano Exemplo', usuario_id: 'aaaaaaaa-0000-4000-8000-000000000009',
        },
        { nivel: 'info', categoria: 'ui', mensagem: 'não vai' },
        { nivel: 'warn', categoria: 'inventada', mensagem: 'vira system' },
        { nivel: 'error', categoria: 'ui', mensagem: '   ' },
        'lixo',
      ],
    });
    expect(lote).toEqual([
      {
        nivel: 'error', categoria: 'ui', mensagem: 'quebrou para :email', erro_nome: 'TypeError',
        erro_mensagem: 'x', componente: 'ContactsTable', acao: 'excluir', caminho: '/dashboard/contacts/:id',
      },
      {
        nivel: 'warn', categoria: 'system', mensagem: 'vira system', erro_nome: null,
        erro_mensagem: null, componente: null, acao: null, caminho: '/',
      },
    ]);
    expect(JSON.stringify(lote)).not.toMatch(/Fulano|usuario_id|access_token|aaaaaaaa/);
  });

  it(`no máximo ${MAXIMO_DE_REGISTROS} por corpo; corpo fora do formato vira nada`, () => {
    const muitos = Array.from({ length: 15 }, (_, i) => ({ nivel: 'error', categoria: 'system', mensagem: `e${i}` }));
    expect(normalizarLote({ registros: muitos })).toHaveLength(MAXIMO_DE_REGISTROS);
    expect(normalizarLote(null)).toEqual([]);
    expect(normalizarLote({ registros: 'x' })).toEqual([]);
    expect(normalizarLote([{ nivel: 'error' }])).toEqual([]);
  });
});

describe('portas da função', () => {
  it('só "true" liga a gravação', () => {
    expect(errosDoSiteLigado('true')).toBe(true);
    expect(errosDoSiteLigado(' TRUE ')).toBe(true);
    for (const v of [undefined, null, '', 'false', '1', 'sim']) expect(errosDoSiteLigado(v)).toBe(false);
  });

  it('origem: só a que o CORS devolveu igual', () => {
    expect(origemPermitida('https://www.convoflow.com.br', 'https://www.convoflow.com.br')).toBe(true);
    expect(origemPermitida('https://intruso.example', 'https://convoflow.com.br')).toBe(false);
    expect(origemPermitida(null, 'https://convoflow.com.br')).toBe(false);
  });

  it('só um JWT identifica a pessoa; a chave publishable não', () => {
    expect(pareceJwtDeSessao('Bearer eyJa.eyJb.c')).toBe('eyJa.eyJb.c');
    expect(pareceJwtDeSessao('Bearer sb_publishable_FAKE')).toBeNull();
    expect(pareceJwtDeSessao(null)).toBeNull();
  });

  it('endereço, navegador e hash da origem', async () => {
    expect(ipDoPedido(new Headers({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }))).toBe('203.0.113.7');
    expect(ipDoPedido(new Headers())).toBeNull();
    expect(navegadorDoUA('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36'))
      .toBe('Chrome 140, Windows');
    expect(navegadorDoUA('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'))
      .toBe('Safari 17, iOS');
    expect(navegadorDoUA(null)).toBeNull();
    const h1 = await hashDaOrigem('203.0.113.7', '2026-12-29', 'sal-de-teste');
    const h2 = await hashDaOrigem('203.0.113.7', '2026-12-30', 'sal-de-teste');
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    expect(h1).not.toBe(h2);
    expect(h1).not.toContain('203');
    expect(await hashDaOrigem(null, '2026-12-29', 'sal')).toBeNull();
  });
});
