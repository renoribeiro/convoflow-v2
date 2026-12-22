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
  /** A faixa, sem a frase da data (que é a mesma para todos). */
  faixa: string;
  assunto: string;
  /** O primeiro parágrafo do email. */
  emailAbertura: string;
  /** Os parágrafos que vêm antes de "As novas versões passam a valer em ...". */
  emailDetalhes: readonly string[];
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
];

export const CAMINHO_DOS_TERMOS = '/terms-of-service';
export const CAMINHO_DA_POLITICA = '/privacy-policy';

export const EMAIL_LINKS = 'Você pode ler os textos completos aqui:';
export const EMAIL_FECHO = 'Se tiver dúvidas, é só responder este email.';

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
  return `${aviso.faixa} ${fraseDaData(aviso.valeDesde)}`;
}

/** Os links abrem a versão que o aviso anuncia, não a que vale hoje. */
export function caminhoDosTermos(aviso: AvisoDosTermos): string {
  return `${CAMINHO_DOS_TERMOS}?versao=${aviso.versaoDosTermos}`;
}
export function caminhoDaPolitica(aviso: AvisoDosTermos): string {
  return `${CAMINHO_DA_POLITICA}?versao=${aviso.versaoDaPolitica}`;
}
