import { describe, expect, it, vi } from 'vitest';
import {
  assinaturaDaMarca,
  buscarMarcaDaConta,
  buscarMarcaDoUsuario,
  marcaNaMensagem,
  remetenteComMarca,
  responderParaDaMarca,
  siteDoConvoFlow,
  urlDoLogo,
  type LinhaDaMarcaNaMensagem,
} from '../../../supabase/functions/_shared/marca-nas-mensagens.ts';
import { calcularCoresDaMarca } from './cores';
import { contrasteEntre, CONTRASTE_MINIMO } from '@/lib/cores/tintaLegivel';
import { EMAIL_SUPORTE_CONVOFLOW, SITE_CONVOFLOW } from './padrao';

// Revenda F3: a marca nos emails e mensagens do servidor. Dados inventados.
const CTX = { supabaseUrl: 'https://projeto-teste.supabase.example', siteConvoFlow: 'https://site-teste.example' };

const LINHA_ALFA: LinhaDaMarcaNaMensagem = {
  nome: 'Alfa Atende',
  logo_path: 'acacacac-0000-4000-8000-000000000001/logo claro.png',
  cor_primaria: '#1e6fd9',
  cor_secundaria: '#f59e0b',
  email_suporte: 'suporte@alfa.example',
  dominio: 'app.alfa.example',
};
const LINHA_BETA: LinhaDaMarcaNaMensagem = {
  nome: 'Beta Conecta',
  logo_path: null,
  cor_primaria: '#0d8f8f',
  cor_secundaria: '#f97316',
  email_suporte: 'suporte@beta.example',
  dominio: 'app.beta.example',
};

describe('marcaNaMensagem: a marca da Conta nos emails', () => {
  it('sem linha (Conta sem Revenda): ConvoFlow, com o site deste ambiente', () => {
    const m = marcaNaMensagem(null, CTX);
    expect(m.padrao).toBe(true);
    expect(m.nome).toBe('ConvoFlow');
    expect(m.site).toBe('https://site-teste.example');
    expect(m.noDominioDaMarca).toBe(false);
    expect(m.emailSuporte).toBe(EMAIL_SUPORTE_CONVOFLOW);
    expect(m.logoUrl).toBeNull();
  });

  it('site do ConvoFlow: APP_URL vira só a origem; vazio ou http de fora cai no padrão', () => {
    expect(siteDoConvoFlow({ supabaseUrl: '', siteConvoFlow: 'https://site-teste.example/painel/' })).toBe('https://site-teste.example');
    expect(siteDoConvoFlow({ supabaseUrl: '' })).toBe(SITE_CONVOFLOW);
    expect(siteDoConvoFlow({ supabaseUrl: '', siteConvoFlow: 'http://site-teste.example' })).toBe(SITE_CONVOFLOW);
    expect(siteDoConvoFlow({ supabaseUrl: '', siteConvoFlow: 'http://localhost:8080' })).toBe('http://localhost:8080');
  });

  it('Revenda Alfa: nome, logo do balde, domínio pronto, suporte e cores da regra de contraste', () => {
    const m = marcaNaMensagem(LINHA_ALFA, CTX);
    const cores = calcularCoresDaMarca('#1e6fd9', '#f59e0b')!;
    expect(m.padrao).toBe(false);
    expect(m.nome).toBe('Alfa Atende');
    expect(m.logoUrl).toBe(
      'https://projeto-teste.supabase.example/storage/v1/object/public/marcas/acacacac-0000-4000-8000-000000000001/logo%20claro.png',
    );
    expect(m.site).toBe('https://app.alfa.example');
    expect(m.noDominioDaMarca).toBe(true);
    expect(m.emailSuporte).toBe('suporte@alfa.example');
    expect(m.paleta.botao).toBe(cores.primaria.fundo);
    expect(m.paleta.textoDoBotao).toBe(cores.primaria.textoSobreFundo);
    expect(m.paleta.destaque).toBe(cores.primaria.tintaClara);
  });

  it('Revenda Beta: a cor que não dá leitura é ajustada; texto do botão sempre legível', () => {
    const m = marcaNaMensagem(LINHA_BETA, CTX);
    expect(m.nome).toBe('Beta Conecta');
    expect(m.site).toBe('https://app.beta.example');
    expect(m.logoUrl).toBeNull();
    expect(contrasteEntre(m.paleta.botao, m.paleta.textoDoBotao)!).toBeGreaterThanOrEqual(CONTRASTE_MINIMO);
    expect(contrasteEntre(m.paleta.destaque, m.paleta.cartao)!).toBeGreaterThanOrEqual(CONTRASTE_MINIMO);
  });

  it('marca sem domínio pronto: nome e cores da marca, links no endereço do ConvoFlow', () => {
    const m = marcaNaMensagem({ ...LINHA_ALFA, dominio: null }, CTX);
    expect(m.nome).toBe('Alfa Atende');
    expect(m.site).toBe('https://site-teste.example');
    expect(m.noDominioDaMarca).toBe(false);
  });

  it('domínio estranho vindo do banco não vira link (porta, caminho, espaço)', () => {
    for (const dominio of ['app.alfa.example:8443', 'app.alfa.example/x', 'app alfa.example', 'javascript:alert(1)']) {
      expect(marcaNaMensagem({ ...LINHA_ALFA, dominio }, CTX).site).toBe('https://site-teste.example');
    }
  });

  it('linha sem nome ou com cor inválida: na dúvida, ConvoFlow (nunca meia marca)', () => {
    expect(marcaNaMensagem({ ...LINHA_ALFA, nome: '  ' }, CTX).padrao).toBe(true);
    expect(marcaNaMensagem({ ...LINHA_ALFA, cor_primaria: 'azul' }, CTX).padrao).toBe(true);
  });

  it('logo: caminho que sai da pasta não vira endereço', () => {
    expect(urlDoLogo(CTX.supabaseUrl, '../outra/logo.png')).toBeNull();
    expect(urlDoLogo(CTX.supabaseUrl, '/raiz.png')).toBeNull();
    expect(urlDoLogo(CTX.supabaseUrl, null)).toBeNull();
  });
});

describe('remetente, resposta e assinatura', () => {
  const alfa = marcaNaMensagem(LINHA_ALFA, CTX);
  const convo = marcaNaMensagem(null, CTX);

  it('ConvoFlow: remetente exatamente como configurado; Revenda: só o nome muda', () => {
    expect(remetenteComMarca('ConvoFlow Acesso <acesso@convoflow.example>', convo)).toBe('ConvoFlow Acesso <acesso@convoflow.example>');
    expect(remetenteComMarca('ConvoFlow <acesso@convoflow.example>', alfa)).toBe('Alfa Atende <acesso@convoflow.example>');
    expect(remetenteComMarca('acesso@convoflow.example', alfa)).toBe('Alfa Atende <acesso@convoflow.example>');
  });

  it('nome da marca não quebra o cabeçalho do email', () => {
    const m = { padrao: false, nome: 'Alfa "Atende"\r\nBcc: <x@y.example>' };
    expect(remetenteComMarca('acesso@convoflow.example', m)).toBe('Alfa Atende Bcc x y.example <acesso@convoflow.example>');
  });

  it('resposta vai para o suporte da Revenda; no ConvoFlow, como antes (nenhuma)', () => {
    expect(responderParaDaMarca(alfa)).toBe('suporte@alfa.example');
    expect(responderParaDaMarca(convo)).toBeUndefined();
  });

  it('assinatura das mensagens do sistema', () => {
    expect(assinaturaDaMarca(alfa)).toBe('Equipe Alfa Atende');
    expect(assinaturaDaMarca(convo)).toBe('Equipe ConvoFlow');
  });
});

describe('busca no banco', () => {
  const CONTA = 'aaaaaaaa-0000-4000-8000-000000000001';
  const PESSOA = 'bbbbbbbb-0000-4000-8000-000000000001';

  it('marca da Conta: pergunta pelo tenant, devolve a marca', async () => {
    const rpc = vi.fn(async () => ({ data: [LINHA_ALFA], error: null }));
    const m = await buscarMarcaDaConta({ rpc }, CONTA, CTX);
    expect(rpc).toHaveBeenCalledWith('marca_da_conta', { p_tenant: CONTA });
    expect(m.nome).toBe('Alfa Atende');
  });

  it('erro, exceção, nada ou tenant que não é UUID: ConvoFlow', async () => {
    expect((await buscarMarcaDaConta({ rpc: async () => ({ data: null, error: { message: 'x' } }) }, CONTA, CTX)).padrao).toBe(true);
    expect((await buscarMarcaDaConta({ rpc: async () => { throw new Error('rede'); } }, CONTA, CTX)).padrao).toBe(true);
    expect((await buscarMarcaDaConta({ rpc: async () => ({ data: [], error: null }) }, CONTA, CTX)).padrao).toBe(true);
    const rpc = vi.fn();
    expect((await buscarMarcaDaConta({ rpc }, 'tenant-a', CTX)).padrao).toBe(true);
    expect((await buscarMarcaDaConta({}, CONTA, CTX)).padrao).toBe(true);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('marca da pessoa: manda a dica só quando é UUID', async () => {
    const rpc = vi.fn(async () => ({ data: [LINHA_BETA], error: null }));
    expect((await buscarMarcaDoUsuario({ rpc }, PESSOA, CONTA, CTX)).nome).toBe('Beta Conecta');
    expect(rpc).toHaveBeenLastCalledWith('marca_do_usuario', { p_user: PESSOA, p_tenant_dica: CONTA });
    await buscarMarcaDoUsuario({ rpc }, PESSOA, 'qualquer coisa', CTX);
    expect(rpc).toHaveBeenLastCalledWith('marca_do_usuario', { p_user: PESSOA, p_tenant_dica: null });
  });
});
