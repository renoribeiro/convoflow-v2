/**
 * F7: vazamento de marca. Tudo o que um cliente da Revenda Alfa recebe ou vê
 * por mensagem (emails de acesso de todo tipo, troca de email pelo painel,
 * remetente, resposta, recusa do servidor, manifesto do app instalado) sai
 * com a Alfa e nunca traz a Beta nem o ConvoFlow; o mesmo para a Beta. Os
 * pedaços têm testes próprios; este passa por todos juntos, nas duas marcas.
 * Valores inventados.
 */
import { describe, expect, it } from 'vitest';
import {
  emailDaTrocaParaOAtual,
  emailDaTrocaParaONovo,
  emailsDoPedido,
  type EmailMontado,
} from '../../../supabase/functions/_shared/emails-de-acesso';
import {
  marcaNaMensagem,
  remetenteComMarca,
  responderParaDaMarca,
  type MarcaNaMensagem,
} from '../../../supabase/functions/_shared/marca-nas-mensagens';
import { mensagemSemAcessoDaRevenda } from '../../../supabase/functions/_shared/conta-acesso';
import { responderManifesto } from '@/lib/marca/manifesto';

const CTX = { supabaseUrl: 'https://projeto-teste.supabase.co', siteConvoFlow: 'https://convoflow-revenda-teste.vercel.app' };
const LADOS = {
  alfa: {
    revenda: 'acacacac-0000-4000-8000-000000000001', nome: 'Alfa Atende', dominio: 'revenda-alfa-teste.vercel.app',
    suporte: 'suporte@alfa.revenda-teste.example', cores: ['#1d4ed8', '#f59e0b'] as [string, string], outra: /Beta|beta/,
  },
  beta: {
    revenda: 'acacacac-0000-4000-8000-000000000002', nome: 'Beta Conecta', dominio: 'revenda-beta-teste.vercel.app',
    suporte: 'suporte@beta.revenda-teste.example', cores: ['#0f766e', '#ea580c'] as [string, string], outra: /Alfa|alfa/,
  },
};
const CONVOFLOW = /ConvoFlow|convoflow/;

function marcaDe(l: (typeof LADOS)['alfa']): MarcaNaMensagem {
  return marcaNaMensagem({
    nome: l.nome, logo_path: `${l.revenda}/logo.png`, cor_primaria: l.cores[0], cor_secundaria: l.cores[1],
    email_suporte: l.suporte, dominio: l.dominio,
  }, CTX);
}

const TIPOS = ['invite', 'recovery', 'magiclink', 'signup', 'email', 'reauthentication', 'email_change',
  'password_changed_notification', 'email_changed_notification', 'identity_linked_notification', 'mfa_factor_enrolled_notification'];

function todosOsEmails(marca: MarcaNaMensagem): EmailMontado[] {
  const emails: EmailMontado[] = [];
  for (const tipo of TIPOS) {
    emails.push(...emailsDoPedido({
      user: { id: 'bbbbbbbb-0000-4000-8000-000000000012', email: 'gerente@cliente.example', new_email: 'novo@cliente.example' },
      email_data: {
        email_action_type: tipo, token: '123456', token_hash: 'a'.repeat(56), token_new: '654321', token_hash_new: 'b'.repeat(56),
        old_email: 'antigo@cliente.example', site_url: 'https://convoflow-revenda-teste.vercel.app',
      },
    }, marca));
  }
  emails.push(emailDaTrocaParaONovo(marca, 'novo@cliente.example', 'c'.repeat(43)));
  emails.push(emailDaTrocaParaOAtual(marca, 'gerente@cliente.example', 'd'.repeat(43), 'novo@cliente.example'));
  return emails;
}

const links = (html: string): string[] => [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1] ?? '');

describe.each(Object.entries(LADOS))('marca %s', (_nome, lado) => {
  const marca = marcaDe(lado);

  it('todo email de acesso e de troca: a marca dela, links só no domínio dela, nada da outra nem do ConvoFlow', () => {
    const emails = todosOsEmails(marca);
    expect(emails.length).toBeGreaterThanOrEqual(10);
    for (const e of emails) {
      const tudo = `${e.assunto}\n${e.html}\n${e.texto}`;
      expect(tudo).toContain(lado.nome);
      expect(tudo).not.toMatch(lado.outra);
      expect(tudo).not.toMatch(CONVOFLOW);
      for (const l of links(e.html)) {
        if (l.startsWith('mailto:')) continue;
        expect(l.startsWith(`https://${lado.dominio}/`), `${e.assunto}: ${l}`).toBe(true);
      }
    }
  });

  it('remetente com o nome dela e resposta para o suporte dela', () => {
    expect(remetenteComMarca('ConvoFlow <acesso@envio.example>', marca)).toBe(`${lado.nome} <acesso@envio.example>`);
    expect(responderParaDaMarca(marca)).toBe(lado.suporte);
  });

  it('recusa do servidor com a Conta sem acesso ou suspensa: só a marca dela', () => {
    for (const suspensa of [false, true]) {
      const frase = mensagemSemAcessoDaRevenda(lado.nome, suspensa);
      expect(frase).toContain(lado.nome);
      expect(frase).not.toMatch(lado.outra);
      expect(frase).not.toMatch(CONVOFLOW);
      expect(frase).not.toMatch(/assinatura|plano|pagamento/i);
    }
  });

  it('app instalado no domínio dela: nome e ícone dela', async () => {
    const r = await responderManifesto(lado.dominio, {
      supabaseUrl: CTX.supabaseUrl,
      buscarMarca: async (d) => (d === lado.dominio
        ? { nome: lado.nome, icone_path: `${lado.revenda}/icone.png`, cor_primaria: lado.cores[0], cor_secundaria: lado.cores[1] }
        : null),
      baixarIcone: async () => null,
    });
    expect(JSON.parse(r.corpo).name).toBe(lado.nome);
    expect(r.corpo).not.toMatch(lado.outra);
    expect(r.corpo).not.toMatch(CONVOFLOW);
  });
});
