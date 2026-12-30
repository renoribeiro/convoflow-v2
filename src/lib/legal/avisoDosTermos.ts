// =============================================================================
// Os avisos de mudança nos Termos de Uso e na Política de Privacidade
// =============================================================================
// Um lugar só para as datas e o texto de CADA aviso: a faixa no topo do sistema
// e o email ao Gerente de cada Conta (edge function aviso-legal, por
// supabase/functions/_shared/aviso-legal.ts). Desde 2026-12-22 podem correr dois
// avisos ao mesmo tempo (uma versão anunciada que ainda não vale e outra
// anunciada depois dela): cada um tem a sua linha, os seus textos e os seus
// links, que abrem a versão que ele anuncia.
//
// Arquivo puro, sem import de nada: o Deno das edge functions lê este mesmo
// arquivo. Não acrescente import aqui.
//
// As datas e os cargos também estão no banco (public.avisos_legais, migrações
// 20261210000001 e 20261222000001). src/lib/legal/avisoLegalSql.test.ts confere
// que são os mesmos, e a edge function recusa enviar quando não são. O dia em
// que o aviso passa a valer é o da versão em src/lib/legal/versions.ts
// (src/lib/legal/versoes.test.ts confere).
//
// Texto publicado não muda: o aviso de 10/12/2026 já saiu, e a faixa dele
// continua dizendo o mesmo até 09/01/2027. Próximo aviso: docs/RUNBOOK_aviso_legal.md.
// =============================================================================

export type CargoDoAviso = 'gerente' | 'gestor' | 'atendente';

export interface AvisoDosTermos {
  /** A linha de public.avisos_legais. */
  chave: string;
  /** O dia em que os emails saem (Brasília). */
  dataDoAviso: string;
  /** 30 dias depois do aviso (cláusula 10 dos Termos). */
  valeDesde: string;
  /** As versões anunciadas (src/lib/legal/versions.ts). */
  versaoDosTermos: string;
  versaoDaPolitica: string;
  /** Quem vê a faixa no sistema. O email vai sempre só ao Gerente de cada Conta. */
  cargosDaFaixa: readonly CargoDoAviso[];
  /** A faixa, sem a frase da data. */
  faixa: string;
  /**
   * A frase da data na faixa. Sem este campo, a mesma do email ("As novas
   * versões passam a valer em DD/MM/AAAA."); 'curta' é "Valem a partir de
   * DD/MM/AAAA.", para a faixa caber no celular (decidido em 22/12/2026).
   */
  dataNaFaixa?: 'curta';
  assunto: string;
  /** O primeiro parágrafo do email. */
  emailAbertura: string;
  /** Os parágrafos que vêm antes de "As novas versões passam a valer em ...". */
  emailDetalhes: readonly string[];
  /**
   * O email em tópicos (desde 27/12/2026, aviso de 29/12). Com este campo o
   * email é: a abertura, a lista "O que os textos novos explicam:", a lista
   * "Quando passa a valer:", os dois links um por linha e o fecho; emailDetalhes
   * fica vazio. Sem ele, o email é em parágrafos (o de 10/12, que já saiu).
   */
  emailEmTopicos?: {
    explicam: readonly { rotulo: string; texto: string }[];
    /** O último dia é o valeDesde deste aviso (avisoLegal.test.ts confere). */
    datas: readonly { dia: string; texto: string }[];
    /**
     * Um parágrafo logo depois dos dois links (desde 29/12/2026, pedido do
     * dono): quem já abriu o site antes pode ver a versão antiga até a página
     * recarregar. A data é a que o topo da página mostra ("Última atualização:"
     * em PaginaLegal.tsx); avisoLegal.test.ts confere.
     */
    depoisDosLinks?: string;
  };
}

export const AVISOS_DOS_TERMOS: readonly AvisoDosTermos[] = [
  {
    chave: 'termos-2026-12-10',
    dataDoAviso: '2026-12-10',
    valeDesde: '2027-01-09',
    versaoDosTermos: '2026-12-10',
    versaoDaPolitica: '2026-12-10',
    // Assim desde 10/12/2026; o aviso já foi dado e não muda de público.
    cargosDaFaixa: ['gerente', 'gestor'],
    faixa:
      'Atualizamos os Termos de Uso e a Política de Privacidade do ConvoFlow para incluir o novo Agente de IA, ' +
      'um complemento opcional. Nada muda para quem não usar o complemento.',
    assunto: 'Atualizamos os Termos de Uso e a Política de Privacidade',
    emailAbertura:
      'Olá! Atualizamos os Termos de Uso e a Política de Privacidade do ConvoFlow para incluir o novo Agente de IA, ' +
      'um complemento opcional que responde clientes pelo WhatsApp com o conhecimento que a sua Loja ensinar.',
    emailDetalhes: ['Nada muda para quem não usar o complemento.'],
  },
  {
    // Checkup 2026-12, item 4: o texto passa a dizer o que o sistema já faz.
    chave: 'termos-2026-12-29',
    dataDoAviso: '2026-12-29',
    valeDesde: '2027-01-28',
    versaoDosTermos: '2026-12-29',
    versaoDaPolitica: '2026-12-29',
    // Todo usuário aceita os Termos ao entrar (C35 item 3, decidido em 22/12/2026).
    cargosDaFaixa: ['gerente', 'gestor', 'atendente'],
    // Curta de propósito (22/12/2026): no celular a faixa ocupava 39% da tela.
    faixa:
      'Atualizamos de novo os Termos de Uso e a Política de Privacidade do ConvoFlow: boleto, cancelamento ' +
      'com mensalidade em atraso, lojas adicionais, cobrança da Meta, Instagram, serviços que recebem dados ' +
      'e mensagens guardadas na conexão por QR Code.',
    dataNaFaixa: 'curta',
    assunto: 'Nova atualização dos Termos de Uso e da Política de Privacidade',
    emailAbertura:
      'Olá! Atualizamos de novo os Termos de Uso e a Política de Privacidade do ConvoFlow, para explicar com ' +
      'mais detalhe o que o sistema já faz hoje. Os preços não mudam.',
    emailDetalhes: [],
    // Em tópicos, para ler no celular (pedido do dono em 27/12/2026). Cada frase
    // conferida com a terceira versão: 4.4 e 4.6 (boleto), 4.5 e 4.6
    // (cancelamento), 4.1 (lojas), 4.7 (Meta), seção 12 da Política (IA) e
    // seções 5 e 6 da Política (dados).
    emailEmTopicos: {
      explicam: [
        { rotulo: 'Boleto', texto: 'prazo para pagar, atraso, suspensão e devolução.' },
        {
          rotulo: 'Cancelamento',
          texto:
            'o que acontece quando há mensalidade em atraso ou quando a assinatura é cancelada por falta de pagamento.',
        },
        {
          rotulo: 'Lojas adicionais',
          texto:
            'a Loja contratada no meio do ciclo é cobrada só pelos dias que faltam, na fatura seguinte. Para ' +
            'reduzir, escreva para contato@convoflow.com.br.',
        },
        {
          rotulo: 'WhatsApp oficial',
          texto: 'a Meta cobra pelas mensagens direto de você, pelas regras dela, fora do ConvoFlow.',
        },
        {
          rotulo: 'Agente de IA',
          texto:
            'os fornecedores de inteligência artificial não usam as conversas para treinar modelos. Isso vale ' +
            'sempre, e não só no serviço pago, como dizia a versão anterior.',
        },
        {
          rotulo: 'Dados',
          texto:
            'a lista completa dos serviços que recebem dados, as mensagens diretas do Instagram e o que o ' +
            'servidor da conexão por QR Code guarda.',
        },
      ],
      datas: [
        { dia: '2027-01-09', texto: 'a versão anunciada em 10/12/2026, com o Agente de IA.' },
        { dia: '2027-01-28', texto: 'as versões novas deste aviso.' },
      ],
      depoisDosLinks:
        'No topo da página deve aparecer a data de 29 de dezembro de 2026. Se aparecer outra data, atualize a página.',
    },
  },
];

export const CAMINHO_DOS_TERMOS = '/terms-of-service';
export const CAMINHO_DA_POLITICA = '/privacy-policy';

export const EMAIL_LINKS = 'Você pode ler os textos completos aqui:';
export const EMAIL_FECHO = 'Se tiver dúvidas, é só responder este email.';
/** Os títulos do email em tópicos (emailEmTopicos). */
export const EMAIL_TITULO_EXPLICAM = 'O que os textos novos explicam:';
export const EMAIL_TITULO_DATAS = 'Quando passa a valer:';
export const EMAIL_TITULO_LINKS = 'Leia os textos completos:';

/** "2027-01-09" → "09/01/2027". Sem Date: o fuso não muda o dia. */
export function dataBR(iso: string): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!partes) throw new Error(`Data inválida: ${iso}`);
  return `${partes[3]}/${partes[2]}/${partes[1]}`;
}

export function avisoPelaChave(chave: string): AvisoDosTermos | null {
  return AVISOS_DOS_TERMOS.find((a) => a.chave === chave) ?? null;
}

/** O aviso cujos emails saem neste dia (Brasília), se houver. */
export function avisoDoDia(dia: string): AvisoDosTermos | null {
  return AVISOS_DOS_TERMOS.find((a) => a.dataDoAviso === dia) ?? null;
}

/** A frase da data, igual na faixa e no email. */
export function fraseDaData(valeDesde: string): string {
  return `As novas versões passam a valer em ${dataBR(valeDesde)}.`;
}

/** A mensagem da faixa no topo do sistema. */
export function fraseDaFaixa(aviso: AvisoDosTermos): string {
  const data =
    aviso.dataNaFaixa === 'curta' ? `Valem a partir de ${dataBR(aviso.valeDesde)}.` : fraseDaData(aviso.valeDesde);
  return `${aviso.faixa} ${data}`;
}

/** Os links abrem a versão que o aviso anuncia, não a que vale hoje. */
export function caminhoDosTermos(aviso: AvisoDosTermos): string {
  return `${CAMINHO_DOS_TERMOS}?versao=${aviso.versaoDosTermos}`;
}
export function caminhoDaPolitica(aviso: AvisoDosTermos): string {
  return `${CAMINHO_DA_POLITICA}?versao=${aviso.versaoDaPolitica}`;
}
