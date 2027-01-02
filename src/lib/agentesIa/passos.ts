/**
 * O painel "Criar novo agente" (página Agentes de IA): os seis passos, os
 * campos de cada um e a conferência antes de salvar. Sem React: a tela só
 * desenha o que está aqui, e passos.test.ts cobre as regras.
 *
 * Fase 2 (2026-12-09): "Testar e ligar" usa o motor de verdade (agente-ia-teste)
 * e mostra o que falta para ligar (BLOQUEIOS, os mesmos códigos de
 * public.agente_ia_bloqueios).
 * Fase 3: "Aprender com a equipe" (as regras moram em aprender.ts).
 * Fase 4: "Follow up" vale, e "O que ele sabe" lê o site da Loja.
 */
import { comMarca } from '@/lib/marca/atual';
import { z } from 'zod';

export type ChaveDoPasso = 'quem' | 'sabe' | 'aprender' | 'onde' | 'followup' | 'testar';

export interface Passo {
  chave: ChaveDoPasso;
  numero: number;
  titulo: string;
  /** Uma frase: o que a pessoa faz neste passo. */
  descricao: string;
  /** Entrada de ajuda do passo (src/lib/help/featureHelp.ts). */
  helpKey: string;
}

export const PASSOS: readonly Passo[] = [
  {
    chave: 'quem',
    numero: 1,
    titulo: 'Quem é',
    descricao: 'O nome que o cliente vai ver, o trabalho dele e o jeito de falar.',
    helpKey: 'page:ai-agents-quem',
  },
  {
    chave: 'sabe',
    numero: 2,
    titulo: 'O que ele sabe',
    descricao: 'O que o agente pode responder: texto livre, perguntas e respostas, arquivos e o site da Loja.',
    helpKey: 'page:ai-agents-sabe',
  },
  {
    chave: 'aprender',
    numero: 3,
    titulo: 'Aprender com a equipe',
    descricao: 'O agente estuda as conversas de uma pessoa da equipe para falar do mesmo jeito.',
    helpKey: 'page:ai-agents-aprender',
  },
  {
    chave: 'onde',
    numero: 4,
    titulo: 'Onde e quando',
    descricao: 'Em quais números e em que horário ele responde, e quando passa para uma pessoa.',
    helpKey: 'page:ai-agents-onde',
  },
  {
    chave: 'followup',
    numero: 5,
    titulo: 'Follow up',
    descricao: 'Se ele volta a chamar o cliente que parou de responder.',
    helpKey: 'page:ai-agents-followup',
  },
  {
    chave: 'testar',
    numero: 6,
    titulo: 'Testar e ligar',
    descricao: 'Converse com o agente antes de ligar para os clientes.',
    helpKey: 'page:ai-agents-testar',
  },
];

export const passo = (chave: ChaveDoPasso): Passo => PASSOS.find((p) => p.chave === chave) as Passo;

/** O passo seguinte, ou null no último. */
export function proximoPasso(chave: ChaveDoPasso): ChaveDoPasso | null {
  const i = PASSOS.findIndex((p) => p.chave === chave);
  return i >= 0 ? (PASSOS[i + 1]?.chave ?? null) : null;
}

/** O passo anterior, ou null no primeiro. */
export function passoAnterior(chave: ChaveDoPasso): ChaveDoPasso | null {
  const i = PASSOS.findIndex((p) => p.chave === chave);
  return i > 0 ? (PASSOS[i - 1]?.chave ?? null) : null;
}

/** Só o primeiro passo abre antes do agente existir: os outros gravam no agente salvo. */
export function passoLiberado(chave: ChaveDoPasso, agenteSalvo: boolean): boolean {
  return chave === 'quem' || agenteSalvo;
}

// ------------------------------------------------------------------ Quem é

export type Funcao = 'atendimento' | 'vendas' | 'agendamento';
export type Tom = 'amigavel' | 'profissional' | 'descontraido';

export const FUNCOES: ReadonlyArray<{ valor: Funcao; rotulo: string; descricao: string }> = [
  { valor: 'atendimento', rotulo: 'Atendimento', descricao: 'Tira dúvidas sobre a Loja, os produtos e os serviços.' },
  { valor: 'vendas', rotulo: 'Vendas', descricao: 'Apresenta produtos e leva o cliente até a compra com a equipe.' },
  { valor: 'agendamento', rotulo: 'Agendamento', descricao: 'Anota o dia e o horário que o cliente prefere e passa para a equipe confirmar. Ele não vê a agenda da Loja.' },
];

export const TONS: ReadonlyArray<{ valor: Tom; rotulo: string; exemplo: string }> = [
  { valor: 'amigavel', rotulo: 'Amigável', exemplo: 'Oi! Que bom falar com você. Como posso ajudar?' },
  { valor: 'profissional', rotulo: 'Profissional', exemplo: 'Olá, tudo bem? Em que posso ajudar hoje?' },
  { valor: 'descontraido', rotulo: 'Descontraído', exemplo: 'E aí, tudo certo? Me conta o que você procura!' },
];

export const rotuloDaFuncao = (f: string): string => FUNCOES.find((x) => x.valor === f)?.rotulo ?? f;
export const rotuloDoTom = (t: string): string => TONS.find((x) => x.valor === t)?.rotulo ?? t;

export const quemSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(2, 'Dê um nome com pelo menos 2 letras.')
    .max(60, 'O nome pode ter até 60 letras.'),
  funcao: z.enum(['atendimento', 'vendas', 'agendamento'], { errorMap: () => ({ message: 'Escolha o trabalho do agente.' }) }),
  tom: z.enum(['amigavel', 'profissional', 'descontraido'], { errorMap: () => ({ message: 'Escolha o jeito de falar.' }) }),
});
export type DadosQuem = z.infer<typeof quemSchema>;

// ---------------------------------------------------------- Onde e quando

export type ModoDoHorario = 'sempre' | 'fora_do_horario' | 'dentro_do_horario' | 'personalizado';

export const MODOS_DO_HORARIO: ReadonlyArray<{ valor: ModoDoHorario; rotulo: string; descricao: string }> = [
  { valor: 'sempre', rotulo: 'A qualquer hora', descricao: 'Responde de dia, de noite e no fim de semana.' },
  {
    valor: 'fora_do_horario',
    rotulo: 'Só fora do horário de atendimento',
    descricao: 'Responde quando a Loja está fechada, pelo horário de Configurações › Horário.',
  },
  {
    valor: 'dentro_do_horario',
    rotulo: 'Só dentro do horário de atendimento',
    descricao: 'Responde quando a Loja está aberta, pelo mesmo horário.',
  },
  { valor: 'personalizado', rotulo: 'Em dias e horas que eu escolher', descricao: 'Você marca os dias e o intervalo de horas.' },
];

/**
 * Os modos que seguem o horário da Loja (Configurações › Horário). Sem horário
 * salvo, o servidor usaria um padrão que ninguém escolheu (segunda a sexta, 9h
 * às 18h, de isOutOfHours): por isso a tela não deixa escolher estes modos
 * antes de a Loja salvar o horário (checkup, item 12).
 */
export const MODOS_PELO_HORARIO_DA_LOJA: readonly ModoDoHorario[] = ['fora_do_horario', 'dentro_do_horario'];
export const usaHorarioDaLoja = (modo: string | null | undefined): boolean =>
  MODOS_PELO_HORARIO_DA_LOJA.includes(modo as ModoDoHorario);
export const SEM_HORARIO_DA_LOJA = 'Salve primeiro o horário da Loja em Configurações › Horário.';
export const AVISO_SEM_HORARIO_DA_LOJA =
  'A Loja ainda não salvou o horário em Configurações › Horário. Enquanto isso, este agente usa o horário padrão: de segunda a sexta, das 9h às 18h, no horário de Brasília. Salve o horário da Loja ou escolha outra opção aqui.';

/** 0 = domingo, como o JavaScript e o horário de atendimento da Loja. */
export const DIAS_DA_SEMANA: ReadonlyArray<{ valor: number; curto: string; nome: string }> = [
  { valor: 1, curto: 'Seg', nome: 'segunda' },
  { valor: 2, curto: 'Ter', nome: 'terça' },
  { valor: 3, curto: 'Qua', nome: 'quarta' },
  { valor: 4, curto: 'Qui', nome: 'quinta' },
  { valor: 5, curto: 'Sex', nome: 'sexta' },
  { valor: 6, curto: 'Sáb', nome: 'sábado' },
  { valor: 0, curto: 'Dom', nome: 'domingo' },
];

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export const horarioSchema = z
  .object({
    modo: z.enum(['sempre', 'fora_do_horario', 'dentro_do_horario', 'personalizado']),
    dias: z.array(z.number().int().min(0).max(6)).default([]),
    inicio: z.string().default('08:00'),
    fim: z.string().default('18:00'),
  })
  .superRefine((h, ctx) => {
    if (h.modo !== 'personalizado') return;
    if (h.dias.length === 0) ctx.addIssue({ code: 'custom', path: ['dias'], message: 'Marque pelo menos um dia.' });
    if (!HORA.test(h.inicio)) ctx.addIssue({ code: 'custom', path: ['inicio'], message: 'Escreva a hora de início como 08:00.' });
    if (!HORA.test(h.fim)) ctx.addIssue({ code: 'custom', path: ['fim'], message: 'Escreva a hora de fim como 18:00.' });
    if (HORA.test(h.inicio) && HORA.test(h.fim) && h.inicio >= h.fim) {
      ctx.addIssue({ code: 'custom', path: ['fim'], message: 'A hora de fim tem de ser depois da hora de início.' });
    }
  });
export type Horario = z.infer<typeof horarioSchema>;

export const MENSAGEM_PADRAO_AO_PASSAR = 'Vou chamar uma pessoa da equipe para continuar com você, só um instante.';
export const MAXIMO_DE_PALAVRAS = 20;

export type QuaisContatos = 'todos' | 'novos';

export const OPCOES_DE_CONTATOS: ReadonlyArray<{ valor: QuaisContatos; rotulo: string; descricao: string }> = [
  { valor: 'todos', rotulo: 'Todos os contatos', descricao: 'Quem já é cliente e quem escreve pela primeira vez.' },
  { valor: 'novos', rotulo: 'Só contatos novos', descricao: 'Só quem começou a falar com a Loja nas últimas 24 horas.' },
];

/** Quando o agente passa a conversa, sempre. A Loja não desliga nenhum destes. */
export const PASSA_SEMPRE: readonly string[] = [
  'O cliente pede para falar com uma pessoa.',
  'A resposta não está no que ele sabe.',
  'O cliente reclama de alguma coisa.',
  'O cliente fala de pagamento, PIX ou boleto.',
  'O cliente manda áudio, foto ou arquivo.',
  'Ele já respondeu 15 vezes na mesma conversa.',
];

/**
 * O site da Loja, só o endereço: "https://www.exemplo.com.br/produtos" vira
 * "exemplo.com.br". Vazio é null. O banco confere de novo (agentes_ia.site).
 */
export function lerSite(texto: string | null | undefined): string | null {
  const endereco = (texto ?? '')
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, '')
    .split(/[/?#:\s]/)[0] ?? '';
  const t = endereco
    .replace(/^www\./, '')
    .replace(/\.+$/, '');
  return t || null;
}

export const siteSchema = z
  .string()
  .max(100, 'O endereço pode ter até 100 letras.')
  .regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/, 'Escreva só o endereço do site, como exemplo.com.br.')
  .nullable();

// Sem "clientePedePessoa" (T26): o agente sempre passa quando o cliente pede uma
// pessoa (PASSA_SEMPRE, passagem.ts), e a chave não era lida em lugar nenhum.
// Agente antigo que ainda tem a chave no JSON: ela é ignorada e some no próximo
// Salvar do passo. Nenhuma coluna do banco mudou.
export const passagemSchema = z.object({
  palavras: z
    .array(z.string().trim().min(2, 'Cada palavra precisa de pelo menos 2 letras.').max(40, 'Cada palavra pode ter até 40 letras.'))
    .max(MAXIMO_DE_PALAVRAS, `No máximo ${MAXIMO_DE_PALAVRAS} palavras.`)
    .default([]),
  depoisDeMensagens: z
    .number({ invalid_type_error: 'Escreva um número de 1 a 50.' })
    .int('Escreva um número inteiro.')
    .min(1, 'Escreva um número de 1 a 50.')
    .max(50, 'Escreva um número de 1 a 50.')
    .nullable()
    .default(null),
  mensagem: z
    .string()
    .trim()
    .min(5, 'Escreva a mensagem que o cliente recebe ao passar para uma pessoa.')
    .max(300, 'A mensagem pode ter até 300 letras.')
    .default(MENSAGEM_PADRAO_AO_PASSAR),
});
export type Passagem = z.infer<typeof passagemSchema>;

export const HORARIO_PADRAO: Horario = { modo: 'sempre', dias: [1, 2, 3, 4, 5], inicio: '08:00', fim: '18:00' };
export const PASSAGEM_PADRAO: Passagem = {
  palavras: [],
  depoisDeMensagens: null,
  mensagem: MENSAGEM_PADRAO_AO_PASSAR,
};

const ehObjeto = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);

/** O horário salvo no banco (jsonb), com o padrão no que faltar ou vier estragado. */
export function lerHorario(salvo: unknown): Horario {
  const o = ehObjeto(salvo) ? salvo : {};
  const modo = MODOS_DO_HORARIO.some((m) => m.valor === o.modo) ? (o.modo as ModoDoHorario) : HORARIO_PADRAO.modo;
  const dias = Array.isArray(o.dias)
    ? [...new Set(o.dias.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))]
    : HORARIO_PADRAO.dias;
  return {
    modo,
    dias,
    inicio: typeof o.inicio === 'string' && HORA.test(o.inicio) ? o.inicio : HORARIO_PADRAO.inicio,
    fim: typeof o.fim === 'string' && HORA.test(o.fim) ? o.fim : HORARIO_PADRAO.fim,
  };
}

/** A passagem para uma pessoa salva no banco (jsonb), com o padrão no que faltar. */
export function lerPassagem(salvo: unknown): Passagem {
  const o = ehObjeto(salvo) ? salvo : {};
  const palavras = Array.isArray(o.palavras)
    ? o.palavras.filter((p): p is string => typeof p === 'string' && p.trim().length > 0).slice(0, MAXIMO_DE_PALAVRAS)
    : [];
  const n = o.depoisDeMensagens;
  return {
    palavras,
    depoisDeMensagens: typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 50 ? n : null,
    mensagem: typeof o.mensagem === 'string' && o.mensagem.trim().length >= 5 ? o.mensagem : MENSAGEM_PADRAO_AO_PASSAR,
  };
}

/** "troca, devolução, reclamação" vira a lista, sem repetir e sem vazio. */
export function separarPalavras(texto: string): string[] {
  const vistas = new Set<string>();
  const saida: string[] = [];
  for (const parte of texto.split(/[,;\n]/)) {
    const p = parte.trim().replace(/\s+/g, ' ');
    const chave = p.toLocaleLowerCase('pt-BR');
    if (!p || vistas.has(chave)) continue;
    vistas.add(chave);
    saida.push(p);
  }
  return saida;
}

export const ondeSchema = z.object({
  instancias: z.array(z.string().uuid()).default([]),
  horario: horarioSchema,
  passagem: passagemSchema,
  contatos: z.enum(['todos', 'novos']).default('todos'),
  site: z.preprocess((v) => (typeof v === 'string' ? lerSite(v) : v), siteSchema).default(null),
  modoSugestao: z.boolean().default(true),
});
export type DadosOnde = z.infer<typeof ondeSchema>;

// -------------------------------------------------------------- Follow up

export const followupSchema = z
  .object({
    ligado: z.boolean(),
    sequenciaId: z.string().uuid().nullable(),
  })
  .superRefine((f, ctx) => {
    if (f.ligado && !f.sequenciaId) {
      ctx.addIssue({ code: 'custom', path: ['sequenciaId'], message: 'Escolha a sequência de follow up.' });
    }
  });
export type DadosFollowup = z.infer<typeof followupSchema>;

// ------------------------------------------------------------- conferência

export type Erros = Partial<Record<string, string>>;

/** A primeira mensagem de cada campo, pelo caminho ("horario.fim"). */
export function errosDe(resultado: z.SafeParseReturnType<unknown, unknown>): Erros {
  if (resultado.success) return {};
  const erros: Erros = {};
  for (const issue of resultado.error.issues) {
    const campo = issue.path.join('.');
    if (!erros[campo]) erros[campo] = issue.message;
  }
  return erros;
}

export function conferirQuem(dados: unknown): { ok: true; dados: DadosQuem } | { ok: false; erros: Erros } {
  const r = quemSchema.safeParse(dados);
  return r.success ? { ok: true, dados: r.data } : { ok: false, erros: errosDe(r) };
}

/**
 * `loja`: se a Loja já salvou o horário e qual modo o agente tem hoje. Sem
 * horário salvo, escolher "dentro" ou "fora do horário" é recusado; quem já
 * estava nesse modo continua podendo salvar o resto (a tela avisa), porque
 * nada muda sozinho num agente que já existe.
 */
export function conferirOnde(
  dados: unknown,
  loja?: { horarioSalvo: boolean; modoSalvo?: string | null },
): { ok: true; dados: DadosOnde } | { ok: false; erros: Erros } {
  const r = ondeSchema.safeParse(dados);
  if (!r.success) return { ok: false, erros: errosDe(r) };
  const modo = r.data.horario.modo;
  if (loja && !loja.horarioSalvo && usaHorarioDaLoja(modo) && modo !== loja.modoSalvo) {
    return { ok: false, erros: { 'horario.modo': SEM_HORARIO_DA_LOJA } };
  }
  return { ok: true, dados: r.data };
}

export function conferirFollowup(dados: unknown): { ok: true; dados: DadosFollowup } | { ok: false; erros: Erros } {
  const r = followupSchema.safeParse(dados);
  return r.success ? { ok: true, dados: r.data } : { ok: false, erros: errosDe(r) };
}

// --------------------------------------------------------------- o cartão

/** O que o cartão do agente diz sobre os números: "2 números", "Nenhum número escolhido". */
export function textoDosNumeros(nomes: string[]): string {
  if (nomes.length === 0) return 'Nenhum número escolhido';
  if (nomes.length <= 2) return nomes.join(' e ');
  return `${nomes.slice(0, 2).join(', ')} e mais ${nomes.length - 2}`;
}

// ------------------------------------------------------- testar e ligar

/** A frase enquanto o ConvoFlow não ligar a IA (Admin › Ajustes de IA). */
export const IA_NAO_CONFIGURADA = 'IA não configurada';
export const IA_NAO_CONFIGURADA_DETALHE =
  'O teste e o botão Ligar funcionam quando o ConvoFlow ligar a IA. Tudo o que você preencheu fica salvo e vale a partir daí.';

/** O que impede o agente de responder: os códigos de public.agente_ia_bloqueios. */
export const BLOQUEIOS = {
  ia_nao_configurada: IA_NAO_CONFIGURADA,
  complemento_desligado: 'A Conta ainda não tem o complemento Agentes de IA. Fale com o ConvoFlow.',
  loja_nao_liberada: 'Os Agentes de IA ainda não foram liberados nesta Loja. Fale com o ConvoFlow.',
  sem_teto: 'Falta definir o limite de gasto por mês desta Loja. Fale com o ConvoFlow.',
  teto_atingido: 'A Loja chegou no limite de gasto deste mês. O agente volta no mês que vem.',
  sem_conhecimento: 'O agente ainda não sabe nada. Ensine algo no passo "O que ele sabe".',
  sem_numero: 'Escolha pelo menos um número no passo "Onde e quando".',
} as const;
export type Bloqueio = keyof typeof BLOQUEIOS;

export const fraseDoBloqueio = (codigo: string): string => (codigo in BLOQUEIOS ? comMarca(BLOQUEIOS[codigo as Bloqueio]) : undefined) ?? 'Este agente ainda não pode ser ligado.';

/** Para testar não precisa de número escolhido. */
export const impedeOTeste = (bloqueios: readonly string[]): boolean => bloqueios.some((b) => b !== 'sem_numero');
