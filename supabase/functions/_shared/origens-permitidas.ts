// =============================================================================
// Origens permitidas: UMA lista para as três que o servidor tinha fixas
// (Revenda, fase F2, 27/11/2026).
//
// Antes eram três cópias escritas à mão: o CORS de _shared/validation.ts, o
// CORS próprio do send-report e a volta do Instagram (instagram-connect/logic.ts).
// Agora todas leem daqui:
//
//   1. As origens do ConvoFlow, fixas no código (ORIGENS_DO_CONVOFLOW).
//   2. As do segredo CORS_ALLOWED_ORIGIN (vírgula entre elas): o site de teste.
//   3. As dos domínios de Revenda PRONTOS, lidas do banco pela função
//      public.origens_das_marcas() (só service_role), guardadas por 60 s.
//   4. localhost e 127.0.0.1 em qualquer porta (teste local).
//
// Quem pede de um domínio do ConvoFlow nunca espera o banco: a lista do banco
// só é lida quando a origem não está nas fixas. Origem desconhecida faz uma
// nova leitura no máximo a cada 10 s (quem tenta à toa não vira carga), e
// banco fora do ar mantém a última lista boa (domínio novo espera; nenhum
// domínio de fora entra).
//
// Uso nas funções, na primeira linha do handler:
//   const cors = await corsDaOrigem(req.headers.get('origin'));
// Depois dela, as chamadas síncronas (buildCorsHeaders, createErrorResponse,
// resolveReturnTo) já enxergam a lista do banco.
//
// Sem import por URL e sem Deno direto: o Vitest importa este arquivo
// (src/lib/marca/origensPermitidas.test.ts).
// =============================================================================

export const ORIGENS_DO_CONVOFLOW: readonly string[] = Object.freeze([
  'https://convoflow.com.br',
  'https://www.convoflow.com.br',
  'https://convoflow.vercel.app',
  'https://www.convoflow.vercel.app',
]);

const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?$/;
const VALIDADE_MS = 60_000;
const NOVA_TENTATIVA_MS = 10_000;
const ESPERA_MAXIMA_MS = 2_000;

type Ambiente = (nome: string) => string | undefined;
type Logger = { warn: (m: string, c?: Record<string, unknown>) => void };

export interface DependenciasDasOrigens {
  ambiente: Ambiente;
  fetchImpl?: typeof fetch;
  agora?: () => number;
  logger?: Logger;
}

/** "https://App.Marca.com.br/" → "https://app.marca.com.br". */
export function normalizarOrigem(origem: string | null | undefined): string {
  return String(origem ?? '').trim().replace(/\/+$/, '').toLowerCase();
}

export function criarOrigensPermitidas(deps: DependenciasDasOrigens) {
  const agora = deps.agora ?? (() => Date.now());
  let fixas: Set<string> | null = null;
  let dasMarcas = new Set<string>();
  let lidaEm = 0;
  let tentouEm = 0;
  let emCurso: Promise<void> | null = null;

  function origensFixas(): Set<string> {
    if (!fixas) {
      const doSegredo = (deps.ambiente('CORS_ALLOWED_ORIGIN') ?? '')
        .split(',')
        .map(normalizarOrigem)
        .filter(Boolean);
      fixas = new Set([...ORIGENS_DO_CONVOFLOW, ...doSegredo]);
    }
    return fixas;
  }

  /** Fixa, do segredo ou local: decide sem banco. */
  function origemFixa(origem: string | null | undefined): boolean {
    const o = normalizarOrigem(origem);
    return !!o && (origensFixas().has(o) || LOCAL.test(o));
  }

  /** Decisão síncrona, com o que já foi lido do banco. */
  function permitida(origem: string | null | undefined): boolean {
    const o = normalizarOrigem(origem);
    return !!o && (origemFixa(o) || dasMarcas.has(o));
  }

  async function ler(): Promise<void> {
    const url = deps.ambiente('SUPABASE_URL');
    const chave = deps.ambiente('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !chave) return;
    const doFetch = deps.fetchImpl ?? fetch;
    try {
      const res = await doFetch(`${url.replace(/\/+$/, '')}/rest/v1/rpc/origens_das_marcas`, {
        method: 'POST',
        headers: { apikey: chave, Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
        body: '{}',
        signal: AbortSignal.timeout(ESPERA_MAXIMA_MS),
      });
      if (!res.ok) throw new Error(`status ${res.status}`);
      const corpo = (await res.json()) as unknown;
      if (!Array.isArray(corpo)) throw new Error('resposta sem lista');
      dasMarcas = new Set(
        corpo
          .map((l) => normalizarOrigem(typeof l === 'string' ? l : (l as { origens_das_marcas?: string })?.origens_das_marcas))
          .filter((o) => o.startsWith('https://')),
      );
      lidaEm = agora();
    } catch (erro) {
      // Mantém a última lista boa. Nada de fora entra por causa do erro.
      deps.logger?.warn('origens: não deu para ler os domínios das marcas', { erro: String(erro) });
    }
  }

  /**
   * Garante a lista do banco antes de decidir. Não faz nada para origem fixa
   * (o ConvoFlow nunca espera) e para pedido sem origem.
   */
  async function preparar(origem: string | null | undefined): Promise<void> {
    const o = normalizarOrigem(origem);
    if (!o || origemFixa(o)) return;
    const t = agora();
    // Conhecida e lida há menos de 60 s: decide com a lista guardada.
    if (dasMarcas.has(o) && lidaEm > 0 && t - lidaEm < VALIDADE_MS) return;
    // Leu (ou tentou) há menos de 10 s: decide com o que tem.
    if (tentouEm > 0 && t - tentouEm < NOVA_TENTATIVA_MS && !emCurso) return;
    if (!emCurso) {
      tentouEm = t;
      emCurso = ler().finally(() => {
        emCurso = null;
      });
    }
    await emCurso;
  }

  return { permitida, preparar, origemFixa, origensFixas: () => [...origensFixas()] };
}

const denoAmbiente: Ambiente = (nome) =>
  (globalThis as { Deno?: { env: { get(n: string): string | undefined } } }).Deno?.env.get(nome);

/** A instância das funções (lê o ambiente do Deno). */
export const origensPermitidas = criarOrigensPermitidas({
  ambiente: denoAmbiente,
  logger: { warn: (m, c) => console.warn(JSON.stringify({ nivel: 'warn', mensagem: m, ...c })) },
});
