// =============================================================================
// nome-por-automacao.ts — a ação "Atualizar contato" › Nome das automações
// =============================================================================
// Desde 2026-12-17, em toda Loja, a ação segue as regras do nome do lead
// (_shared/nome-do-lead.ts):
//   - só grava nome de verdade (limparNomeDoLead); o resto não muda o contato;
//   - nunca troca um nome salvo pela equipe, nem o de contato antigo sem
//     origem (vale como equipe), nem o que o chatbot já salvou;
//   - o nome gravado leva a origem "lead", nunca "equipe".
// Antes, a automação de uma Loja gravava a mensagem inteira do cliente como
// nome ("Gostaria de saber o preço da sessão") e o marcava como digitado
// pela equipe, e ele nunca mais era trocado.
// Pular não é erro: a automação segue para o próximo passo.
// =============================================================================

import { limparNomeDoLead, ORIGEM_DO_NOME_DO_LEAD, podeTrocarNomeDoContato } from './nome-do-lead.ts';

export type ResultadoDoNome = 'gravado' | 'nao_e_nome' | 'ja_tem_nome' | 'erro';

// O cliente do supabase-js, só no que esta função usa. `from` devolve unknown
// para aceitar o cliente de verdade e o banco de mentira dos testes.
interface ClienteDoContato {
  from(tabela: string): unknown;
}

type Resultado<T> = { data: T; error: { message: string } | null };
type ContatoAtual = { name: string | null; phone: string | null; name_source: string | null };
interface Consulta extends PromiseLike<Resultado<null>> {
  select(colunas: string): Consulta;
  update(dados: Record<string, unknown>): Consulta;
  eq(coluna: string, valor: unknown): Consulta;
  maybeSingle(): PromiseLike<Resultado<ContatoAtual | null>>;
}

interface Registro {
  info(msg: string, ctx?: Record<string, unknown>): void;
  error(msg: string, ctx?: Record<string, unknown>): void;
}

export async function gravarNomePorAutomacao(
  supabase: ClienteDoContato,
  contactId: string,
  valor: string,
  logger: Registro,
): Promise<ResultadoDoNome> {
  const limpo = limparNomeDoLead(valor);
  if (!limpo) {
    logger.info('update_contact: o valor não é um nome; o contato não muda', { contactId });
    return 'nao_e_nome';
  }
  const contatos = () => supabase.from('contacts') as Consulta;
  const { data: atual, error: erroLeitura } = await contatos()
    .select('name, phone, name_source')
    .eq('id', contactId)
    .maybeSingle();
  if (erroLeitura || !atual) {
    logger.error('update_contact: não li o contato', { contactId, error: erroLeitura?.message ?? null });
    return 'erro';
  }
  if (!podeTrocarNomeDoContato({ atual: atual.name, telefone: atual.phone, origem: atual.name_source })) {
    logger.info('update_contact: o contato já tem nome salvo; o nome não muda', { contactId });
    return 'ja_tem_nome';
  }
  const { error } = await contatos()
    .update({ name: limpo.completo, name_source: ORIGEM_DO_NOME_DO_LEAD, updated_at: new Date().toISOString() })
    .eq('id', contactId);
  if (error) {
    logger.error('update_contact: falha ao gravar o nome', { contactId, error: error.message });
    return 'erro';
  }
  logger.info('update_contact: nome atualizado', { contactId });
  return 'gravado';
}
