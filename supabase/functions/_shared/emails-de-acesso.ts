// =============================================================================
// emails-de-acesso — os emails de login com a marca (Revenda, fase F3).
//
// Quem chama: a função email-de-acesso, que o Supabase Auth chama no lugar do
// envio próprio dele (Send Email Hook, planos Free e Pro, sem custo). Até a F3
// estes emails eram os modelos fixos docs/email_convite.html e
// docs/email_recuperacao_senha.html, colados no painel do Supabase.
//
// O QUE SAI
//   - Convite e nova senha: o mesmo texto e o mesmo desenho dos modelos de
//     docs/ quando a marca é ConvoFlow. Numa Revenda, o nome, o logo e as
//     cores dela, e os links no domínio pronto dela (marca-nas-mensagens.ts).
//   - Link para entrar, confirmação de cadastro, troca de email, código de
//     confirmação e os avisos de segurança: o produto não manda nenhum deles
//     hoje (só convite e nova senha), mas se o Supabase mandar, sai com a
//     marca certa em vez de sair sem nada.
//
// OS LINKS
//   Sempre {site da marca}/definir-senha?token_hash=...&type=... (o "link
//   novo" de src/lib/auth/linkDoEmail.ts): abre a página sem gastar o acesso,
//   e só o clique em "Continuar" usa. Robô de email não gasta o link.
//
// Arquivo puro: o Vitest testa em src/lib/marca/emailsDeAcesso.test.ts.
// =============================================================================

import {
  assinaturaDaMarca,
  escaparHtml,
  linkDaMarca,
  type MarcaNaMensagem,
} from './marca-nas-mensagens.ts';

/**
 * Validade do botão e do código. Quem decide é o Supabase Auth
 * (mailer_otp_exp = 3600, conferido em 2026-11-11, docs/RUNBOOK_links_de_email.md).
 * Mudou lá, mude aqui.
 */
export const VALIDADE_DO_ACESSO = '1 hora';

/** O que o Supabase Auth manda para o gancho (só o que usamos). */
export interface PedidoDoGancho {
  user: {
    id: string;
    email?: string | null;
    new_email?: string | null;
    user_metadata?: Record<string, unknown> | null;
  };
  email_data: {
    token?: string | null;
    token_hash?: string | null;
    token_new?: string | null;
    token_hash_new?: string | null;
    email_action_type: string;
    old_email?: string | null;
    redirect_to?: string | null;
    site_url?: string | null;
  };
}

export interface EmailMontado {
  para: string;
  assunto: string;
  html: string;
  texto: string;
}

interface Botao {
  texto: string;
  link: string;
}

export interface PartesDoEmail {
  /** Texto do <title> e da aba do navegador. */
  titulo: string;
  /** Texto curto que aparece ao lado do assunto na caixa de entrada. */
  previa: string;
  cabecalho: string;
  /** Parágrafos já em texto puro (escapados aqui). O último ganha mais espaço. */
  paragrafos: string[];
  botao?: Botao;
  /** Frase pequena logo abaixo do botão. */
  dicaDoBotao?: string;
  codigo?: { valor: string; link?: string };
  rodape: string;
  /**
   * Quem assina no rodapé. Sem isto: "Equipe <marca>" e o suporte da marca.
   * O aviso de atraso da Revenda (F5) assina como o ConvoFlow: é a plataforma
   * falando com a Revenda, com a cara da marca dela.
   */
  assinatura?: { nome: string; email: string };
}
type Partes = PartesDoEmail;

const FONTE = 'Arial, Helvetica, sans-serif';

/** O topo: o "ConvoFlow" de sempre, o logo da Revenda ou o nome dela. */
function topo(marca: MarcaNaMensagem): string {
  const p = marca.paleta;
  if (marca.padrao) {
    // Igual aos modelos de docs/: "Convo" escuro e "Flow" verde.
    return `<td align="center" style="padding:0 0 24px 0; font-family:${FONTE}; font-size:26px; font-weight:bold; color:${p.texto}; letter-spacing:0.5px;">
              Convo<span style="color:${p.apagado};">Flow</span>
            </td>`;
  }
  const nome = escaparHtml(marca.nome);
  if (marca.logoUrl) {
    return `<td align="center" style="padding:0 0 24px 0;">
              <img src="${escaparHtml(marca.logoUrl)}" alt="${nome}" height="48" style="display:block; height:48px; max-height:48px; width:auto; max-width:240px; border:0; outline:none; text-decoration:none;">
            </td>`;
  }
  return `<td align="center" style="padding:0 0 24px 0; font-family:${FONTE}; font-size:26px; font-weight:bold; color:${p.destaque}; letter-spacing:0.5px;">
              ${nome}
            </td>`;
}

function botaoHtml(marca: MarcaNaMensagem, b: Botao): string {
  const p = marca.paleta;
  const link = escaparHtml(b.link);
  const texto = escaparHtml(b.texto);
  return `<!-- Botão (Outlook usa a versão VML) -->
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 12px 0;">
                <tr>
                  <td align="center" bgcolor="${p.botao}" style="border-radius:8px;">
                    <!--[if mso]>
                    <v:roundrect href="${link}" style="height:48px; v-text-anchor:middle; width:240px;" arcsize="17%" stroke="f" fillcolor="${p.botao}">
                      <center style="color:${p.textoDoBotao}; font-family:Arial, sans-serif; font-size:16px; font-weight:bold;">${texto}</center>
                    </v:roundrect>
                    <![endif]-->
                    <!--[if !mso]><!-->
                    <a href="${link}" style="display:inline-block; padding:14px 28px; font-family:${FONTE}; font-size:16px; font-weight:bold; line-height:20px; color:${p.textoDoBotao}; text-decoration:none; border-radius:8px; background-color:${p.botao};">${texto}</a>
                    <!--<![endif]-->
                  </td>
                </tr>
              </table>`;
}

function codigoHtml(marca: MarcaNaMensagem, c: { valor: string; link?: string }, comBotao: boolean): string {
  const p = marca.paleta;
  const intro = comBotao ? 'Se o botão não funcionar, use este código:' : 'Use este código:';
  const onde = c.link
    ? `
              <p style="margin:24px 0 0 0; font-size:14px; line-height:21px; color:${p.apagado};">
                Onde digitar: <a href="${escaparHtml(c.link)}" style="color:${p.destaque}; font-weight:bold;">abra esta página</a>, informe o seu email e o código.
              </p>`
    : '';
  return `<!-- Código -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${p.fundo}; border-radius:10px;">
                <tr>
                  <td align="center" style="padding:20px 16px; font-family:${FONTE};">
                    <p style="margin:0 0 8px 0; font-size:14px; line-height:20px; color:${p.apagado};">${intro}</p>
                    <p style="margin:0 0 8px 0; font-family:'Courier New', Courier, monospace; font-size:32px; line-height:40px; font-weight:bold; letter-spacing:8px; color:${p.texto};">${escaparHtml(c.valor)}</p>
                    <p style="margin:0; font-size:13px; line-height:19px; color:${p.apagado};">
                      Vale por ${VALIDADE_DO_ACESSO}, e só uma vez.
                    </p>
                  </td>
                </tr>
              </table>${onde}`;
}

function montarHtml(marca: MarcaNaMensagem, partes: Partes): string {
  const p = marca.paleta;
  const ultimo = partes.paragrafos.length - 1;
  const paragrafos = partes.paragrafos
    .map((t, i) => `<p style="margin:0 0 ${i === ultimo ? 24 : 12}px 0; font-size:16px; line-height:24px; color:${p.texto};">
                ${escaparHtml(t)}
              </p>`)
    .join('\n              ');
  const dica = partes.dicaDoBotao
    ? `
              <p style="margin:0 0 28px 0; font-size:14px; line-height:20px; color:${p.apagado};">
                ${escaparHtml(partes.dicaDoBotao)}
              </p>`
    : '';
  const suporte = escaparHtml(partes.assinatura?.email ?? marca.emailSuporte);
  const assinatura = escaparHtml(partes.assinatura?.nome ?? assinaturaDaMarca(marca));
  return `<!DOCTYPE html>
<html lang="pt-BR" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="x-apple-disable-message-reformatting">
  <title>${escaparHtml(partes.titulo)}</title>
</head>
<body style="margin:0; padding:0; background-color:${p.fundo};">
  <!-- Texto que aparece ao lado do assunto na caixa de entrada -->
  <div style="display:none; max-height:0; overflow:hidden; mso-hide:all;">${escaparHtml(partes.previa)}</div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${p.fundo};">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" border="0" style="width:100%; max-width:560px;">

          <!-- Marca -->
          <tr>
            ${topo(marca)}
          </tr>

          <!-- Cartão -->
          <tr>
            <td style="background-color:${p.cartao}; border:1px solid ${p.borda}; border-radius:12px; padding:32px 28px; font-family:${FONTE}; color:${p.texto};">

              <h1 style="margin:0 0 16px 0; font-size:22px; line-height:30px; font-weight:bold; color:${p.texto};">${escaparHtml(partes.cabecalho)}</h1>

              ${paragrafos}
${partes.botao ? `
              ${botaoHtml(marca, partes.botao)}
` : ''}${dica}
${partes.codigo ? `
              ${codigoHtml(marca, partes.codigo, Boolean(partes.botao))}
` : ''}            </td>
          </tr>

          <!-- Rodapé -->
          <tr>
            <td align="center" style="padding:24px 8px 0 8px; font-family:${FONTE}; font-size:13px; line-height:20px; color:${p.apagado};">
              ${escaparHtml(partes.rodape)}<br>
              ${assinatura} · <a href="mailto:${suporte}" style="color:${p.apagado}; text-decoration:underline;">${suporte}</a>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/** A versão só texto (vai junto, melhora a entrega e serve a leitor de tela). */
function montarTexto(marca: MarcaNaMensagem, partes: Partes): string {
  const linhas = [partes.cabecalho, '', ...partes.paragrafos];
  if (partes.botao) linhas.push('', `${partes.botao.texto}: ${partes.botao.link}`);
  if (partes.dicaDoBotao) linhas.push(partes.dicaDoBotao);
  if (partes.codigo) {
    linhas.push('', `${partes.botao ? 'Se o link não funcionar, use este código' : 'Use este código'}: ${partes.codigo.valor}`);
    linhas.push(`Vale por ${VALIDADE_DO_ACESSO}, e só uma vez.`);
    if (partes.codigo.link) linhas.push(`Onde digitar: ${partes.codigo.link}`);
  }
  const quem = partes.assinatura ?? { nome: assinaturaDaMarca(marca), email: marca.emailSuporte };
  linhas.push('', partes.rodape, `${quem.nome} · ${quem.email}`);
  return linhas.join('\n');
}

/** Monta um email no desenho dos emails com marca (HTML e texto). */
export function montarEmailComMarca(marca: MarcaNaMensagem, para: string, assunto: string, partes: Partes): EmailMontado {
  return montar(marca, para, assunto, partes);
}

function montar(marca: MarcaNaMensagem, para: string, assunto: string, partes: Partes): EmailMontado {
  return { para, assunto, html: montarHtml(marca, partes), texto: montarTexto(marca, partes) };
}

/** O link do email: {site}/definir-senha?token_hash=...&type=... */
export function linkDoAcesso(marca: MarcaNaMensagem, tokenHash: string, tipo: string): string {
  const busca = new URLSearchParams({ token_hash: tokenHash, type: tipo });
  return linkDaMarca(marca, `/definir-senha?${busca.toString()}`);
}

const ONDE_DIGITAR = '/definir-senha?digitar=codigo';

// ── Cada email ───────────────────────────────────────────────────────────────

export function emailDeConvite(marca: MarcaNaMensagem, para: string, token: string, tokenHash: string): EmailMontado {
  const n = marca.nome;
  const titulo = `Seu acesso ao ${n} está pronto`;
  return montar(marca, para, titulo, {
    titulo,
    previa: `Crie sua senha e entre. O convite vale por ${VALIDADE_DO_ACESSO}.`,
    cabecalho: titulo,
    paragrafos: [
      marca.padrao
        ? `Olá! Uma conta do ${n} foi aberta com este email, pelo cadastro no nosso site ou por convite de alguém da sua empresa.`
        // No domínio da Revenda não há cadastro pelo site (decisão padrão 2).
        : `Olá! Uma conta do ${n} foi aberta com este email, por convite de alguém da sua empresa.`,
      'Para entrar, crie sua senha:',
    ],
    botao: { texto: 'Criar minha senha', link: linkDoAcesso(marca, tokenHash, 'invite') },
    dicaDoBotao: 'Na página que abrir, clique em Continuar.',
    codigo: { valor: token, link: linkDaMarca(marca, ONDE_DIGITAR) },
    rodape: 'Não reconhece este cadastro? Ignore esta mensagem: sem a senha, ninguém entra.',
  });
}

export function emailDeNovaSenha(marca: MarcaNaMensagem, para: string, token: string, tokenHash: string): EmailMontado {
  return montar(marca, para, `Crie sua nova senha no ${marca.nome}`, {
    titulo: 'Crie sua nova senha',
    previa: `Seu código vale por ${VALIDADE_DO_ACESSO}.`,
    cabecalho: 'Vamos criar a sua senha',
    paragrafos: [`Recebemos um pedido para criar uma nova senha na sua conta do ${marca.nome}.`],
    botao: { texto: 'Criar nova senha', link: linkDoAcesso(marca, tokenHash, 'recovery') },
    dicaDoBotao: 'Na página que abrir, clique em Continuar.',
    codigo: { valor: token, link: linkDaMarca(marca, ONDE_DIGITAR) },
    rodape: 'Não pediu isso? Pode ignorar esta mensagem. Sua senha continua a mesma.',
  });
}

/** Link para entrar e confirmação de cadastro: o mesmo acesso (tipo `email`). */
export function emailDeEntrada(
  marca: MarcaNaMensagem,
  para: string,
  token: string,
  tokenHash: string,
  cadastro: boolean,
): EmailMontado {
  const assunto = cadastro ? `Confirme seu email no ${marca.nome}` : `Seu link para entrar no ${marca.nome}`;
  return montar(marca, para, assunto, {
    titulo: assunto,
    previa: `O link vale por ${VALIDADE_DO_ACESSO}.`,
    cabecalho: cadastro ? 'Confirme o seu email' : 'Entre na sua conta',
    paragrafos: [
      cadastro
        ? `Falta só confirmar este email para usar o ${marca.nome}.`
        : `Recebemos um pedido para entrar na sua conta do ${marca.nome} sem senha.`,
    ],
    botao: { texto: cadastro ? 'Confirmar email' : 'Entrar', link: linkDoAcesso(marca, tokenHash, 'email') },
    dicaDoBotao: 'Na página que abrir, clique em Continuar.',
    codigo: { valor: token },
    rodape: 'Não pediu isso? Pode ignorar esta mensagem.',
  });
}

export function emailDeTrocaDeEmail(
  marca: MarcaNaMensagem,
  para: string,
  token: string,
  tokenHash: string,
  de: string,
  paraNovo: string,
): EmailMontado {
  const assunto = `Confirme a troca de email no ${marca.nome}`;
  return montar(marca, para, assunto, {
    titulo: assunto,
    previa: `O link vale por ${VALIDADE_DO_ACESSO}.`,
    cabecalho: 'Confirme a troca de email',
    paragrafos: [`Recebemos um pedido para trocar o email da sua conta do ${marca.nome} de ${de} para ${paraNovo}.`],
    botao: { texto: 'Confirmar a troca', link: linkDoAcesso(marca, tokenHash, 'email_change') },
    dicaDoBotao: 'Na página que abrir, clique em Continuar.',
    codigo: token ? { valor: token } : undefined,
    rodape: 'Não pediu isso? Ignore esta mensagem: sem a confirmação, nada muda.',
  });
}

/** Quanto vale o link da troca de email pedida pela Revenda (o banco usa o mesmo: 72 horas). */
export const VALIDADE_DA_TROCA = '3 dias';

/** O endereço do link de confirmação da troca (página /confirmar-email, no domínio da marca). */
export function linkDaTroca(marca: MarcaNaMensagem, codigo: string): string {
  return linkDaMarca(marca, `/confirmar-email?${new URLSearchParams({ codigo }).toString()}`);
}

/**
 * Troca do email do Gerente pedida pela Revenda (F7), para o email NOVO.
 * A troca só vale com as duas confirmações (este email e o Gerente de hoje).
 */
export function emailDaTrocaParaONovo(marca: MarcaNaMensagem, para: string, codigo: string): EmailMontado {
  const assunto = `Confirme seu novo email de acesso no ${marca.nome}`;
  return montar(marca, para, assunto, {
    titulo: assunto,
    previa: `O link vale por ${VALIDADE_DA_TROCA}.`,
    cabecalho: 'Confirme o seu novo email',
    paragrafos: [
      `Pediram para este email passar a ser o email de acesso de um Gerente no ${marca.nome}.`,
      'A troca só vale depois que você confirmar aqui e o Gerente de hoje confirmar no email dele.',
    ],
    botao: { texto: 'Confirmar este email', link: linkDaTroca(marca, codigo) },
    dicaDoBotao: 'Na página que abrir, clique em Confirmar.',
    rodape: 'Não esperava esta mensagem? Ignore: sem as duas confirmações, nada muda.',
  });
}

/** A mesma troca, para o email de HOJE: o Gerente concorda (ou ignora e nada muda). */
export function emailDaTrocaParaOAtual(marca: MarcaNaMensagem, para: string, codigo: string, emailNovo: string): EmailMontado {
  const assunto = `Pedido para trocar o seu email de acesso no ${marca.nome}`;
  return montar(marca, para, assunto, {
    titulo: assunto,
    previa: `Nada muda sem a sua confirmação. O link vale por ${VALIDADE_DA_TROCA}.`,
    cabecalho: 'Trocar o seu email de acesso?',
    paragrafos: [
      `Pediram para trocar o email de acesso da sua conta de Gerente no ${marca.nome} para ${emailNovo}.`,
      'Se você concorda, confirme abaixo. Depois da troca você entra com o novo email e as sessões abertas são encerradas.',
    ],
    botao: { texto: 'Concordo com a troca', link: linkDaTroca(marca, codigo) },
    dicaDoBotao: 'Na página que abrir, clique em Confirmar.',
    rodape: `Não concorda? Ignore esta mensagem: sem a sua confirmação, nada muda. Se quiser, fale com o suporte do ${marca.nome}.`,
  });
}

export function emailDeCodigo(marca: MarcaNaMensagem, para: string, token: string): EmailMontado {
  const assunto = `Seu código de confirmação no ${marca.nome}`;
  return montar(marca, para, assunto, {
    titulo: assunto,
    previa: `O código vale por ${VALIDADE_DO_ACESSO}.`,
    cabecalho: 'Seu código de confirmação',
    paragrafos: [`Use o código abaixo para confirmar que é você no ${marca.nome}.`],
    codigo: { valor: token },
    rodape: 'Não pediu isso? Pode ignorar esta mensagem.',
  });
}

/** Avisos de segurança (o Supabase só manda os que estiverem ligados no painel). */
const AVISOS: Record<string, { assunto: (n: string) => string; frase: (n: string, antigo: string) => string }> = {
  password_changed_notification: {
    assunto: (n) => `Sua senha do ${n} foi trocada`,
    frase: (n) => `A senha da sua conta do ${n} acabou de ser trocada.`,
  },
  email_changed_notification: {
    assunto: (n) => `O email da sua conta do ${n} foi trocado`,
    frase: (n, antigo) =>
      antigo ? `O email da sua conta do ${n} deixou de ser ${antigo}.` : `O email da sua conta do ${n} foi trocado.`,
  },
  phone_changed_notification: {
    assunto: (n) => `O telefone da sua conta do ${n} foi trocado`,
    frase: (n) => `O telefone da sua conta do ${n} foi trocado.`,
  },
  identity_linked_notification: {
    assunto: (n) => `Um novo jeito de entrar no ${n} foi ligado`,
    frase: (n) => `Um novo jeito de entrar foi ligado à sua conta do ${n}.`,
  },
  identity_unlinked_notification: {
    assunto: (n) => `Um jeito de entrar no ${n} foi desligado`,
    frase: (n) => `Um jeito de entrar foi desligado da sua conta do ${n}.`,
  },
  mfa_factor_enrolled_notification: {
    assunto: (n) => `Verificação em duas etapas ligada no ${n}`,
    frase: (n) => `A verificação em duas etapas foi ligada na sua conta do ${n}.`,
  },
  mfa_factor_unenrolled_notification: {
    assunto: (n) => `Verificação em duas etapas desligada no ${n}`,
    frase: (n) => `A verificação em duas etapas foi desligada na sua conta do ${n}.`,
  },
};

export function emailDeAviso(marca: MarcaNaMensagem, para: string, tipo: string, antigo: string): EmailMontado | null {
  const a = AVISOS[tipo];
  if (!a) return null;
  return montar(marca, para, a.assunto(marca.nome), {
    titulo: a.assunto(marca.nome),
    previa: 'Aviso de segurança da sua conta.',
    cabecalho: 'Aviso de segurança',
    paragrafos: [a.frase(marca.nome, antigo), `Não foi você? Crie uma senha nova agora e fale com ${marca.emailSuporte}.`],
    botao: { texto: 'Criar senha nova', link: linkDaMarca(marca, '/definir-senha') },
    rodape: 'Foi você? Pode ignorar esta mensagem.',
  });
}

/**
 * Os emails de um pedido do gancho. Quase sempre um; a troca de email com
 * "Secure email change" ligado manda dois (o atual e o novo).
 *
 * Atenção aos nomes trocados do Supabase (documentação do Send Email Hook):
 * `token_hash_new` vai com o email ATUAL e `token`; `token_hash` vai com o
 * email NOVO e `token_new`.
 *
 * Tipo desconhecido: se trouxer código, sai um email de código (a pessoa não
 * fica sem o acesso); sem código, nada sai e quem chama registra.
 */
export function emailsDoPedido(pedido: PedidoDoGancho, marca: MarcaNaMensagem): EmailMontado[] {
  const d = pedido.email_data;
  const tipo = d.email_action_type;
  const email = (pedido.user.email ?? '').trim();
  const token = (d.token ?? '').trim();
  const hash = (d.token_hash ?? '').trim();

  switch (tipo) {
    case 'invite':
      return email && hash ? [emailDeConvite(marca, email, token, hash)] : [];
    case 'recovery':
      return email && hash ? [emailDeNovaSenha(marca, email, token, hash)] : [];
    case 'magiclink':
    case 'signup':
    case 'email':
      return email && hash ? [emailDeEntrada(marca, email, token, hash, tipo === 'signup')] : [];
    case 'reauthentication':
      return email && token ? [emailDeCodigo(marca, email, token)] : [];
    case 'email_change': {
      const novo = (pedido.user.new_email ?? '').trim();
      const tokenNovo = (d.token_new ?? '').trim();
      const hashNovo = (d.token_hash_new ?? '').trim();
      const saida: EmailMontado[] = [];
      if (hashNovo && email) {
        // Dois acessos: o atual leva token + token_hash_new; o novo, token_new + token_hash.
        saida.push(emailDeTrocaDeEmail(marca, email, token, hashNovo, email, novo || 'o email novo'));
        if (novo && hash) saida.push(emailDeTrocaDeEmail(marca, novo, tokenNovo, hash, email, novo));
      } else if (novo && hash) {
        saida.push(emailDeTrocaDeEmail(marca, novo, token || tokenNovo, hash, email || 'o email antigo', novo));
      }
      return saida;
    }
    default: {
      const aviso = email ? emailDeAviso(marca, email, tipo, (d.old_email ?? '').trim()) : null;
      if (aviso) return [aviso];
      return email && token ? [emailDeCodigo(marca, email, token)] : [];
    }
  }
}
