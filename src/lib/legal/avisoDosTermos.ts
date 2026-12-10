// =============================================================================
// O aviso de mudança nos Termos de Uso e na Política de Privacidade
// =============================================================================
// Um lugar só para as datas e o texto: as duas páginas, a faixa no topo do
// sistema e o email ao Gerente de cada Conta (edge function aviso-legal, por
// supabase/functions/_shared/aviso-legal.ts).
//
// Arquivo puro, sem import de nada: o Deno das edge functions lê este mesmo
// arquivo. Não acrescente import aqui.
//
// As datas também estão no banco (public.avisos_legais, migração
// 20261210000001). src/lib/legal/avisoLegalSql.test.ts confere que são as
// mesmas, e a edge function recusa enviar quando não são.
// Próximo aviso: docs/RUNBOOK_aviso_legal.md.
// =============================================================================

/** A linha de public.avisos_legais. */
export const CHAVE_DO_AVISO = 'termos-2026-12-10';
/** O dia em que os emails saem (Brasília). */
export const DATA_DO_AVISO = '2026-12-10';
/** 30 dias depois do aviso (cláusula 10 dos Termos). */
export const VALE_DESDE = '2027-01-09';

export const CAMINHO_DOS_TERMOS = '/terms-of-service';
export const CAMINHO_DA_POLITICA = '/privacy-policy';

/** "2027-01-09" → "09/01/2027". Sem Date: o fuso não muda o dia. */
export function dataBR(iso: string): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!partes) throw new Error(`Data inválida: ${iso}`);
  return `${partes[3]}/${partes[2]}/${partes[1]}`;
}

/** A frase das páginas dos Termos e da Política. */
export function fraseDaVigencia(valeDesde: string = VALE_DESDE): string {
  return `Esta versão passa a valer em ${dataBR(valeDesde)}`;
}

/** A mensagem curta da faixa no topo do sistema. */
export function fraseDaFaixa(valeDesde: string): string {
  return (
    'Atualizamos os Termos de Uso e a Política de Privacidade do ConvoFlow para incluir o novo Agente de IA, ' +
    'um complemento opcional. Nada muda para quem não usar o complemento. ' +
    `As novas versões passam a valer em ${dataBR(valeDesde)}.`
  );
}

export const ASSUNTO_DO_EMAIL = 'Atualizamos os Termos de Uso e a Política de Privacidade';

/** Os parágrafos do email. */
export const EMAIL_ABERTURA =
  'Olá! Atualizamos os Termos de Uso e a Política de Privacidade do ConvoFlow para incluir o novo Agente de IA, ' +
  'um complemento opcional que responde clientes pelo WhatsApp com o conhecimento que a sua Loja ensinar.';
export function emailQuandoVale(valeDesde: string): string {
  return (
    'Nada muda para quem não usar o complemento. ' +
    `As novas versões passam a valer em ${dataBR(valeDesde)}.`
  );
}
export const EMAIL_LINKS = 'Você pode ler os textos completos aqui:';
export const EMAIL_FECHO = 'Se tiver dúvidas, é só responder este email.';
