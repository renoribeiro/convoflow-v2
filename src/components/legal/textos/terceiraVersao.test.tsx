/**
 * A terceira versão dos Termos e da Política (2026-12-29): as decisões de
 * 2026-12-22 que o texto tem de manter.
 *   - 4.4: a devolução do boleto é por Pix ou transferência, sem prazo; a do
 *     cartão continua com os 5 dias úteis da versão de 10/12.
 *   - 4.6: no cartão, todas as tentativas falharem = assinatura encerrada
 *     (painel do Stripe de produção conferido em 22/12/2026).
 *   - Política, seção 5: a KingHost recebe os emails do domínio; a ImprovMX
 *     não aparece (não é MX do domínio).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Termos20261229 from './Termos20261229';
import Politica20261229 from './Politica20261229';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');

const texto = (Componente: () => JSX.Element) =>
  (render(<MemoryRouter><Componente /></MemoryRouter>).container.textContent ?? '').replace(/\s+/g, ' ');

describe('Termos de 29/12/2026', () => {
  const t = texto(Termos20261229);

  it('4.4: boleto devolvido por Pix ou transferência, sem prazo; cartão com os 5 dias úteis', () => {
    expect(t).toContain(
      'Pago por boleto, a devolução é feita por Pix ou transferência bancária para uma conta em nome do CPF ou CNPJ que pagou o boleto, informada por você no pedido. Com o arrependimento',
    );
    expect(t).toContain('no mesmo cartão usado no pagamento, em até 5 (cinco) dias úteis depois do pedido');
    const boleto = t.slice(t.indexOf('Pago por boleto, a devolução'), t.indexOf('4.5. Cancelamento'));
    expect(boleto).not.toMatch(/dias úteis|prazo/);
    expect(t).toContain('7 (sete) dias corridos');
  });

  it('4.5: boleto vencido (não "em aberto") esconde o botão, e o pedido por email é a saída', () => {
    const c = t.slice(t.indexOf('4.5. Cancelamento'), t.indexOf('4.6. Inadimplência'));
    expect(c).toContain('cartão recusado ou boleto da mensalidade vencido');
    expect(c).not.toContain('em aberto');
    expect(c).toContain('pedir o cancelamento pelo email contato@convoflow.com.br');
    expect(c).toContain('a partir da data do pedido, nenhuma mensalidade nova é cobrada, e a mensalidade que já venceu continua devida');
  });

  it('4.5: cancelar pelo botão também não apaga mensalidade vencida', () => {
    expect(t).toContain('Também no cancelamento pelo botão, a mensalidade vencida e não paga continua devida.');
  });

  it('4.6: com dois boletos vencidos, o acesso volta só com os dois pagos (teste_boleto.sql, W)', () => {
    expect(t).toContain(
      'O pagamento confirmado, mesmo com atraso, libera o acesso automaticamente, enquanto a assinatura não tiver sido cancelada. Se houver mais de um boleto de mensalidade sem pagamento depois desse prazo, o acesso só volta quando todos eles forem pagos.',
    );
  });

  it('4.6: cancelada a assinatura, pagar depois não devolve o acesso (prova do Stripe de teste, 26/12)', () => {
    const c = t.slice(t.indexOf('4.6. Inadimplência'), t.indexOf('4.7. Tributos'));
    expect(c).toContain('Persistindo a falta de pagamento, a assinatura pode ser cancelada; depois do cancelamento, para voltar a usar a plataforma, é preciso contratar uma nova assinatura.');
    expect(c).toContain('Se todas as tentativas falharem, a assinatura é encerrada e o acesso à plataforma é suspenso. Depois disso, para voltar a usar a plataforma, é preciso contratar uma nova assinatura.');
    expect(c).not.toContain('libera o acesso automaticamente. ');
  });

  it('4.6: no cartão, todas as tentativas falharem encerra a assinatura', () => {
    expect(t).toContain('Se todas as tentativas falharem, a assinatura é encerrada e o acesso à plataforma é suspenso.');
  });

  it('4.7: a Meta cobra pelas mensagens, pelas regras e preços dela, fora do ConvoFlow; sem preço nem franquia', () => {
    const c = t.slice(t.indexOf('4.7. Tributos'), t.indexOf('5. Uso Permitido'));
    expect(c).toContain(
      'Nos números conectados pela API oficial da Meta, a própria Meta cobra pelas mensagens diretamente de você, pelas regras e pelos preços dela',
    );
    expect(c).toContain('Essa cobrança é feita fora do ConvoFlow, não passa pelo ConvoFlow');
    // Por mensagem desde 01/07/2025; preço e franquia mudam a cada trimestre e não entram no texto.
    expect(t).not.toMatch(/pelas conversas|por conversa|1.000|mil mensagens|gratuit/);
  });

  it('é da CONVOFLOW TECNOLOGIA LTDA', () => {
    expect(t).toContain('CONVOFLOW TECNOLOGIA LTDA');
    expect(t).not.toMatch(/RE9/i);
  });
});

describe('Política de 29/12/2026', () => {
  const p = texto(Politica20261229);

  it('seção 5: a KingHost recebe os emails enviados aos endereços do domínio', () => {
    expect(p).toContain('KingHost: hospeda as caixas de email dos endereços @convoflow.com.br.');
    expect(p).not.toMatch(/improvmx/i);
  });

  it('seção 5: o item da Vercel e o da IA dizem que o texto passa pelo Vercel AI Gateway', () => {
    const inicio = p.indexOf('Vercel: hospeda o site');
    const vercel = p.slice(inicio, p.indexOf('Resend:', inicio));
    expect(vercel).toContain('o texto das conversas passa pelo Vercel AI Gateway');
    expect(p).toContain('o texto das conversas passa pelo Vercel AI Gateway e é lido por um modelo do Google (Gemini) ou da Anthropic (Claude)');
  });

  it('seção 5: a busca de endereço sai do navegador e leva também o IP', () => {
    expect(p).toContain('o seu navegador consulta o serviço de busca do OpenStreetMap só com esse endereço digitado');
    expect(p).toContain('o OpenStreetMap também recebe o endereço IP do navegador');
  });

  it('seção 12: não treinar com as conversas não depende de serviço pago (27/12/2026)', () => {
    // Roda no crédito grátis do Gateway; quem sustenta a frase é o disallowPromptTraining
    // de todo pedido (supabase/functions/_shared/ia/provedores/gateway.ts).
    expect(p).toContain(
      'O ConvoFlow não treina modelos de inteligência artificial. Pelas regras publicadas por eles, a Vercel, o Google e a Anthropic também não usam o conteúdo enviado para treinar os modelos deles.',
    );
    expect(p).not.toMatch(/servi[çc]o pago/i);
  });

  it('é da CONVOFLOW TECNOLOGIA LTDA', () => {
    expect(p).toContain('CONVOFLOW TECNOLOGIA LTDA');
    expect(p).not.toMatch(/RE9/i);
  });
  // Ajuste de 28/12/2026: cada frase conferida no código e no banco.
  it('exclusão: a loja apaga só o contato sem mensagens; o resto vai por email (seções 6 e 8)', () => {
    // messages.contact_id não tem ON DELETE CASCADE: o banco recusa apagar contato com mensagem.
    expect(p).toContain('A loja cliente pode apagar, na tela Contatos, um contato que ainda não tem mensagens. Os demais pedidos de exclusão (contatos com mensagens, conversas específicas ou todo o histórico) são atendidos pelo email contato@convoflow.com.br.');
    expect(p).toContain('A loja também pode apagar, na tela Contatos, um contato que ainda não tem mensagens; os demais pedidos de exclusão são atendidos por esse email.');
    expect(p).not.toContain('a exclusão é feita pelo nosso atendimento');
  });

  it('seção 5: a Vercel também encaminha a API (regras de host do vercel.json)', () => {
    const inicio = p.indexOf('Vercel: hospeda o site');
    const vercel = p.slice(inicio, p.indexOf('Resend:', inicio));
    expect(vercel).toContain('Também encaminha ao nosso servidor os pedidos feitos à API (api.convoflow.com.br) e as respostas.');
  });

  it('seções 5 e 9: fotos de perfil das conexões Evolution e WAHA vêm da Meta, com o IP', () => {
    expect(p).toContain('Nos números conectados por Evolution ou WAHA, o navegador carrega da Meta as fotos de perfil dos contatos (seção 9).');
    expect(p).toContain('o navegador carrega a foto de perfil de cada contato direto dos servidores da Meta (pps.whatsapp.net). Como em qualquer acesso a um site, a Meta recebe dados técnicos, como o endereço IP, o tipo de navegador e o endereço do site do ConvoFlow, sem a página aberta.');
  });

  it('seção 9: o que fica no navegador, como o código grava', () => {
    const s9 = p.slice(p.indexOf('9. Cookies e Tecnologias Similares'), p.indexOf('10. Alterações na Política'));
    for (const frase of [
      'Os códigos das últimas entradas já registradas neste navegador (até 20)',
      'Estado da barra lateral (recolhida ou expandida), com validade de 7 dias.',
      'Tema escolhido: claro, escuro ou o do sistema.',
      'Conta ativa selecionada.',
      'Nas Conversas: o canal aberto (WhatsApp ou Instagram), o agrupamento por atendimento, os grupos recolhidos e o painel do contato aberto ou fechado.',
    ]) expect(s9).toContain(frase);
  });

  it('seção 9: as cópias do navegador (cache do PWA) dizem o que a regra do vite.config.ts faz', () => {
    const s9 = p.slice(p.indexOf('9. Cookies e Tecnologias Similares'), p.indexOf('10. Alterações na Política'));
    expect(s9).toContain(
      'Para mostrar os dados mesmo quando a conexão falha, o navegador guarda cópias das últimas respostas do nosso servidor, que podem incluir dados de contatos e de conversas. Cada cópia é usada por até 24 horas e é apagada na próxima vez que você abre o sistema depois desse prazo.',
    );
    // A frase vale enquanto a regra for esta: REST e Storage, NetworkFirst sem
    // tempo limite (a cópia só entra quando a rede falha), 24 h. Mudou a regra,
    // a Política muda numa versão nova.
    const cfg = fs.readFileSync(path.join(RAIZ, 'vite.config.ts'), 'utf8');
    const ini = cfg.indexOf('urlPattern: /^https:\\/\\/.*\\.supabase\\.co\\/(rest|storage)\\/.*/i');
    expect(ini).toBeGreaterThan(0);
    const regra = cfg.slice(ini, cfg.indexOf('urlPattern:', ini + 10));
    expect(regra).toContain("handler: 'NetworkFirst'");
    expect(regra).toContain("cacheName: 'supabase-cache'");
    expect(regra).toContain('maxAgeSeconds: 60 * 60 * 24');
    expect(regra).not.toContain('networkTimeoutSeconds');
  });

  it('seção 7: a promessa dos boletos continua', () => {
    expect(p).toContain('Conforme legislação fiscal (5-10 anos), inclusive os dados de cada boleto');
  });
});
