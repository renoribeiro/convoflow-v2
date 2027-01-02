/**
 * A marca padrão: ConvoFlow. Mora no código (não no banco) porque é a marca
 * do produto: logos em src/assets/logos, cores no src/index.css, nome e
 * suporte aqui. Domínio desconhecido, erro de rede ou banco fora do ar: o
 * site abre como ConvoFlow.
 */

export interface SuporteDaMarca {
  email: string | null;
  whatsapp: string | null;
}

export interface Marca {
  /** `true` só para a marca padrão (ConvoFlow). */
  padrao: boolean;
  nome: string;
  /** Endereços prontos das imagens (Revenda). Na padrão ficam nulos: o logo vem dos arquivos do site. */
  logoClaro: string | null;
  logoEscuro: string | null;
  icone: string | null;
  /** "#rrggbb". Nulas na padrão: o CSS dela não muda. */
  corPrimaria: string | null;
  corSecundaria: string | null;
  /** Site da própria Revenda (https), para o "Voltar ao início" do login. Nulo na padrão. */
  site: string | null;
  /**
   * Termos de Uso da própria Revenda (https): o cliente dela aceita os dela, e
   * é este o link do login no domínio da marca. Nulo na padrão (o ConvoFlow
   * usa as próprias páginas). O banco só liga a marca que tem o endereço.
   */
  termos: string | null;
  suporte: SuporteDaMarca;
}

export const NOME_CONVOFLOW = 'ConvoFlow';
export const EMAIL_SUPORTE_CONVOFLOW = 'contato@convoflow.com.br';
/**
 * Endereço do site do ConvoFlow nos emails e mensagens (Revenda F3). O
 * servidor usa o segredo APP_URL quando existe (o ambiente de teste aponta
 * para o site de teste) e cai neste endereço quando não existe.
 */
export const SITE_CONVOFLOW = 'https://convoflow.com.br';

export const MARCA_PADRAO: Marca = Object.freeze({
  padrao: true,
  nome: NOME_CONVOFLOW,
  logoClaro: null,
  logoEscuro: null,
  icone: null,
  corPrimaria: null,
  corSecundaria: null,
  site: null,
  termos: null,
  suporte: Object.freeze({ email: EMAIL_SUPORTE_CONVOFLOW, whatsapp: null }),
}) as Marca;
