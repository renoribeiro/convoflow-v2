// =============================================================================
// nfse/revenda-nota.ts — a nota fiscal da Revenda (F4, segunda parte)
// =============================================================================
// Sem Deno e sem rede: o Vitest importa. A Revenda paga ao ConvoFlow (R$ 299
// da marca + Contas de cliente ativas x preço por Conta) e recebe UMA nota por
// fatura paga, com os dados fiscais dela como tomador. As Contas dos clientes
// da Revenda não pagam ao ConvoFlow e nunca recebem nota dele.
//
// Antes de reservar o número, a fila confere os dados fiscais da Revenda com
// faltasNosDadosDaNota: faltando algo, a fatura fica em 'aguardando_dados'
// (sem número, sem erro), o Superadmin é avisado e o painel da Revenda mostra
// o que falta. Quando os dados chegam, a nota sai no ciclo seguinte.
// =============================================================================

/** Os campos que a nota precisa do tomador, como aparecem na tela. */
export const CAMPOS_DA_NOTA = {
  documento: 'CPF ou CNPJ',
  nome: 'nome ou razão social',
  cep: 'CEP',
  rua: 'rua',
  numero: 'número',
  bairro: 'bairro',
  cidade: 'cidade',
  uf: 'UF',
  email: 'email da nota',
} as const;

export const TODOS_OS_DADOS = 'todos os dados fiscais';

export interface DadosParaANota {
  person_type?: string | null;
  tax_id?: string | null;
  legal_name?: string | null;
  cep?: string | null;
  street?: string | null;
  number?: string | null;
  district?: string | null;
  city?: string | null;
  state?: string | null;
  invoice_email?: string | null;
}

const preenchido = (v: unknown): boolean => typeof v === 'string' && v.trim().length > 0;
const digitos = (v: unknown): string => (typeof v === 'string' ? v.replace(/\D/g, '') : '');

/** O que falta nos dados fiscais para a nota sair. Lista vazia = pode emitir. */
export function faltasNosDadosDaNota(d: DadosParaANota | null | undefined): string[] {
  if (!d) return [TODOS_OS_DADOS];
  const faltas: string[] = [];
  const doc = digitos(d.tax_id);
  const docOk = (d.person_type === 'cpf' && doc.length === 11) || (d.person_type === 'cnpj' && doc.length === 14);
  if (!docOk) faltas.push(CAMPOS_DA_NOTA.documento);
  if (!preenchido(d.legal_name)) faltas.push(CAMPOS_DA_NOTA.nome);
  if (digitos(d.cep).length !== 8) faltas.push(CAMPOS_DA_NOTA.cep);
  if (!preenchido(d.street)) faltas.push(CAMPOS_DA_NOTA.rua);
  if (!preenchido(d.number)) faltas.push(CAMPOS_DA_NOTA.numero);
  if (!preenchido(d.district)) faltas.push(CAMPOS_DA_NOTA.bairro);
  if (!preenchido(d.city)) faltas.push(CAMPOS_DA_NOTA.cidade);
  if (!(typeof d.state === 'string' && /^[A-Za-z]{2}$/.test(d.state.trim()))) faltas.push(CAMPOS_DA_NOTA.uf);
  if (!(typeof d.invoice_email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.invoice_email.trim()))) faltas.push(CAMPOS_DA_NOTA.email);
  return faltas;
}

/** "CEP e bairro", "CPF ou CNPJ, CEP e email da nota". */
export function listaDeFaltas(faltas: readonly string[]): string {
  if (faltas.length <= 1) return faltas[0] ?? '';
  return `${faltas.slice(0, -1).join(', ')} e ${faltas[faltas.length - 1]}`;
}

/**
 * O motivo do erro da nota em palavras simples, para o painel da Revenda e
 * para o Superadmin. A recusa da Prefeitura vai com o texto dela (é sobre os
 * dados); o resto, que o sistema resolve sozinho, diz isso.
 */
export function motivoDoErroDaNota(codigo: string | null | undefined, mensagem: string | null | undefined): string {
  const c = String(codigo ?? '');
  const m = String(mensagem ?? '').replace(/\s+/g, ' ').trim();
  if (c === 'INCERTA' || c === 'CONSULTA_INCERTA') return 'A Prefeitura não respondeu a tempo. O sistema tenta de novo sozinho.';
  if (c === 'STRIPE') return 'Não deu para ler a fatura agora. O sistema tenta de novo sozinho.';
  if (c === 'SEM_CODIGO_IBGE') return 'A cidade dos dados fiscais não foi achada no IBGE. Confira a cidade e a UF.';
  if (c === 'SEM_DADOS_FISCAIS') return 'Faltam os dados da nota fiscal.';
  if (c === 'DPS_DE_OUTRA_NOTA') return 'Conflito no número da nota. A equipe do sistema já foi avisada.';
  if (c === 'REEMBOLSO_PARCIAL') return 'A fatura teve devolução parcial. A equipe do sistema trata à mão.';
  if (c === 'CIDADE_DIFERENTE' || c === 'E0244' || c === 'E0245') {
    return 'A cidade dos dados da nota fiscal não é a do cadastro do CPF ou do CNPJ na Receita (com CPF, falta confirmar a cidade). Corrija em "Dados da nota fiscal": a nota sai sozinha em alguns minutos.';
  }
  if (c === 'PEDIDO_INVALIDO') return `Um dado da nota está num formato que a Prefeitura não aceita. ${m}`.trim();
  if (/^E\d{3,4}/.test(c)) return `Recusada pela Prefeitura: ${m.slice(0, 240)}`;
  return m ? m.slice(0, 240) : 'A nota não saiu. O sistema tenta de novo sozinho.';
}

/** A frase do aviso e do painel. Sem hífen nem travessão. */
export function fraseDasFaltas(faltas: readonly string[]): string {
  if (faltas.includes(TODOS_OS_DADOS)) return 'A Revenda ainda não preencheu os dados da nota fiscal.';
  return `Falta nos dados da nota fiscal: ${listaDeFaltas(faltas)}.`;
}
