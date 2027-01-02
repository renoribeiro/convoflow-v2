/**
 * Conteúdo de ajuda contextual ("o que faz / como configurar / exemplo") das
 * funções do produto. Consumido pelo componente <FeatureHelp />, que abre um
 * painel lateral explicando a função.
 *
 * Chaves:
 *  - Telas do dashboard: prefixadas com 'page:' + o segmento da rota
 *    (ex.: 'page:conversations'). Abas de Configurações usam
 *    'page:settings-<aba>'.
 *  - Nós do chatbot: o próprio node_type (ex.: 'ask_question').
 *  - Automações: prefixadas — 'trigger:*', 'action:*', 'condition:*'.
 *  - Conceitos: prefixadas com 'concept:*'.
 *
 * IMPORTANTE: nunca use o nome "pelado" de uma tela como chave (ex.: 'condition'
 * já é um nó do chatbot e 'update_contact' já é um nó e uma ação). O namespace é
 * plano; o prefixo é o que evita colisão.
 *
 * A `category` e a `area` de cada entrada existem para que a página de Ajuda
 * possa montar o índice sem interpretar prefixo de chave.
 */
import type { Capability, UserRole } from '@/types/userHierarchy';
import { PUBLIC_SIGNUP_ENABLED } from '@/lib/signup/release';
import { API_ADDON_PRICE_LABEL, API_ADDON_RELEASED } from '@/lib/api/release';
import { COMO_CANCELAR_NO_TESTE, TRIAL_DAYS, TRIAL_OFFER_ENABLED } from '@/lib/billing/trialOffer';
import { LIMITES_PADRAO } from '@/lib/billing/limitesDoTesteTexto';
import { BOLETO_NA_AJUDA } from '@/lib/billing/boletoAjuda';

/** A regra dos limites do teste grátis, dita igual em toda tela que tem um. */
const LIMITE_DO_TESTE_FIM =
  'O limite vale só enquanto a Conta está no teste grátis e deixa de valer depois do primeiro pagamento. A Conta liberada à mão pelo ConvoFlow nunca é limitada.';

/**
 * Ordem das seções na página de Ajuda. Categoria nova entra AQUI, na posição em
 * que deve aparecer — a página não tem ordem própria.
 *
 * 'tutorial' vem primeiro e é a única categoria sem entradas em FEATURE_HELP:
 * o conteúdo dela mora em src/lib/help/tutorials.ts, porque um tutorial tem
 * forma diferente (objetivo + passos) de uma entrada de referência.
 */
export const HELP_CATEGORIES = ['tutorial', 'tela', 'chatbot', 'automacao', 'conceito'] as const;
export type HelpCategory = (typeof HELP_CATEGORIES)[number];

/** Rótulo de exibição de cada categoria. */
export const HELP_CATEGORY_LABELS: Record<HelpCategory, string> = {
  tutorial: 'Tutoriais',
  tela: 'Telas',
  chatbot: 'Chatbot',
  automacao: 'Automações',
  conceito: 'Conceitos',
};

/** Áreas usadas pelas entradas de categoria 'tela' — espelham as seções do menu lateral. */
export const SCREEN_AREAS = ['Operação', 'Marketing', 'Configuração', 'Equipe', 'Admin'] as const;
export type ScreenArea = (typeof SCREEN_AREAS)[number];

export interface FeatureHelpEntry {
  /**
   * Módulo que a tela documentada exige: o mesmo `modulo` do registro de telas
   * (src/lib/access/telas.ts). Só faz sentido em `category: 'tela'`.
   * Ausente = tela sem módulo (abre para qualquer sessão).
   *
   * A entrada de uma tela do registro (`page:<tela>`) segue o registro, não
   * estes campos (useHelpVisibility); o teste de paridade confere que eles
   * dizem a mesma coisa. Os campos valem de verdade nas sub-telas (abas,
   * janelas), que o registro não conhece.
   */
  moduleName?: string;
  /**
   * Cargo mínimo para alcançar a tela (`atendente` < `gestor` < `gerente` <
   * `superadmin`). Ausente = sem restrição de cargo.
   *
   * Isto NÃO é uma fonte de permissão: quem barra o acesso é a TelaGuard da
   * rota. Aqui serve para a página de Ajuda não oferecer leitura sobre tela que
   * o cargo não alcança.
   */
  minRole?: UserRole;
  /** Capacidade exigida, da matriz DEFAULT_CAPABILITIES (src/types/userHierarchy.ts). */
  capacidade?: Capability;
  title: string;
  /** Frase curta: o que a função faz. */
  whatItDoes: string;
  /** Passo-a-passo de configuração. */
  howToConfigure: string[];
  /** Exemplo concreto de uso. */
  example?: string;
  /** Dicas extras (opcional). */
  tips?: string[];
  /**
   * Páginas oficiais de terceiros (Meta, por exemplo) que confirmam o que a
   * entrada diz. Só endereço https de quem define a regra; a ajuda mostra o
   * rótulo como link que abre em outra aba.
   */
  fontesOficiais?: Array<{ rotulo: string; url: string }>;
  /** Grupo a que a entrada pertence. */
  category?: HelpCategory;
  /**
   * Sub-agrupamento dentro da categoria. Para 'tela' use uma ScreenArea (seção
   * do menu). Para 'chatbot' use a categoria da paleta de blocos
   * (Início/Mensagens/Interação/Ações/Finalizar). Para 'automacao' use
   * Gatilhos/Ações/Condições.
   */
  area?: string;
  /**
   * Entrada que ainda não pode aparecer na página de Ajuda (nem na busca): fica
   * de fora de `getHelpEntries` e `getHelpByCategory`, mas `getFeatureHelp`
   * continua devolvendo, porque o painel lateral da própria tela precisa dela.
   * Usada pela API enquanto API_ADDON_RELEASED é false.
   */
  oculta?: boolean;
}

export const FEATURE_HELP: Record<string, FeatureHelpEntry> = {
  // ----------------------------------------------------------------- Conceito
  'concept:variables': {
    title: 'Variáveis',
    whatItDoes:
      'Variáveis guardam dados do contato durante a conversa (ex.: o nome que o contato digitou). Você as referencia escrevendo {nome} em qualquer texto.',
    howToConfigure: [
      'No chatbot, use o bloco "Fazer Pergunta" e defina "Salvar resposta como variável" (ex.: nome).',
      'O valor digitado pelo contato é salvo na variável e também gravado no contato (campo personalizado), ficando disponível depois.',
      'Cada lugar do ConvoFlow troca uma lista diferente de variáveis (veja as dicas abaixo). Use só as do lugar onde você está escrevendo.',
      'Nas Automações, use o gatilho "Variável Capturada", a ação "Atualizar Contato" e a condição "Variável".',
    ],
    example:
      'O bot pergunta "Qual seu nome?" e salva em {nome}. Uma automação com gatilho "Variável Capturada = nome" atualiza o Nome do contato com {nome} automaticamente.',
    tips: [
      'Chatbot: {name}, {first_name}, {phone}, {date}, {time}, {datetime}, {incoming_message} (a última mensagem do cliente) e as variáveis que os blocos do próprio bot gravam. O {email} não existe no chatbot.',
      'Automação, passo "Enviar Mensagem": {name}, {first_name}, {phone}, {email}, {date}, {time}, {datetime}, os campos personalizados do contato e a variável capturada. A {incoming_message} não existe na automação.',
      'Campanha: {name}, {first_name}, {phone} e {email} (também valem {nome}, {primeiro_nome} e {telefone}). {contact_name} e {date} não funcionam em campanha.',
      'Follow up e sequência: {{contact_name}}, {{first_name}}, {{phone}}, {{email}}, {{nome}}, {{primeiro_nome}} e {{telefone}}, com duas chaves ou com uma. O {name} não funciona ali, e o nome do operador sai sempre vazio, então não use.',
      'Nome entre chaves que o lugar não conhece chega ao cliente do jeito que está, com as chaves. Por isso a tela confere na hora de salvar: em campanha, follow up e sequência ela não deixa salvar; no chatbot e na automação ela só avisa, porque ali você também pode usar variáveis suas.',
    ],
    category: 'conceito',
  },
  // Montado em Configurações › Distribuição e transferência (src/pages/Settings.tsx),
  // acima dos três cartões — é onde o gestor decide cada etapa; na página de
  // Ajuda ("Conceitos") aparece para todo cargo.
  'concept:conversation-routing': {
    title: 'Como uma conversa chega ao atendente',
    whatItDoes:
      'É o caminho inteiro de uma mensagem nova até alguém responder: quem a vê, quem fica com ela e o que o sistema faz quando ninguém responde. Cada pedaço tem a própria tela; aqui está a ordem em que eles acontecem.',
    howToConfigure: [
      'A mensagem chega e a conversa aparece em Conversas, sem responsável. Se há um chatbot publicado para o número e o gatilho casa, o bot responde primeiro e a conversa ganha o selo "Bot em atendimento".',
      'Se a Loja ligou a distribuição automática (Configurações › Distribuição e transferência, cartão 2), a conversa ganha responsável sozinha (na primeira mensagem ou só quando o bot terminar, conforme a escolha), na proporção definida e sem aviso no sino. Sem rodízio, ela fica na fila até alguém clicar em "Assumir".',
      'Um fluxo que termina em "Transferir para Atendente" nomeando alguém dá a conversa a essa pessoa, se ela ainda não tiver responsável, e avisa no sino. Em "Qualquer atendente", entrega à distribuição automática.',
      'Quem vê a conversa depende do cartão 1: por padrão todo mundo da Loja; em "Sem responsável + as dele" ou "Só as dele", o atendente vê o que está com ele, o que ele já respondeu e o que passou adiante. Gestor e Gerente sempre veem tudo.',
      'Com a sinalização ligada (Configurações › Atendimento), a conversa vai mudando de nível (Atenção, Atrasada, Crítica) conforme as horas sem resposta. O nível só sinaliza: não move a conversa.',
      'Com a transferência por tempo sem resposta ligada (cartão 3), a conversa que tem responsável e passou do limite em minutos de funcionamento muda para o próximo da distribuição automática, com aviso no sino de quem recebeu. Isso pode se repetir até o máximo definido.',
      'Chegando ao máximo, ou sem mais ninguém para receber, a conversa para de circular e o Gestor (e o Gerente da Conta) recebem "Conversa sem resposta precisa de você", uma vez só, até alguém responder.',
      'Qualquer resposta de pessoa encerra a espera: zera o relógio e o contador. Resposta do bot não conta para nada disso.',
    ],
    example:
      'Cliente escreve às 9h. O bot faz a triagem e termina às 9h05 em "Qualquer atendente"; a distribuição automática dá a conversa à Ana. Ana não responde; às 10h05, 60 minutos de funcionamento depois, a regra passa a conversa ao Bruno, que é avisado no sino. Bruno responde às 10h20: espera encerrada, relógio zerado.',
    tips: [
      'Ordem para configurar: rodízio primeiro (quem recebe), visibilidade depois (quem vê), regra de tempo por último (quando passa adiante). Os três vêm desligados.',
      'Uma conversa que já tem responsável nunca muda de mão sozinha pela distribuição automática nem pelo chatbot. Só uma pessoa, ou a regra de tempo, transfere.',
      'Tudo isso vale por Loja: cada Loja tem o próprio rodízio, a própria regra, o próprio horário de funcionamento.',
    ],
    category: 'conceito',
  },
  // Montado na tela "Você não tem acesso a esta tela" (SemAcesso.tsx). A regra
  // de verdade é a matriz DEFAULT_CAPABILITIES e o registro de telas
  // (docs/PERMISSOES_POR_CARGO.md); este texto conta a mesma coisa para quem usa.
  'concept:cargos': {
    title: 'Cargos: o que cada um vê e faz',
    whatItDoes:
      'Cada pessoa entra com um cargo, e o cargo decide quais telas aparecem no menu e quais botões aparecem nelas. Se você abriu uma tela pelo endereço e viu "Você não tem acesso a esta tela", ela é de outro cargo ou a parte do sistema está desligada na sua Conta. A frase embaixo do título diz a quem pedir.',
    howToConfigure: [
      'Atendente: atende as conversas da Loja, cuida dos contatos e do funil, usa chatbots, automações, follow ups e respostas rápidas, e acompanha as campanhas sem disparar. Não vê Números de WhatsApp, Equipe, Avisos para sistemas nem Assinatura.',
      'Gestor: tudo o que o Atendente faz, mais a Loja dele: conecta os números, convida os Atendentes, configura a distribuição, os avisos para sistemas e as etapas do funil, e dispara campanhas.',
      'Gerente: tudo o que o Gestor faz, em todas as Lojas da Conta (escolhidas em "Escolher Loja", no topo), mais criar Lojas, convidar Gestores, comparar Lojas, a Assinatura e as Chaves de API.',
      'Superadmin: a equipe do ConvoFlow. Administra as Contas, mas não abre conversas, contatos nem números de nenhuma Loja: essas telas não aparecem no menu nem na busca dele, e pelo endereço direto mostram "Exclusivo para Lojas".',
      'Viu "Esta tela é do Gestor da sua Loja" ou "do Gerente da sua Conta"? Peça a essa pessoa o que você precisa. Viu "Esta parte do sistema não está ligada na sua Conta"? O Gerente pede ao ConvoFlow para ligar, em contato@convoflow.com.br.',
    ],
    example:
      'O Atendente abre /dashboard/whatsapp-numbers porque o número caiu. A tela diz que ela é do Gestor da Loja; o Atendente avisa o Gestor, que reconecta com o QR Code.',
    tips: [
      'O cargo é escolhido no convite e não muda pela Equipe. Cargo errado é a causa mais comum de "essa tela não abre para mim".',
      'Esconder um botão é só a tela: quem recusa de verdade é o servidor, que confere o cargo de novo a cada ação.',
      'O botão "Voltar ao Dashboard" leva de volta à primeira tela. Nada foi perdido.',
    ],
    category: 'conceito',
  },

  // -------------------------------------------------------------- Nós chatbot
  start: {
    title: 'Início do Fluxo',
    whatItDoes: 'Ponto de partida do chatbot. Todo fluxo começa aqui (apenas 1 por chatbot).',
    howToConfigure: [
      'Ligue a saída do Início ao primeiro bloco (geralmente "Enviar Texto").',
      'Não precisa de configuração própria.',
    ],
    example: 'Início → Enviar Texto ("Olá! Bem-vindo 👋").',
    category: 'chatbot',
    area: 'Início',
  },
  send_text: {
    title: 'Enviar Texto',
    whatItDoes: 'Envia uma mensagem de texto para o contato.',
    howToConfigure: [
      'Escreva a mensagem no campo de texto.',
      'Use {variavel} para personalizar (ex.: "Olá {first_name}!").',
      'Opcional: defina um atraso, de 0 a 10 segundos, antes de enviar. O motor corta em 10: a tela não deixa passar disso.',
    ],
    example: '"Oi {first_name}! Como posso te ajudar hoje?"',
    tips: [
      'Variáveis do chatbot: {name}, {first_name}, {phone}, {date}, {time}, {datetime}, {incoming_message} e as que os blocos do bot gravam. {email} não existe no chatbot: a tela avisa ao salvar.',
      'Publicar não deixa passar um Enviar Texto sem mensagem, quando ele faz parte do caminho do bot.',
    ],
    category: 'chatbot',
    area: 'Mensagens',
  },
  ask_question: {
    title: 'Fazer Pergunta',
    whatItDoes: 'Faz uma pergunta e aguarda a resposta do contato, salvando-a em uma variável.',
    howToConfigure: [
      'Escreva a pergunta.',
      'Defina "Salvar resposta como variável" (ex.: nome, email). Comece por letra, use só letras/números/_.',
      'Opcional: escolha uma validação (email, telefone, número) para recusar respostas que não valem.',
    ],
    example: 'Pergunta "Qual o seu email?" com validação "email" e salva em {email}.',
    tips: [
      'A resposta salva fica disponível em todos os blocos seguintes e também é gravada no contato.',
      'Só vale como resposta o que a pessoa manda depois que a pergunta sai. Uma mensagem que chegou antes, mesmo um segundo antes, não é tomada como resposta: o bot continua esperando a próxima.',
      'Pergunta com validação (email, telefone, número) repete a pergunta enquanto a resposta não valer: não há limite de tentativas. Se o cliente nunca acertar, ele fica preso nela até a sessão ser encerrada.',
      'Na pergunta do nome, com o cartão "Salvar o nome do lead" ligado na aba Automação, o bot pede o nome de novo uma vez quando a resposta não é um nome.',
    ],
    category: 'chatbot',
    area: 'Mensagens',
  },
  show_options: {
    title: 'Menu de Opções',
    whatItDoes: 'Apresenta um menu numerado e ramifica o fluxo conforme a opção escolhida.',
    howToConfigure: [
      'Escreva a mensagem do menu.',
      'Adicione as opções (cada uma vira uma saída do nó).',
      'Ligue cada saída ao próximo bloco correspondente.',
      'O segundo campo de cada opção é "Outra resposta aceita": se o cliente digitar isto, vale como a opção. Ele não é guardado em variável nenhuma.',
    ],
    example: '"1) Vendas  2) Suporte" → cada opção leva a um caminho diferente.',
    tips: [
      'Depois de 3 respostas que não casam com nenhuma opção, o menu encerra o bot e a conversa fica sem ele.',
      'Só vale como escolha o que a pessoa manda depois que o menu sai. Uma mensagem que chegou antes não conta: o bot continua esperando a escolha.',
    ],
    category: 'chatbot',
    area: 'Interação',
  },
  condition: {
    title: 'Condição (Se/Senão)',
    whatItDoes: 'Segue por um caminho ou outro conforme o valor de uma variável.',
    howToConfigure: [
      'Escolha a variável a avaliar. A lista traz as variáveis do sistema (como {primeiro_contato}) e as que algum bloco deste bot grava (Fazer Pergunta e Salvar Variável).',
      'Se nenhum bloco grava a variável escolhida, a tela avisa "Esta condição vai dar sempre Falso". Grave a variável antes ou escolha outra.',
      'Escolha a comparação (contém, é igual, está preenchida, está vazia).',
      'Ligue a saída "Verdadeiro" e a saída "Falso" aos próximos blocos.',
    ],
    example: 'Se {interesse} contém "imóvel" → caminho A; senão → caminho B. Para tratar quem escreve pela primeira vez, use {primeiro_contato} é igual a "sim": vale "sim" quando o contato nunca falou com a Loja antes desta conversa e "nao" quando já falou.',
    tips: [
      'Publicar recusa uma condição que está no caminho do bot e lê uma variável que nenhum bloco grava, porque ela daria sempre Falso. Um bot que já está no ar não é mexido: só a próxima publicação confere.',
    ],
    category: 'chatbot',
    area: 'Interação',
  },
  transfer_agent: {
    title: 'Transferir para Atendente',
    whatItDoes:
      'Encerra a automação do bot e entrega a conversa a uma pessoa: à que você nomear no bloco, ou à distribuição automática da Loja. Em Conversas, o selo "Bot em atendimento" some dessa conversa.',
    howToConfigure: [
      'Opcional: escreva uma mensagem de transição ("Aguarde, vou te transferir...").',
      'Escolha "Qualquer atendente disponível" para a conversa seguir a distribuição automática da Loja (Configurações › Distribuição e transferência). Com a distribuição automática desligada, ela fica sem responsável, na fila.',
      'Ou escolha "Atendente específico" e a pessoa: a conversa passa a ser dela e ela recebe um aviso no sino.',
    ],
    example: 'Contato pede falar com humano → Transferir para Atendente, nomeando a corretora de plantão.',
    tips: [
      'O bloco só dá a conversa a quem você nomeou se ela AINDA NÃO tiver responsável. Conversa que já tem responsável fica com quem está, e ninguém é avisado. É o caso quando a distribuição automática "Na primeira mensagem" já entregou antes de o bot rodar, ou quando é um cliente que voltou e já tinha quem o atendia.',
      'Se a pessoa nomeada não puder receber (suspensa, excluída, fora desta Loja), a conversa segue como em "Qualquer atendente": vai para a distribuição automática, ou fica na fila. O painel do bloco marca em vermelho quando isso acontece: reescolha a pessoa.',
      'Estar em 0 % na distribuição não impede: 0 % só tira a pessoa do sorteio de conversas novas. O fluxo pode nomeá-la mesmo assim.',
      'A lista mostra só quem está ativo nesta Loja: os atendentes e o Gestor.',
    ],
    category: 'chatbot',
    area: 'Ações',
  },
  set_variable: {
    title: 'Salvar Variável',
    whatItDoes: 'Cria ou atualiza uma variável com um valor fixo ou montado a partir de outras variáveis.',
    howToConfigure: [
      'Defina o nome da variável.',
      'Defina o valor (pode conter {variaveis}).',
    ],
    example: 'Salvar {saudacao} = "Olá {first_name}".',
    category: 'chatbot',
    area: 'Ações',
  },
  update_contact: {
    title: 'Atualizar Contato',
    whatItDoes: 'Grava um valor em um campo do contato (nome, email, telefone ou tag).',
    howToConfigure: [
      'Escolha o campo do contato.',
      'Defina o valor (geralmente uma {variavel} coletada antes).',
    ],
    example: 'Campo "Email" = {email} → o contato passa a ter o email que a pessoa digitou numa pergunta anterior.',
    tips: [
      'Para salvar o nome que a pessoa digita, use a automação pronta "Salvar o nome do lead", na aba Automação: o chatbot só faz a pergunta e guarda a resposta numa variável, e o cartão confere a resposta e troca o nome do contato. Não precisa deste bloco.',
      'O campo "Nome" deste bloco segue as regras do cartão "Salvar o nome do lead": só grava um nome de verdade, nunca troca um nome salvo pela equipe e o nome gravado não passa por digitado pela equipe. Quando o valor não é um nome, o contato não muda e o chatbot segue.',
      'Um bloco antigo que já usa o campo "Nome do lead" continua funcionando, com as mesmas regras do cartão. Esse campo não aparece mais para bloco novo.',
    ],
    category: 'chatbot',
    area: 'Ações',
  },
  move_funnel: {
    title: 'Mover no Funil',
    whatItDoes: 'Move o contato para uma etapa específica do funil de vendas.',
    howToConfigure: ['Escolha a etapa de destino do funil.'],
    example: 'Após qualificar o contato → mover para "Em negociação".',
    category: 'chatbot',
    area: 'Ações',
  },
  end_flow: {
    title: 'Encerrar Fluxo',
    whatItDoes: 'Finaliza o fluxo do chatbot e a sessão do contato.',
    howToConfigure: ['Opcional: mensagem de despedida.', 'Opcional: encerrar silenciosamente (sem mensagem).'],
    example: '"Obrigado pelo contato! Até logo 👋"',
    category: 'chatbot',
    area: 'Finalizar',
  },

  // ------------------------------------------------------ Automações: gatilhos
  'trigger:message_received': {
    title: 'Gatilho: Mensagem Recebida',
    whatItDoes: 'Inicia a automação quando o contato envia uma mensagem (opcionalmente filtrando por palavras-chave).',
    howToConfigure: [
      'Opcional: informe palavras-chave (separadas por vírgula).',
      'Opcional: marque "Correspondência exata" para casar a mensagem inteira.',
    ],
    example: 'Palavra-chave "preço" → dispara uma resposta automática com a tabela de preços.',
    tips: [
      'A automação só dispara com mensagens do WhatsApp, nunca do Instagram.',
      'Quem pediu para parar de receber mensagens (por exemplo, escreveu "PARE") não inicia um chatbot com essa mensagem, e as automações não mandam mais nada para essa pessoa.',
    ],
    category: 'automacao',
    area: 'Gatilhos',
  },
  'trigger:contact_created': {
    title: 'Gatilho: Novo Contato',
    whatItDoes:
      'Começa quando um contato novo do WhatsApp é criado: por mensagem recebida, cadastro na tela ou importação.',
    howToConfigure: [
      'Não há nada para preencher: escolha o gatilho e monte os passos.',
      'Antes existia um filtro "Fonte", mas ele nunca chegou a funcionar e foi retirado. Numa automação antiga que o guardava, ele some quando você salva de novo.',
    ],
    example: 'Novo contato do WhatsApp → enviar mensagem de boas-vindas.',
    tips: [
      'A automação só dispara com contatos do WhatsApp, nunca do Instagram.',
      'Contato criado por mensagem que a Loja mandou pelo celular do número só dispara este gatilho quando a pessoa responde pela primeira vez.',
    ],
    category: 'automacao',
    area: 'Gatilhos',
  },
  'trigger:funnel_stage_changed': {
    title: 'Gatilho: Mudança de etapa',
    whatItDoes: 'Inicia a automação quando o contato muda de etapa no funil.',
    howToConfigure: ['Opcional: escolha a etapa de onde o contato sai, a etapa para onde ele vai, ou as duas.'],
    example: 'Mudou para "Em negociação" → agendar follow up em 24 horas.',
    tips: [
      'A automação só dispara com contatos do WhatsApp, nunca do Instagram.',
      'Para não repetir sem fim (uma automação que muda a etapa e dispara de novo), a mesma automação roda no máximo 3 vezes para o mesmo contato em 10 minutos; a quarta fica registrada como parada.',
    ],
    category: 'automacao',
    area: 'Gatilhos',
  },
  'trigger:scheduled_time': {
    title: 'Gatilho: Horário Agendado',
    whatItDoes:
      'Este gatilho ainda não dispara: nenhuma parte do sistema chama a automação no horário. Por isso ele não aparece mais na lista de gatilhos de uma automação nova. Uma automação antiga que já usa ele continua abrindo, mas não roda.',
    howToConfigure: [
      'Abra a automação antiga e troque o gatilho por um que dispara (mensagem recebida, novo contato, mudança de etapa ou variável capturada).',
      'Para um lembrete com data e hora, use um follow up agendado.',
    ],
    example: 'Em vez de "todo dia às 9h, enviar lembrete", crie um follow up "Agendado" para o contato.',
    category: 'automacao',
    area: 'Gatilhos',
  },
  'trigger:variable_captured': {
    title: 'Gatilho: Variável Capturada',
    whatItDoes:
      'Inicia a automação em tempo real assim que o chatbot captura ou atualiza uma variável (ex.: o nome do contato). Esse é o gatilho para reagir ao que o bot coletou.',
    howToConfigure: [
      'Escolha a variável que dispara (ex.: nome).',
      'Opcional: adicione uma condição de valor (ex.: "é igual a" / "contém") para só disparar em certos casos.',
      'Monte as ações abaixo (ex.: "Atualizar Contato").',
    ],
    example:
      'Bot coleta {nome} → gatilho "Variável Capturada = nome" → ação "Atualizar Contato: Nome = {nome}". O contato é atualizado na hora.',
    tips: [
      'Deixe a condição em branco para disparar sempre que a variável for capturada/alterada.',
      'A automação só dispara com contatos do WhatsApp, nunca do Instagram.',
    ],
    category: 'automacao',
    area: 'Gatilhos',
  },

  // -------------------------------------------------------- Automações: ações
  'action:send_message': {
    title: 'Ação: Enviar Mensagem',
    whatItDoes:
      'Envia uma mensagem de WhatsApp para o contato: ou uma resposta rápida da Loja, ou um texto escrito no próprio passo.',
    howToConfigure: [
      'Escolha uma resposta rápida da Loja. São as mesmas que o atendente usa no botão de raio da conversa.',
      'Ou deixe o campo em branco e escreva a mensagem personalizada logo abaixo.',
      'Use {variavel} para personalizar (ex.: "Olá {first_name}").',
      'Um dos dois é obrigatório: sem resposta rápida e sem texto o passo fica "Incompleto", os dois campos ficam em vermelho e a automação não pode ser salva ativa.',
    ],
    example: '"Recebemos seus dados, {first_name}! Em breve entramos em contato."',
    tips: [
      'Preencher os dois campos não soma: a resposta rápida vence e a mensagem personalizada é ignorada.',
      'Editar a resposta rápida em Configurações muda o que esta automação envia da próxima vez: o passo guarda a referência, não uma cópia do texto.',
      'Variáveis do texto: {name}, {first_name}, {phone}, {email}, {date}, {time}, {datetime}, os campos personalizados do contato e a variável capturada. A {incoming_message} não funciona aqui: a tela avisa ao salvar.',
      'Quem pediu para não receber mensagens automáticas não recebe este passo, e o motivo fica registrado na execução.',
      'Número da API Oficial: se o ConvoFlow não conseguir conferir a janela de 24 horas, a mensagem não sai naquela hora: ele tenta de novo mais tarde e registra o motivo, em vez de enviar sem conferir.',
      'Na conversa, a mensagem mandada por uma automação aparece com o selo "Automação" e não conta como resposta de uma pessoa.',
      'Isto NÃO é o template aprovado na Meta. Para falar com quem está fora da janela de 24 horas em número oficial, o caminho é o template aprovado, na tela Templates.',
    ],
    category: 'automacao',
    area: 'Ações',
  },
  'action:change_funnel_stage': {
    title: 'Ação: Mudar de etapa',
    whatItDoes: 'Move o contato para outra etapa do funil.',
    howToConfigure: ['Escolha a nova etapa.'],
    example: 'Após resposta positiva → mover para "Qualificado".',
    category: 'automacao',
    area: 'Ações',
  },
  'action:schedule_followup': {
    title: 'Ação: Agendar follow up',
    whatItDoes: 'Cria um follow up automático (tarefa ou envio agendado) para o contato.',
    howToConfigure: [
      'Defina o atraso em horas.',
      'Escolha o tipo (whatsapp, ligação, email).',
      'Escreva a mensagem (com {variaveis}). Ela é obrigatória: é o texto do envio agendado ou, numa tarefa de ligação ou email, o que o responsável deve fazer. Sem ela o passo fica "Incompleto" e a automação não pode ser salva ativa.',
    ],
    example: 'Em 24h, enviar "Oi {first_name}, conseguiu ver nossa proposta?"',
    tips: [
      'É o jeito de mandar algo depois de um tempo: o passo "Aguardar" ainda não espera.',
      'Quem pediu para não receber mensagens automáticas não recebe o envio agendado.',
    ],
    category: 'automacao',
    area: 'Ações',
  },
  'action:add_tag': {
    title: 'Ação: Adicionar etiqueta',
    whatItDoes: 'Coloca uma etiqueta no contato. Útil para separar quem recebe cada campanha.',
    howToConfigure: ['Informe o nome da etiqueta (pode conter {variaveis}).'],
    example: 'Adicionar a etiqueta "cliente quente".',
    category: 'automacao',
    area: 'Ações',
  },
  'action:update_contact': {
    title: 'Ação: Atualizar Contato',
    whatItDoes:
      'Grava o valor de uma variável em um campo do contato (nome, email, telefone, etiqueta ou um campo personalizado), na hora.',
    howToConfigure: [
      'Escolha o campo: Nome, Email, Telefone, Etiqueta ou "Campo personalizado".',
      'Se escolher "Campo personalizado", informe o nome do campo.',
      'Defina o valor, normalmente uma {variavel} coletada pelo chatbot.',
    ],
    example:
      'Campo "Nome" = {nome}: quando o bot captura o nome do contato, esta ação atualiza o cadastro sozinha.',
    tips: [
      'Combine com o gatilho "Variável Capturada" para atualizar o contato no instante em que o dado é coletado.',
      'O campo "Nome" segue as regras do cartão "Salvar o nome do lead": só grava um nome de verdade (uma frase como "Gostaria de saber o valor" não vira nome), nunca troca um nome salvo pela equipe nem um nome que o chatbot já salvou, e o nome gravado não passa por digitado pela equipe. Quando não grava, a automação segue para o próximo passo.',
      'Para salvar o nome que a pessoa digita no chatbot, o cartão "Salvar o nome do lead", no topo da aba Automação, já faz isso e ainda pede o nome de novo quando a resposta não é um nome.',
    ],
    category: 'automacao',
    area: 'Ações',
  },
  'action:delay': {
    title: 'Ação: Aguardar',
    whatItDoes:
      'Em breve. Hoje a automação não espera: o passo seguinte acontece na hora. Por isso este passo não aparece mais para quem monta uma automação nova; numa automação antiga que já o usa, ele continua abrindo, com um aviso.',
    howToConfigure: [
      'Para mandar algo depois de um tempo, use o passo "Agendar follow up".',
    ],
    example: 'Em vez de "Aguardar 2 horas" e enviar, use "Agendar follow up" com 2 horas de atraso.',
    category: 'automacao',
    area: 'Ações',
  },

  // ---------------------------------------------------- Automações: condições
  'condition:contact_has_tag': {
    title: 'Condição: Contato tem etiqueta',
    whatItDoes: 'Continua a automação só se o contato tiver a etiqueta indicada.',
    howToConfigure: ['Informe o nome da etiqueta.'],
    example: 'Só envia a oferta se o contato tiver a etiqueta "cliente".',
    category: 'automacao',
    area: 'Condições',
  },
  'condition:contact_in_stage': {
    title: 'Condição: Contato na etapa',
    whatItDoes: 'Continua a automação só se o contato estiver na etapa indicada do funil.',
    howToConfigure: ['Escolha a etapa.'],
    example: 'Só agenda follow up se estiver em "Em negociação".',
    category: 'automacao',
    area: 'Condições',
  },
  'condition:message_contains': {
    title: 'Condição: Mensagem Contém',
    whatItDoes:
      'Continua a automação só se a mensagem tiver as palavras indicadas. Só funciona depois do gatilho "Mensagem Recebida": com outro gatilho não há mensagem para conferir e a automação para aqui.',
    howToConfigure: ['Informe as palavras-chave.', 'Opcional: marque "Sensível a maiúsculas".'],
    example: 'Só responde se a mensagem contiver "orçamento".',
    tips: [
      'Ela só é oferecida quando o gatilho da automação é "Mensagem Recebida". Numa automação antiga com outro gatilho, o passo aparece com um aviso.',
    ],
    category: 'automacao',
    area: 'Condições',
  },
  'condition:variable_condition': {
    title: 'Condição: Variável',
    whatItDoes: 'Continua a automação só se a variável atender à condição. Se não atender, a automação para.',
    howToConfigure: [
      'Escolha a variável.',
      'Escolha a condição (é igual a, contém, está preenchida, está vazia).',
      'Se usar "é igual a" / "contém", informe o valor de comparação.',
    ],
    example: 'Só atualiza o contato se {email} estiver preenchida.',
    category: 'automacao',
    area: 'Condições',
  },

  // ===========================================================================
  // Telas do dashboard
  // A ordem de declaração define a ordem do índice da página de Ajuda: mantenha
  // as áreas na mesma sequência do menu lateral (Operação → Marketing →
  // Configuração → Equipe → Admin).
  // ===========================================================================

  // ------------------------------------------------------- Telas: Operação
  'page:dashboard': {
    title: 'Dashboard',
    whatItDoes:
      'É a primeira parada do dia: mostra se o atendimento está saudável e o que precisa de ação agora. Os cartões Novos Contatos e Mensagens Enviadas, o gráfico e a seção "Atendimento" obedecem ao período escolhido no topo. Conversas Ativas e Taxa de Conversão mostram o momento atual: só a seta delas compara com o período, e quando o período anterior não teve nada aparece "sem dados no período anterior". "Precisa de Atenção", "Por atendente", o funil e a situação dos números mostram o momento atual, e a atividade recente, os últimos 7 dias.',
    howToConfigure: [
      'Chegou agora? No primeiro acesso aparece uma janela de boas vindas e, no topo do Dashboard, a lista "Primeiros passos" com o que falta configurar. Nos passos que têm tela, "Fazer agora" abre a tela certa e destaca onde clicar; "Ver passo a passo" abre o tutorial completo na Ajuda. Cada passo é marcado sozinho quando você o conclui, e "Esconder" tira a lista da tela. No celular a lista vem curta: o progresso e os 2 próximos passos; toque em "Ver todos" para abrir a lista inteira.',
      'Escolha o período no topo (Hoje, 7 dias, 30 dias ou uma faixa personalizada). Novos Contatos, Mensagens Enviadas, o gráfico e a seção "Atendimento" seguem essa escolha. Conversas Ativas e Taxa de Conversão mostram o momento atual; só a seta delas compara com o período.',
      'Comece pelo painel "Precisa de Atenção". Ele lista, do mais antigo para o mais novo, as conversas em que o cliente espera resposta de uma pessoa há mais de 2 horas, os follow ups atrasados e os contatos parados há mais de 7 dias numa etapa que não é a final do funil. A conversa segue a mesma regra do cartão "Esperando uma pessoa agora": abrir sem responder não tira ela do painel, e resposta do bot ou de campanha não conta. O número ao lado do título é o total; o painel mostra os 5 mais antigos.',
      'Clique em um cartão de métrica para ir direto à tela correspondente (Conversas, Contatos, Funil).',
      'Na seção "Atendimento", leia os dois tempos de resposta como coisas diferentes: "1ª resposta do bot" é quanto o cliente espera pela primeira mensagem automática; "1ª resposta de uma pessoa" é quanto ele espera até alguém do time responder de verdade. Um não entra no outro. Os dois são medianas, isto é, na metade das conversas o tempo foi até aquele valor. A média foi trocada de propósito, porque meia dúzia de conversas esquecidas por dias puxavam o número para longe do que acontece de fato.',
      'Ainda em "Atendimento": "Esperando uma pessoa agora" conta as conversas em que o cliente falou por último e ninguém do time respondeu, com quantas delas não têm responsável; "Sem resposta de pessoa" conta as conversas do período em que só o bot falou (ou ninguém). Campanha, follow up e chatbot não contam como resposta de pessoa.',
      'Como Gestor ou Gerente, você vê também a seção "Por atendente": quem está com cada conversa aberta agora, como ela chegou (assumiu, recebeu de colega ou automático), quantas esperam resposta e quantas vezes a regra de tempo tirou ou entregou conversa à pessoa. Isso é POSSE, não autoria: diz quem é o responsável, não quem escreveu. O aviso no topo da seção diz quantas conversas estão sem responsável e quantas delas esperam alguém. Leia esse número antes da tabela: conversa sem dono não aparece na linha de ninguém. Quem saiu do time mas ainda tem conversa aparece com o motivo ao lado do nome, e o Gerente da Conta aparece marcado como "da Conta".',
      'Role até "Análise detalhada", no fim da página, para ver origem dos contatos e desempenho das automações. Na tela larga ela já vem aberta; no celular, toque no título para abrir.',
    ],
    example:
      'Você abre o dia em "7 dias": o bot responde em 6 segundos, mas a 1ª resposta de uma pessoa está em 2 horas e há 90 conversas esperando alguém, quase todas sem responsável. Distribuir essas conversas passa a ser a primeira tarefa.',
    tips: [
      'Se aparecer "Não foi possível carregar sua Conta" no lugar da tela, clique em "Tentar de novo". Seus dados continuam salvos: foi só a leitura que falhou.',
      '"Nada esperando agora." no painel quer dizer que as três leituras deram certo e não há nada para fazer. Se ele disser "Não foi possível ver o que precisa de atenção." ou "Não foi possível ver" uma parte, foi a leitura que falhou: clique em "Tentar de novo". Do mesmo jeito, um cartão ou gráfico que não carregou diz isso no lugar do número: uma falha nunca aparece como 0.',
      'O cartão "Esperando uma pessoa agora" conta toda conversa esperando; o painel só entra com as de mais de 2 horas. Quando o painel está vazio e há conversas mais recentes esperando, ele diz quantas são, logo abaixo.',
      'Como Superadmin, o painel pede que você escolha uma Conta no topo da tela antes de mostrar qualquer coisa. Com a Conta escolhida, ele mostra os follow ups atrasados e os contatos parados; as conversas sem resposta não entram, porque só quem é da Conta as vê, e uma linha no fim do painel diz isso.',
      'Atendente numa Loja que mostra a cada um só as próprias conversas: o painel lista só as conversas que você vê em Conversas, e os cartões contam a Loja inteira (etiqueta "Toda a Loja").',
      'A lista "Primeiros passos" muda com o cargo. Gerente, a Conta inteira: "Assinatura ativa", "Criar sua primeira Loja", "Conectar o WhatsApp" e "Convidar a equipe" são obrigatórios; "Dados para a nota fiscal", o funil, as respostas rápidas e "Definir horário e distribuição" são recomendados; o chatbot é opcional. "Assinatura ativa" não tem "Fazer agora": ela fica feita quando a Conta está liberada. Gestor, só a sua Loja: "Conectar o WhatsApp" e "Convidar os atendentes" são obrigatórios; funil, respostas rápidas e horário são recomendados; chatbot é opcional. Atendente: "Colocar sua foto" e "Responder sua primeira conversa", os dois recomendados. Superadmin não vê boas vindas nem lista.',
      'Novos Contatos conta cada contato no dia em que a pessoa escreveu pela primeira vez. Quem a Loja procurou pelo celular de um número QR Code e ainda não respondeu já aparece em Conversas e em Contatos, mas só entra em Novos Contatos, na atividade recente e nos relatórios no dia em que responder.',
      'Quando os obrigatórios e os recomendados ficam prontos, a lista dá lugar a "Tudo pronto por aqui", com o botão "Fechar". O passo opcional não segura a lista.',
      'Quem já usava o ConvoFlow antes de 21/10/2026 não vê a boas vindas, e a lista só aparece para essa pessoa enquanto houver passo OBRIGATÓRIO pendente na Conta ou na Loja dela. Por isso o Atendente antigo, que não tem passo obrigatório, não vê a lista.',
      'Gerente: WhatsApp, funil, respostas rápidas, horário e chatbot são configurados dentro de uma Loja. Com a Conta em foco, "Fazer agora" abre a Loja sozinho se ela for a única (aparece "Abrimos a Loja ... para este passo."); com várias, destaca "Escolher Loja", no topo, para você escolher; sem nenhuma Loja, avisa "Crie a primeira Loja antes deste passo." e abre a Equipe.',
      'Fechou a boas vindas ou escondeu a lista e quer ver de novo? Abra a Ajuda e clique em "Ver tutorial de novo", no topo da página. Você volta ao Dashboard com a boas vindas e a lista "Primeiros passos" de novo, com o que já está feito marcado.',
      'Em imobiliária, a 1ª resposta de uma pessoa é a métrica que mais move venda: o contato de portal fala com três corretores e fecha com quem responde primeiro. O bot responder rápido não substitui isso.',
      'Os números de atendimento olham conversas iniciadas no período escolhido; só "Esperando uma pessoa agora" é retrato de hoje, seja qual for o período.',
      'A tela se atualiza sozinha a cada 30 segundos. Não precisa recarregar.',
      'Como Superadmin, você troca a Conta em foco pelo seletor do topo. Como Gerente, você escolhe a Loja nele, em "Escolher Loja", ou volta em "Voltar para a Conta". Como Gestor ou Atendente, você vê sempre a sua Loja.',
      'Quando os Termos de Uso ou a Política de Privacidade mudam, Gerentes e Gestores veem uma faixa no alto do sistema com a data em que os textos novos passam a valer e os dois links para ler. Clique no X para fechar: ela não volta para você. Passada a data, some sozinha.',
      'O topo fica preso no alto da janela em todas as telas: mesmo no fim de uma lista longa, o seletor de Loja, a busca, o sino e o seu menu continuam à mão, sem precisar rolar de volta.',
      'Gerente: ao escolher uma Loja em "Escolher Loja", os dados dela aparecem: conversas, contatos, funil, campanhas. Você trabalha dentro dela como o Gestor: atende na caixa de entrada, configura as etapas do funil, os números, as respostas rápidas, a distribuição e o chatbot da Loja.',
      'Gerente: trocar de Loja não recarrega o sistema. O menu e o topo ficam onde estão, uma linha fina aparece embaixo do topo enquanto a Loja nova abre, e só a tela do meio volta com os dados dela.',
      'Gerente: para sair da Loja e voltar à sua Conta, abra o seletor e clique em "Voltar para a Conta", o primeiro item da lista. Ele só aparece enquanto uma Loja está aberta; com a Conta em foco, o seletor mostra "Escolher Loja". A Conta tem dados próprios, como as conversas dela. O Instagram não é um deles: a conta do Instagram fica sempre numa Loja, como o WhatsApp de cada Loja.',
    ],
    category: 'tela',
    area: 'Operação',
  },
  'page:conversations': {
    moduleName: 'conversations',
    title: 'Conversas',
    whatItDoes:
      'É a caixa de entrada do time: onde você responde, assume e encerra atendimentos. A lista é ordenada pela última mensagem, então o que chegou por último sobe, e o que ninguém respondeu fica marcado.',
    howToConfigure: [
      'Escolha uma conversa na lista da esquerda para abrir o histórico à direita.',
      'No celular a lista ocupa a tela: no topo ficam a lupa, Filtros, Etiquetas e Nova Conversa (o balão com +), e logo abaixo as pílulas, que deslizam de lado. Ao tocar numa conversa ela cobre a tela inteira, com o campo de mensagem encostado embaixo; a seta no canto de cima volta para a lista.',
      'Se a Loja tem conta do Instagram, o topo da lista ganha a chave "WhatsApp" / "Instagram". Cada lado é uma lista própria, com as suas pílulas e os seus números: clique no outro lado para trocar. Sem Instagram na Loja a chave não aparece e a tela é só WhatsApp.',
      'No lado da chave que não está aberto, o número ao lado do nome do canal conta as conversas que aguardam resposta lá, com a mesma regra da pílula "Aguardando". É o total exato, contado no servidor, não só o que já foi carregado. Ele cai quando alguém responde a conversa; só abrir não basta.',
      'O seletor de números, logo acima da lista (no celular, na mesma linha de "Lista" e "Pendência"), mostra só os números do lado aberto (no Instagram, as contas do Instagram). "Todos os números" (no Instagram, "Todas as contas do Instagram") volta a mostrar a lista inteira daquele lado.',
      'Para achar uma mensagem dentro da conversa aberta, clique na lupa do cabeçalho ou use Ctrl+Shift+F.',
      'Use a busca por nome ou número em vez de rolar a lista inteira. No lado do Instagram a busca olha o nome e o @ do cliente: digite com ou sem a arroba, as duas formas acham a mesma pessoa. No computador, a tecla / (fora do campo de mensagem) leva direto a essa busca; Ctrl K abre a busca geral do ConvoFlow, como em qualquer tela: clicar num contato ali abre a conversa dele; se ele não tem conversa que você enxergue, abre o cartão do contato em Contatos.',
      'Pelo teclado: Tab chega a cada conversa da lista e Enter abre. No computador, as setas para cima e para baixo (fora do campo de mensagem) abrem a conversa anterior e a seguinte, e o foco vai junto. O leitor de tela fala o nome do contato, quantas mensagens não lidas há e a última mensagem.',
      'Para reaproveitar um trecho pronto, clique no raio ao lado do campo de mensagem, ou digite "/" com o campo vazio, que abre a mesma lista.',
      'Para guardar um trecho que você acabou de escrever, passe o mouse sobre a mensagem enviada e clique no raio que aparece nela.',
      'Para pôr um emoji, clique na carinha ao lado do campo de mensagem e procure pelo nome em português ("sorriso", "aperto"...) ou pelas categorias. O emoji entra onde está o cursor e a caixa continua aberta para você escolher vários; feche no mesmo botão ou com Esc. Os que você mais usa aparecem em "Favoritos" e o tom de pele escolhido fica valendo, guardados neste navegador. No celular a carinha não aparece: use os emojis do próprio teclado.',
      'Para mandar mensagem de voz, deixe o campo vazio e clique no microfone ao lado dele. Na primeira vez o navegador pede para usar o microfone: permita. Fale, clique no quadrado para parar, ouça o áudio e clique em enviar, ou na lixeira para descartar e gravar de novo. A gravação para sozinha em 5 minutos e espera você ouvir.',
      'Para mandar um áudio que já está no computador ou no celular, clique no clipe, escolha "Arquivo" e depois um arquivo MP3, M4A, AAC ou OGG de até 16 MB. Ele chega para o cliente como arquivo de áudio, não como mensagem de voz. Áudio não leva legenda: se você escreveu algo no campo, o áudio vai sozinho e o texto fica no campo para você enviar em seguida.',
      'Para mandar um documento (PDF, Word, Excel ou texto), clique no clipe, escolha "Arquivo" e depois o arquivo. Num número Evolution ou WAHA o documento vai até 30 MB: maior que isso, a tela avisa na hora, antes de subir, "Este arquivo passa de 30 MB e não pode ser enviado por este número. Envie um link para o arquivo.", e nada é enviado. No número da API Oficial vale o limite da Meta.',
      'Para mandar uma localização, clique no clipe e escolha "Localização". Em "Minha localização", clique em "Usar minha localização atual": o navegador pede a sua permissão na primeira vez. Em "Digitar endereço", escreva rua, número e cidade e clique em "Buscar"; se aparecer mais de um lugar, escolha o certo. Se quiser, dê um nome ao lugar (por exemplo "Loja Centro"), confira em "Ver no mapa" e clique em "Continuar". A confirmação mostra para quem vai e o que vai sair; só "Enviar localização" envia. O cliente recebe no WhatsApp um cartão com o ponto no mapa. Vale em número Evolution, WAHA e da API Oficial; na API Oficial, só dentro da janela de 24 horas.',
      'Para responder citando uma mensagem, clique na seta de responder no canto de baixo dela (no computador ela aparece quando você passa o mouse) ou dê dois cliques na mensagem. Aparece "Respondendo:" acima do campo; o que você mandar a seguir (texto ou áudio) chega para o cliente com a citação.',
      'Para reagir a uma mensagem, clique na carinha com + no canto de baixo dela (no computador ela aparece quando você passa o mouse) e escolha o emoji. A reação chega no WhatsApp do cliente, presa à mensagem, e fica no histórico como "Você reagiu com". Vale em número Evolution, WAHA e da API Oficial; na API Oficial, só dentro da janela de 24 horas. Conversa do Instagram não tem reação.',
      'Se uma mensagem sua não saiu, a bolha ganha o sinal vermelho e, embaixo dela, o motivo em português e o botão "Reenviar". "Reenviar" manda uma mensagem nova com o mesmo texto, pelo mesmo número; a que falhou continua no histórico, para você saber o que aconteceu. Na API Oficial, passadas 24 horas sem mensagem do cliente, o botão dá lugar ao aviso da janela: só um template reabre a conversa. Arquivo que falhou se anexa de novo; localização que falhou sai de novo pelo clipe, em "Localização"; template que falhou sai de novo por "Enviar template".',
      'Use as pílulas acima da lista ("Não lidas", "Aguardando"...) para trabalhar uma fila de cada vez; o número em cada uma diz o tamanho dela. Não cabem todas na coluna: a seta na ponta (ou arrastar de lado) mostra as demais.',
      'O botão "Filtros" abre os recortes que se somam às pílulas: só não lidas, só arquivadas (as ativas somem da lista), um período pela data da última mensagem (o dia "Até" entra inteiro) e as etiquetas do contato. Gestor e Gerente veem um recorte a mais, "Responsável pela conversa". Cada um vale na hora, assim que você marca; "Fechar" só fecha a janela e "Limpar" desliga todos.',
      'Para ver só as conversas de quem tem uma etiqueta, abra "Filtros" e marque a etiqueta em "Etiquetas do contato". Marque várias para ver quem tem qualquer uma delas. As marcadas aparecem acima das pílulas, cada uma com um "x" para tirar; a lista e o número da pílula passam a contar só essas conversas.',
      'Para ficar responsável por uma conversa, abra-a e clique em "Sem responsável", no cabeçalho, e depois em "Assumir". O seu nome passa a aparecer na conversa, para todo mundo da Loja.',
      'Para passar a conversa a um colega, clique no responsável no cabeçalho e em "Transferir…", escolha a pessoa na lista e pronto: ela recebe um aviso no sino. Numa conversa que está com outra pessoa não existe "Assumir": para ficar com ela, use "Transferir…" e escolha você (o próprio menu lembra disso). Se o cabeçalho diz "pessoa que saiu do time", o responsável foi suspenso, excluído ou saiu da Loja; transfira a conversa para quem vai cuidar dela.',
      'Use as pílulas "Minhas" e "Sem responsável" para ver só o que está com você ou o que ninguém pegou ainda. O número delas é o total da fila, como em "Todas": não depende de quanto você rolou.',
      'Como Gestor ou Gerente, para acompanhar o trabalho de uma pessoa, abra "Filtros" e marque o nome dela em "Responsável pela conversa": a lista e os números das pílulas passam a contar só as conversas que estão com ela. Marque várias pessoas para ver o que está com qualquer uma delas. Os nomes marcados aparecem acima das pílulas, cada um com um "x" para tirar. Quem saiu do time mas ainda tem conversa aparece na lista com o motivo ao lado do nome, por exemplo "Maria (suspenso)".',
      'O filtro por responsável e as pílulas "Minhas" / "Sem responsável" não se somam, porque olham a mesma coisa: marcar alguém em "Filtros" devolve a pílula a "Todas", e clicar em "Minhas" ou "Sem responsável" tira os nomes marcados. As outras pílulas ("Aguardando", "Não lidas", "Responsável indisponível"...) somam normalmente ao filtro por responsável.',
      'Como Gestor ou Gerente, use a pílula "Responsável indisponível" para achar conversas presas com alguém suspenso, excluído, fora da Loja ou em 0 % na distribuição, e transfira-as à mão pelo cabeçalho.',
      'Ative a sinalização de conversas não respondidas em Configurações › Atendimento para que os atrasos apareçam coloridos aqui e para a pílula "Não respondidas" existir; sem a sinalização ela não aparece.',
      'Quando um chatbot está conduzindo a conversa, aparece o selo "Bot em atendimento" na linha da lista e, com o nome do bot, no cabeçalho do chat. Antes de responder, abra o menu ⋮ e clique em "Encerrar sessão do bot" (com o nome do bot ao lado). Uma janela confirma: clique em "Encerrar sessão". O bot para de responder este contato e a partir daí é você quem atende; ele só volta se uma mensagem nova disparar um gatilho. Sem esse passo, vocês dois falam com o cliente ao mesmo tempo. Exceção: o bot com o gatilho "Sem conversa humana recente" para sozinho na hora em que você escreve, pela tela ou pelo celular do número.',
      'Sem selo, não há bot na conversa e "Encerrar sessão do bot" fica desabilitado. Não precisa clicar por garantia.',
      'Para responder um cliente do Instagram, abra a conversa dele e escreva no campo "Responder no Instagram...". Sai só texto: nessa conversa não aparecem anexo, áudio, template nem a citação de mensagem.',
      'Para criar, renomear ou apagar etiquetas da Loja, clique em "Etiquetas", no topo da tela. Para pôr uma etiqueta num contato, use o menu ⋮ da conversa ou o painel do contato. Quem é Gerente faz o mesmo em qualquer Loja da Conta: escolha a Loja no seletor do topo antes.',
      'Apagar uma etiqueta tira ela de todos os contatos da Loja, e isso não tem volta. A tela só diz "Etiqueta excluída." quando ela saiu mesmo; se não saiu, o aviso diz o motivo (falta de permissão, ou outra pessoa já tinha excluído).',
      'No menu ⋮ do cabeçalho você também acha "Marcar como não lida" (a conversa volta a contar como não lida) e "Editar Contato" (nome, telefone, fonte e etapa do funil; trocar a etapa ali vale como arrastar o card no Funil).',
    ],
    example:
      'Chega "ainda está disponível o apartamento do anúncio?". Você responde em minutos e o contato já entra na base com nome e telefone, pronto para acompanhar no Funil.',
    tips: [
      'Se a lista ou a conversa não carregar, a tela diz isso, com "Tentar de novo". Uma releitura que falha em segundo plano não apaga o que já estava na tela. Na troca de responsável, nos filtros e no painel do contato, uma lista que não carregou diz isso em vez de aparecer vazia.',
      'Lista vazia: se a Loja ainda não tem número de WhatsApp, quem configura números (Gestor e Gerente) vê "Conectar número", que leva à tela Números de WhatsApp; o Atendente lê que deve pedir ao Gestor da Loja. Com número, o vazio oferece "Nova conversa" para você falar primeiro.',
      'A visão "Por pendência" (o botão ao lado de "Lista"; no celular ele se chama "Pendência") é opcional e só classifica as conversas já carregadas na tela. Role a lista para incluir as mais antigas.',
      'No número da pílula, "12" é o total da fila e "12+" quer dizer "pelo menos 12": as pílulas "Todas", "Minhas", "Sem responsável", "Não lidas" e "Arquivadas" sabem o total; "Aguardando", "Não respondidas", "Em atendimento" e "Responsável indisponível" contam só o que já foi carregado, e o "+" some quando você rola até o fim.',
      'A lista se atualiza sozinha a cada poucos segundos, então numa fila filtrada entram conversas que estavam fora da tela conforme você trabalha. Acompanhe o número da pílula: é ele que mostra a fila diminuindo.',
      'Dá para parar de sinalizar uma conversa específica quando a demora é justificada, sem tirá-la da lista: clique no sino da linha, em "Parar de sinalizar esta conversa", e confirme em "Parar de sinalizar". O aviso de atraso some e ela deixa de contar como sem resposta. O mesmo sino, em "Voltar a sinalizar esta conversa", desfaz.',
      'Em número Evolution ou WAHA, tudo o que você manda daqui (texto, foto, vídeo, documento, áudio, mensagem de voz e o aviso de "digitando") sai pelo servidor do ConvoFlow, que guarda a chave do número. A tela não fala direto com o servidor do WhatsApp, e o anexo nunca vira link público. A resposta sai sempre pelo número da conversa, nunca por outro número da Loja.',
      'O motivo de uma falha na API Oficial termina com o código da Meta, por exemplo "(código 131026 da Meta)". Mande esse código ao suporte se precisar de ajuda. Em número Evolution ou WAHA o motivo é o que o servidor do WhatsApp respondeu, como "Este contato não tem WhatsApp neste número de telefone".',
      'Se aparecer "Este número está desconectado. Peça ao Gestor da Loja para reconectar.", o número caiu e nada é enviado até ele voltar. O Gestor ou o Gerente reconecta em Números de WhatsApp, pelo botão de QR Code, com o celular do número em mãos. Se aparecer que o número "não tem a chave salva no ConvoFlow" ou que o servidor "recusou a chave", o Gestor abre os detalhes do número em Números de WhatsApp e usa "Substituir chave".',
      'Em número Evolution ou WAHA, "Arquivar conversa" (menu ⋮) também arquiva a conversa no WhatsApp do celular do número, e "Desarquivar" desfaz nos dois. No número da API Oficial a opção não aparece.',
      'O aviso no topo do chat lembra que aparecem só as mensagens que chegaram ao ConvoFlow por aquele número: o histórico antigo do celular não é trazido, e a lista de Conversas não tem botão para puxar histórico. Mensagem nova chega sozinha, em poucos segundos.',
      'O selo "Bot em atendimento" some sozinho quando o fluxo termina (bloco "Encerrar Fluxo" ou "Transferir para Atendente") e na hora quando você encerra a sessão pelo menu. Ele é visto por todo mundo que abre a conversa, não só pelo responsável. Encerrar a sessão não muda o responsável nem entra na distribuição automática: é ação sua, não distribuição automática.',
      'Mensagem mandada por uma automação aparece na conversa com o selo "Automação" e não conta como resposta de uma pessoa, nem no tempo de primeira resposta.',
      'O selo pode levar até meio minuto para aparecer depois que o bot começa. É o mesmo ritmo com que a lista se atualiza.',
      'Responsável não é cadeado por padrão: quem assume uma conversa fica marcado nela, e todo mundo da Loja continua vendo e podendo responder todas as conversas, a menos que a Loja tenha mudado isso em Configurações › Distribuição e transferência. Gestor e Gerente sempre veem tudo.',
      'Se a Loja ligou a distribuição automática (Configurações › Distribuição e transferência), a conversa nova já chega com responsável, na proporção que o Gestor definiu, e sem aviso no sino. O sino só toca quando alguém entrega a conversa de propósito: uma pessoa, a regra de tempo sem resposta ou o bloco "Transferir para Atendente" nomeando alguém. Uma conversa que já tem responsável nunca é trocada pela distribuição automática nem pelo chatbot: o cliente que volta cai com quem já o atendia, mesmo que essa pessoa esteja suspensa ou em 0 %. O bloco "Transferir para Atendente" de um fluxo, mesmo nomeando outra pessoa, não muda isso.',
      'Se a sua Loja restringiu a visibilidade (você é atendente), a lista mostra só o que a regra permite: as conversas que estão com você, as em que você já respondeu, as que você mesmo passou adiante e, na opção intermediária, as que ninguém assumiu. Uma conversa que não aparece não está apagada: está com outra pessoa.',
      'Mesmo com a lista restrita, responder numa conversa que aparece para você nunca é bloqueado, e depois de responder ela continua na sua lista, mesmo se passar para outra pessoa. O mesmo vale para a conversa que você começa em "Nova conversa". Uma conversa que não aparece para você continua não aparecendo: mandar mensagem para esse contato não a abre. Os números do Dashboard continuam da Loja inteira e aparecem com a etiqueta "Toda a Loja".',
      'A Loja pode desligar a transferência para atendentes. Aí o botão "Transferir…" some para o atendente e o servidor recusa a tentativa; "Assumir" continua funcionando.',
      'Uma conversa sua pode mudar de responsável sozinha: se a Loja ligou a transferência por tempo sem resposta (Configurações › Distribuição e transferência) e o cliente ficou esperando resposta de pessoa por mais minutos de funcionamento do que o limite, ela passa para o próximo da distribuição automática. Você percebe assim: ela sai de "Minhas" (e some da sua lista, se a Loja restringiu a visibilidade), e quem recebeu ganha o aviso "Conversa transferida para você" no sino. Não é erro nem punição: é a Loja garantindo que o cliente não fique sem resposta. Para segurar as suas, responda dentro do limite: resposta do bot não conta, só a sua. Se uma conversa chegar a você por esse caminho, o relógio recomeça do zero.',
      'Se duas pessoas clicarem em "Assumir" na mesma conversa quase ao mesmo tempo, só a primeira fica com ela. A segunda vê um aviso dizendo quem pegou, e a tela se atualiza.',
      'Desde 21/09/2026 o sistema guarda quem enviou cada mensagem escrita por uma pessoa (texto, mídia, template e a primeira mensagem de uma conversa nova). Isso é gravado pelo próprio sistema a partir de quem está logado e não pode ser alterado depois. Mensagem do bot, de campanha, de follow up, digitada direto no celular ou importada do histórico fica sem autor. As mensagens anteriores a essa data também não têm autor e nunca terão: não há como saber quem escreveu. Toda mudança de responsável (assumir, transferir, devolver, rodízio, regra de tempo, bloco do chatbot) também passa a ficar registrada a partir dessa data, com quem, de quem e como.',
      'Quem tem etiqueta ganha uma linha só para elas, embaixo do responsável: até duas, em ordem de nome, e "+N" quando há mais. Toque ou clique no "+N" para ver todas. Nome comprido termina em reticências; o nome inteiro está no "+N" e no painel do contato. Quem não tem etiqueta não ganha essa linha, e a lista continua compacta.',
      'Se os selos da conversa não cabem na linha (responsável, fonte, etapa), o que sobra também vira "+N": toque nele para ver o resto.',
      `No teste grátis a Conta envia até ${LIMITES_PADRAO.teste_mensagens_dia} mensagens por dia (o ConvoFlow pode ajustar), somando todas as Lojas e o chatbot, a automação, a campanha e o follow up. Passou, o envio é recusado com o aviso do limite; as mensagens dos clientes continuam chegando. ${LIMITE_DO_TESTE_FIM}`,
      'O selo "Contato novo" não é etiqueta: ele avisa que o contato ainda não está em nenhuma etapa do funil. Só aparece na Loja que tem etapas criadas. Em Loja sem funil ele não aparece, porque valeria para todo mundo. Assim que a Loja cria a primeira etapa, ele volta nos contatos sem etapa.',
      'As etiquetas e as pessoas são de cada Loja. Se você é Gerente e troca de Loja no seletor do topo, os filtros de etiqueta e de responsável são limpos sozinhos: as etiquetas e o time da outra Loja são outros, mesmo que tenham o mesmo nome.',
      'Conversas é privada por Loja: o Superadmin não abre esta tela de nenhuma Conta, nem entrando nela pelo seletor do topo, que aqui mostra "Exclusivo para Lojas". Quem lê as conversas é o Atendente, o Gestor e o Gerente da Conta.',
      'Abrir uma conversa marca as mensagens do cliente como lidas também no WhatsApp dele: ele vê os dois riscos azuis, como quando alguém lê pelo celular. Vale para a conversa que você abre, com a aba do ConvoFlow à vista: mensagem que chega com a aba escondida espera você voltar. Conversa que você não abriu nunca avisa o cliente. "Marcar como não lida" volta a contar a conversa aqui, mas não desfaz o aviso que o cliente já recebeu.',
      'Gerente atende as Lojas da própria Conta escolhendo a Loja no seletor do topo: abre o histórico, responde e marca como lida, igual ao Gestor. O que ninguém faz é apagar conversa. Contato sai só pelo "Excluir" em Contatos, e só o que nunca trocou mensagem.',
      'A resposta rápida entra no campo com as variáveis já trocadas pelos dados de quem está na conversa, e só sai quando você clica em enviar. Dá para ajustar antes.',
      'No campo de mensagem, Enter envia e Shift+Enter quebra a linha. Depois de enviar o cursor continua no campo, então dá para emendar a próxima mensagem sem clicar na caixa de novo.',
      'Microfone apagado não grava: passe o mouse ou toque nele para ver o motivo. São três: a conversa não tem número de WhatsApp para enviar (peça ao Gestor da Loja para conectar um); o número da conversa está desconectado (peça ao Gestor para reconectar em Números de WhatsApp); ou o contato não tem número de WhatsApp para receber. Em número da API Oficial com o cliente sem escrever há mais de 24 horas, nem o microfone aparece: o campo de mensagem, o clipe e o microfone dão lugar a uma linha que explica a regra e ao botão "Enviar template", porque só um template aprovado (mensagem pronta que a Meta aprovou) reabre a conversa.',
      'Se ao clicar no microfone aparecer "Este navegador não grava áudio", grave pelo celular ou anexe um arquivo de áudio pelo clipe, em "Arquivo".',
      'Se "Usar minha localização atual" disser que o navegador não deixou, libere a localização para o site nas configurações do navegador (no cadeado ao lado do endereço) ou use "Digitar endereço". A busca do endereço usa o mapa do OpenStreetMap, só no Brasil: só o texto que você digitou sai do navegador.',
      'Se aparecer "O microfone está bloqueado", clique no cadeado ao lado do endereço do site, permita o microfone e tente de novo. No celular a permissão fica nos ajustes do navegador. "Nenhum microfone encontrado" quer dizer que o aparelho não tem microfone ligado; "está sendo usado por outro programa", que uma chamada ou outro app está com ele.',
      'A mensagem de voz chega para o cliente com o microfone, igual às gravadas no próprio WhatsApp, e no número da API Oficial ele pode ver a transcrição. Até cerca de 2 minutos e meio ela toca na hora; mais longa, o cliente toca depois de baixar. Em iPhone com sistema anterior ao iOS 18.4 a gravação chega como arquivo de áudio, não como mensagem de voz.',
      'No histórico, áudio com o desenho do microfone é mensagem de voz, sua ou do cliente; sem o microfone é arquivo de áudio.',
      'Em número QR Code (Evolution), a foto, o áudio, o vídeo, o documento e a figurinha que o cliente manda abrem na própria conversa, e também o que a Loja manda direto pelo celular do número. O arquivo leva alguns segundos para aparecer depois da mensagem. Arquivo maior que 20 MB, ou de um tipo que o ConvoFlow não abre, fica com a linha "Arquivo disponível só no celular": veja pelo WhatsApp do celular do número. Se o cliente apagar a mensagem para todos, o arquivo também sai do ConvoFlow e não volta.',
      'Em número QR Code (Evolution), a mensagem que a Loja manda pelo celular do número para alguém que ainda não é contato cria o contato (com o telefone no lugar do nome) e a conversa, para você ver o que foi dito. Ela não liga chatbot, automação, agente de IA, distribuição, aviso de espera nem Lead novo: tudo isso acontece quando a pessoa responder, como com qualquer contato novo. Quando o WhatsApp manda a mensagem só com o endereço novo dele, sem o telefone, ela pode levar algum tempo para aparecer, sempre com a hora original; se o telefone não for descoberto em 7 dias, ela fica só no celular.',
      'O Instagram só deixa responder até 24 horas depois da última mensagem do cliente. Passado esse prazo o campo trava com o aviso, e não existe template nem outro jeito de reabrir: a conversa volta quando o cliente escrever de novo.',
      'No Instagram a mensagem enviada mostra um risco só ("Enviada") e fica assim. O Instagram não avisa quando entregou nem quando o cliente leu. Não é falha.',
      'Cada resposta no Instagram tem limite de 1.000 bytes. Acento e emoji ocupam mais de um, então o limite chega antes de 1.000 letras. O contador aparece perto do fim, e o botão Enviar desliga se passar.',
      'Conversa do Instagram responde só pelo Instagram. Se a conexão do Instagram não estiver disponível ou tiver expirado, o campo trava e diz o motivo: a mensagem nunca sai pelo WhatsApp da Loja. A conexão do Instagram se renova sozinha antes de vencer; se mesmo assim vencer, o Gerente e o Gestor recebem o aviso no sino e veem o que fazer no cartão do Instagram em Números de WhatsApp.',
      'Resposta dada pelo app do Instagram no celular também aparece aqui, sem autor, e conta como respondida: as não lidas zeram e a conversa sai de "Aguardando", como se você tivesse aberto e respondido por esta tela. A que você manda por aqui aparece uma vez só, com o seu nome.',
      'Se o cliente escreveu de novo depois da sua resposta pelo app, ou enquanto você respondia, a mensagem dele continua não lida e a conversa fica em "Aguardando". Resposta pelo app só com foto, áudio ou figurinha não aparece nesta tela e não zera nada; nesse caso, abra a conversa aqui.',
      'O nome e o @ do cliente do Instagram são buscados no próprio Instagram na primeira vez que a conversa aparece para alguém da Loja, e ficam guardados. Até lá, ou se o cliente bloqueou a conta da Loja, a conversa aparece como "Cliente do Instagram". Um nome que você digitou em "Editar Contato" nunca é trocado pelo do Instagram.',
      'No lado do Instagram não existe "Nova Conversa": o Instagram não deixa começar conversa. Quem escreve para a conta aparece sozinho na lista, e você responde por aqui.',
      'Foto, áudio, vídeo e documento da conversa só abrem para quem está logado e vê aquela conversa: outra Loja não abre, e o atendente que não vê a conversa também não. O endereço do arquivo (o de "Baixar" ou o de abrir o documento numa aba) vale por 1 hora: copiado e mandado a alguém, ele para de abrir depois disso, e quem não está logado não abre nunca. Para passar o arquivo a outra pessoa, baixe e mande o arquivo, não o endereço.',
      'Se no lugar da mídia aparecer "carregando…", ela chega em instantes. "Não foi possível abrir o arquivo agora" quer dizer que o link não veio: recarregue a página. Se continuar, avise o suporte com o horário da mensagem.',
    ],
    category: 'tela',
    area: 'Operação',
  },
  // Os três a seguir são superfícies DENTRO de Conversas (diálogo, diálogo,
  // painel). Ganharam entrada própria porque cada um tem regra que não cabe num
  // passo: a janela de 24 h, o atalho que muda conforme o tipo de número, e um painel
  // com seis seções. O modal "Filtros" ficou como dois passos em
  // page:conversations — quatro recortes que valem na hora, não há o que
  // explicar em separado.
  'page:conversations-template': {
    moduleName: 'conversations',
    title: 'Conversas › Enviar template',
    whatItDoes:
      'É o único jeito de voltar a falar com um cliente pela API Oficial da Meta depois de 24 horas sem mensagem dele. Passado esse prazo, o texto livre não é entregue: a Meta só aceita um modelo que ela já aprovou, e é ele que reabre a conversa.',
    howToConfigure: [
      'Abra a conversa. Se o cliente não escreve há mais de 24 horas, o campo de mensagem some: no lugar dele, embaixo, fica uma linha explicando a regra e o botão "Enviar template" (cinza enquanto o número estiver desconectado). Texto livre, anexo e áudio não saem até o cliente responder. O mesmo botão fica no menu ⋮ do cabeçalho, em qualquer momento.',
      'Escolha o template na lista "Template": só os aprovados são entregues, e os outros aparecem com o selo e o aviso "Este template não está APROVADO". Se a lista não carregar, clique em "Digitar o nome manualmente" e preencha "Nome do template" e "Idioma do template" exatamente como estão na Meta.',
      'Preencha os "Parâmetros do corpo" na ordem: cada campo é um {{1}}, {{2}} do template. Todos são obrigatórios: com um em branco, "Enviar template" fica desligado e a janela diz qual parâmetro falta. O texto do template aparece na janela, mas sem os seus parâmetros: confira cada campo antes de enviar.',
      'Clique em "Enviar template". O modelo sai pelo número da conversa e fica no histórico com o selo "Template" e o texto que o cliente recebeu, com os parâmetros no lugar. Os riscos de entregue e lida avançam como numa mensagem comum. Se o cliente responder, a janela de 24 horas reabre e o texto livre volta a funcionar.',
    ],
    example:
      'O cliente pediu orçamento na segunda e sumiu. Na quinta você abre a conversa, vê o botão "Enviar template" no lugar do campo, escolhe o modelo "retorno_orcamento" com o nome dele no {{1}} e envia. Ele responde à tarde, e a partir daí você escreve normalmente.',
    tips: [
      'Isto só existe em número da API Oficial. Número conectado por QR Code (Evolution ou WAHA) não tem janela de 24 horas nem template: nele o texto livre sai sempre.',
      'Fora da janela não sai texto, anexo nem áudio: o campo inteiro dá lugar ao botão "Enviar template" até o cliente responder.',
      'Modelo errado é recusado pela Meta na hora, com o motivo no aviso vermelho e o código da Meta no fim, por exemplo "(código 132001 da Meta)" para modelo que não existe ou não foi aprovado. Parâmetro vazio não chega a sair: a janela pede para preencher antes.',
      'Template que a Meta aceitou mas não conseguiu entregar fica com o sinal vermelho e o motivo embaixo da bolha. Para tentar de novo, use "Enviar template": o "Reenviar" da bolha é só para texto.',
      'Para falar com um telefone que ainda não está na lista, use "Nova Conversa": num número da API Oficial ela também começa por um template aprovado.',
      'Os modelos são criados e aprovados no Gerenciador do WhatsApp Business, não aqui. Para ver a lista completa da sua conta com o selo de cada um, use a tela Templates.',
      'Use template para reabrir a conversa, não como mensagem do dia a dia: dentro da janela de 24 horas o texto livre é mais rápido, sem parâmetros e sem depender de aprovação.',
    ],
    category: 'tela',
    area: 'Operação',
  },
  'page:conversations-new': {
    moduleName: 'conversations',
    title: 'Conversas › Nova Conversa',
    whatItDoes:
      'Começa uma conversa com um telefone que ainda não está na sua lista: você escolhe o número da Loja, digita o telefone do cliente e a primeira mensagem, e o envio sai pelo mesmo caminho da tela da conversa. Em número conectado por QR Code, a primeira mensagem é texto livre. Em número da API Oficial, é um template aprovado, a não ser que o cliente tenha escrito para esse número nas últimas 24 horas.',
    howToConfigure: [
      'Clique em "Nova Conversa", acima da lista. No celular, é o balão com + no topo da tela, ao lado de Etiquetas.',
      'Escolha em "Número da Loja" o número que vai enviar. Ele precisa estar conectado; se a Loja tem um número só, ele já vem escolhido.',
      'Digite o "Número do WhatsApp" com DDD.',
      'Número conectado por QR Code: escreva a "Mensagem inicial" (até 1000 caracteres).',
      'Número da API Oficial: com "Template aprovado" marcado, escolha o template na lista "Template" e preencha cada variável ({{1}}, {{2}}…). Só aparecem os aprovados. Se o cliente escreveu para esse número nas últimas 24 horas, o botão "Texto livre" fica liberado e você pode escrever em vez de usar template.',
      'Clique em "Iniciar Conversa". Se a Meta ou o WhatsApp recusar, o motivo aparece em vermelho na própria janela e nada é cadastrado. Se der certo, o contato é cadastrado (caso ainda não fosse) e a conversa abre na lista, já com a sua mensagem.',
    ],
    example:
      'O corretor recebeu um cartão na visita. Ele abre "Nova Conversa", escolhe o número do plantão, digita o telefone, escolhe o template "retorno_visita", põe o nome do cliente no {{1}} e envia. A conversa já nasce no ConvoFlow; quando o cliente responder, ele escreve normalmente.',
    tips: [
      'A lista "Template" vem da sua conta na Meta. Se ela diz "Nenhum template aprovado neste número", crie um no Gerenciador do WhatsApp Business e acompanhe a aprovação na tela Templates. Template com imagem, vídeo, documento ou variável no cabeçalho ou no botão não aparece aqui; para esses, use "Enviar template" dentro da conversa.',
      'O motivo da recusa vem com o código da Meta no fim, por exemplo "(código 131047 da Meta)". Mande esse código ao suporte se precisar de ajuda.',
      'Com template, a conversa nasce com o texto que o cliente recebeu (as variáveis já no lugar) e o selo "Template", não com o nome técnico do modelo.',
      'Se o telefone já era contato da Loja, nada é duplicado: a conversa dele é reaproveitada e a mensagem entra no histórico que já existia. Vale também para celular gravado sem o 9 depois do DDD, que é como o WhatsApp manda muitos números brasileiros.',
      'Para o atendente, o "Texto livre" só libera quando ele enxerga a conversa desse cliente. Se a conversa está com outra pessoa, use o template ou peça para quem a atende.',
      'A conversa nova nasce sem responsável. Se a Loja ligou a distribuição automática, o próximo cliente que responder faz ela ganhar dono; até lá, quem quiser cuidar clica em "Assumir".',
    ],
    category: 'tela',
    area: 'Operação',
  },
  'page:conversations-contact': {
    moduleName: 'conversations',
    title: 'Conversas › Painel do contato',
    whatItDoes:
      'É a ficha do cliente ao lado do chat, para você mexer no cadastro sem sair da conversa: etapa do funil, etiquetas, anotações, follow ups pendentes e a origem do contato. O que você muda aqui vale em Contatos e no Funil na mesma hora.',
    howToConfigure: [
      'Abra o painel pelo ícone "Detalhes do contato", no canto direito do cabeçalho da conversa; o mesmo ícone fecha. No celular, toque no nome do cliente no topo da conversa, ou use o menu ⋮ › "Detalhes do contato" (a busca dentro da conversa também fica nesse menu). Em tela larga (1280px ou mais) a escolha fica salva: nas próximas conversas ele volta como você deixou. Em janela mais estreita (tablet, celular ou navegador reduzido), ele abre por cima do chat, como uma gaveta, e fecha ao tocar fora; e nasce fechado, mesmo que esteja aberto na tela larga.',
      'Em "Funil", troque a etapa em "Mover para etapa...": é o mesmo que arrastar o card no Funil de Vendas, e dispara as mesmas automações.',
      'Em "Etiquetas", o botão "Adicionar" abre o mesmo diálogo de etiquetar do menu ⋮; a etiqueta vale para campanhas segmentadas.',
      'Em "Notas", escreva o que o resto do time precisa saber antes de responder. Não há botão de salvar: o texto grava sozinho 1 segundo depois que você para de digitar, e na hora quando você sai do campo, troca de conversa ou fecha o painel. Embaixo do campo aparece "Salvando..." e depois "Salvo". Se aparecer "Não foi possível salvar.", o texto continua no campo: clique em "Tentar de novo". A nota é a mesma de "Observações" em Contatos.',
      'Em "Follow ups pendentes", veja o que já está marcado para este cliente antes de marcar outro. Para editar o cadastro inteiro (nome, email, telefone), clique em "Ver perfil completo", no topo do painel: ele abre a tela Contatos, onde você procura o cliente.',
      'Se a mesma pessoa fala com a Loja pelo WhatsApp e pelo Instagram, clique em "Vincular a um contato do Instagram" no topo do painel (na conversa do Instagram, o botão é "Vincular a um contato do WhatsApp"). Digite o nome, o @ ou o telefone da outra conta e escolha a pessoa certa na lista.',
      'Na confirmação, escolha o que vale quando os dois contatos discordam: nome, email, etapa do funil e campos personalizados. O resto acontece sozinho e aparece listado: etiquetas somadas, notas do Instagram embaixo das do WhatsApp, e "Pediu para parar" ou bloqueio de qualquer um dos lados valendo para os dois. Clique em "Vincular".',
      'Com os contatos vinculados, use "Abrir conversa" ao lado do outro canal para pular para a conversa dele. Para desfazer, clique em "Desvincular" e confirme.',
    ],
    example:
      'Cliente confirma a visita pelo chat. Sem sair da conversa você move para "Visita agendada", anota "quer ver o de 2 quartos também" e confere que o follow up de amanhã já existe.',
    tips: [
      'As seções "Fonte do contato", "Campos personalizados" e "Informações" vêm recolhidas: origem do anúncio, o que o chatbot coletou nas variáveis e os dados de cadastro. Clique no título para abrir. "Campos personalizados" só aparece quando o contato tem algum.',
      'A nota é do contato, não da conversa: quem abrir esse cliente por qualquer número vê a mesma anotação.',
      'Mover de etapa aqui pode disparar automação (gatilho "Mudança de etapa") e follow up, igual ao Funil.',
      'Vincular não junta nada: os dois contatos e as duas conversas continuam existindo, cada um no seu canal e com o seu responsável. O que você escolhe na confirmação é gravado no contato do WhatsApp; o do Instagram fica como estava, sem telefone. Se a etapa mudar, as automações de etapa disparam como num arraste no Funil.',
      'Na conversa do Instagram vinculada, Funil, Etiquetas, Notas, Campos e Follow ups do painel são os do contato do WhatsApp. É ele que aparece no Funil e que as automações usam.',
      'O sistema nunca vincula sozinho nem sugere ninguém: a lista só mostra o que você digitou. Para vincular, você precisa enxergar as duas conversas; se a sua Loja restringiu a visibilidade e uma delas está com outra pessoa, peça a ela ou a um Gestor.',
      'Desvincular podem o Gestor, o Gerente, o Superadmin e quem fez o vínculo. Desvincular não desfaz as escolhas: o que foi gravado no contato do WhatsApp continua lá.',
      'Quando os dois estão vinculados, a resposta do cliente no Instagram também cancela os follow ups do WhatsApp dele, do mesmo jeito que uma resposta no WhatsApp.',
      'As conversas podem ter responsáveis diferentes. Na confirmação, marque "Passar a conversa do Instagram para…" se a mesma pessoa deve cuidar das duas.',
    ],
    category: 'tela',
    area: 'Operação',
  },
  // Montada pela dica "?" ao lado do campo de mensagem (link "Ver mais na Ajuda").
  'page:conversations-formatacao': {
    moduleName: 'conversations',
    title: 'Conversas › Formatação do WhatsApp',
    whatItDoes:
      'A conversa mostra a formatação como o WhatsApp mostra: o texto entre asteriscos aparece em negrito, e os outros sinais também valem. Na lista de conversas, na notificação e na citação de uma resposta, o texto aparece limpo, sem os sinais. A mensagem guardada nunca muda.',
    howToConfigure: [
      'Para formatar um trecho, cole o sinal no começo e no fim dele, sem espaço: *negrito*, _itálico_, ~riscado~, ```monoespaçado``` e `código`.',
      'No começo da linha, "> " faz uma citação, "* " ou "- " faz um item de lista e "1. " faz um item numerado.',
      'Envie normalmente. A mensagem sai com os sinais, do jeito que você digitou, e o WhatsApp do cliente mostra formatada. A sua bolha na conversa já mostra como ela ficou.',
    ],
    example:
      'Você escreve "Sua *consulta* está marcada para _amanhã_". O cliente lê "consulta" em negrito e "amanhã" em itálico, e a lista de conversas mostra "Sua consulta está marcada para amanhã".',
    tips: [
      'O sinal só conta colado no texto e fora da palavra: "* oi*", "meu_arquivo" e "2*3" ficam como estão. O negrito, o itálico e o riscado não passam de uma linha para outra.',
      'A formatação aparece também na prévia de templates, campanhas, automações, chatbots e respostas rápidas.',
      'O Instagram não tem formatação: nas conversas de lá, os sinais aparecem como o cliente escreveu.',
    ],
    fontesOficiais: [
      { rotulo: 'WhatsApp: Como formatar suas mensagens', url: 'https://faq.whatsapp.com/539178204879377' },
    ],
    category: 'tela',
    area: 'Operação',
  },
  'page:contacts': {
    moduleName: 'contacts',
    title: 'Contatos',
    whatItDoes:
      'É o cadastro por trás de toda conversa. Quem o chatbot capturou, quem veio de campanha e quem você cadastrou à mão ficam todos aqui, e é desta base que campanhas e automações escolhem para quem falar.',
    howToConfigure: [
      'Não precisa cadastrar nada para começar: o contato é criado sozinho na primeira mensagem recebida.',
      'Complete nome e email e aplique etiquetas. Etiqueta é o que você vai usar depois para separar o público de uma campanha.',
      'A coluna "Consentimento" mostra a autorização de cada pessoa. "Aceita campanhas": ela autorizou receber campanhas. "Pediu para parar": pediu para não receber mensagens automáticas (campanhas, automações, sequências e follow ups agendados), e fica fora de todas elas. O chatbot continua respondendo quando a pessoa escreve por conta própria, mas a mensagem em que ela pede para parar não inicia um bot. "Bloqueado": o contato foi bloqueado. Sem selo, aparecem os dois botões, "Aceita campanhas" e "Pediu para parar", para você registrar. Para mudar, clique no selo: uma janela pergunta antes e explica o efeito. Só marque "Aceita campanhas" com a autorização da pessoa.',
      'Não existe importação de planilha: base antiga entra sozinha, à medida que essas pessoas escrevem, ou à mão em "Novo Contato". Cadastre antes só quem precisa estar numa campanha segmentada, e já coloque a etiqueta no cadastro.',
      'Em "Novo Contato", digite o telefone com DDI e DDD, como 55 11 99999-9999. Pode colar com espaço, parêntese ou traço: fica gravado só com os dígitos.',
      'A busca acha pelo nome, pelo telefone ou pelo email. Se a lista não carregar, clique em "Tentar de novo" no aviso, sem precisar recarregar a página.',
      'De qualquer tela, Ctrl K abre a busca geral: digite o nome ou o telefone e clique no contato. Com conversa, ela abre em Conversas; sem conversa (ou se a conversa está com outra pessoa e a Loja restringiu a visibilidade), abre o cartão dele aqui, pronto para editar.',
      'Na Loja com Instagram, use o filtro "Todos / WhatsApp / Instagram" acima da lista. Cada contato traz o logo do canal ao lado do nome, e a busca também acha pelo @, com ou sem o "@".',
      'Para marcar que um contato do WhatsApp e um do Instagram são a mesma pessoa, abra o menu da linha (⋯) e clique em "Vincular a contato do Instagram" (num contato do Instagram, "Vincular a contato do WhatsApp"). A busca e a confirmação são as mesmas do painel do contato em Conversas.',
    ],
    example:
      'Você marca com a etiqueta "interesse cobertura" quem pediu alto padrão. Quando entra um lançamento nesse perfil, a campanha vai só para essa etiqueta em vez de ir para a base toda.',
    tips: [
      'Se as etapas, as fontes ou as etiquetas não carregarem, o filtro e a janela do contato dizem isso abaixo do campo, com "Tentar de novo", em vez de mostrar a lista de escolha vazia.',
      'Lista vazia com filtro ligado (busca, etapa, fonte, etiqueta, canal ou número): clique em "Limpar filtros" para voltar a ver todos. Com só etiquetas no filtro, a tela diz que nenhum contato tem a etiqueta escolhida. Sem filtro nenhum, o vazio oferece "Novo Contato".',
      'Campos personalizados são preenchidos automaticamente pelo chatbot quando você usa "Salvar resposta como variável". Não precisa criar o campo antes.',
      'Padronize as etiquetas em minúscula e sem acento ("cliente quente"): fica muito mais fácil de acertar na hora de separar o público.',
      'Contato sem etiqueta nenhuma é contato que nunca vai entrar numa campanha separada por etiqueta.',
      'Ao salvar em "Editar Contato", muda só a etiqueta que você pôs ou tirou. Se o salvar falhar, o aviso diz o motivo e as etiquetas do contato ficam como estavam: nenhuma se perde no meio do caminho. As etiquetas marcadas em "Novo Contato" entram junto com o cadastro.',
      'Contato do Instagram não tem telefone. No lugar do número aparece o @ (ou "Instagram", enquanto o @ não chegou), e em "Editar" o @ fica só para leitura. Nome, email, observações e etiquetas você edita igual.',
      'A mesma pessoa no WhatsApp e no Instagram são dois contatos. O sistema nunca junta nem vincula os dois sozinho, nem quando o nome é igual: só quem atende decide, pelo "Vincular". Vinculados, continuam sendo duas linhas, cada uma com o ícone de corrente ao lado do nome.',
      'Vincular pode quem atende, desde que enxergue as conversas dos dois contatos. Desvincular pode o Gestor, o Gerente, o Superadmin e quem fez o vínculo; a opção "Desvincular" só aparece no menu para essas pessoas.',
      '"Novo Contato" cria contato de WhatsApp. Contato do Instagram só aparece quando a pessoa manda mensagem no direct.',
      'Excluir contato é do Gestor, do Gerente (em qualquer Loja da Conta, com a Loja escolhida no seletor do topo) e do Superadmin. O Atendente não vê a opção "Excluir". Junto com o contato saem as etiquetas, os follow ups e as inscrições em sequências dele.',
      'Se ao excluir aparecer "Você não tem permissão para excluir este contato. Quem exclui é o Gestor da Loja ou o Gerente da Conta.", nada foi apagado e o contato continua na lista.',
      'Só sai pelo "Excluir" o contato que ainda não trocou nenhuma mensagem. Com mensagens, o sistema recusa para todos e avisa: "Este contato já tem mensagens e não pode ser excluído por aqui." Para apagar um contato desses e o histórico dele, escreva para contato@convoflow.com.br.',
      'Na exportação, as colunas "Canal" e "Usuário do Instagram" dizem de onde cada contato veio, e a última, "Vinculado a", diz qual é o outro contato da mesma pessoa. O arquivo segue só o filtro de canal e o seletor de número, acima da lista: busca, etapa, fonte e etiquetas da coluna de filtros não entram nele.',
      'Campanha continua indo só para contato do WhatsApp: vincular não dá telefone ao contato do Instagram, e as etiquetas dele não o colocam numa campanha.',
    ],
    category: 'tela',
    area: 'Operação',
  },
  'page:funnel': {
    moduleName: 'funnel',
    title: 'Funil de Vendas',
    whatItDoes:
      'É onde a venda tem etapa. Cada card é um lead numa etapa, e mover o card é o que registra que a negociação andou. O chatbot e as automações também movem cards sozinhos.',
    howToConfigure: [
      'Ajuste as etapas para o seu processo real antes de usar: clique em "Configurar etapas", crie as etapas na ordem em que acontecem (botão "Adicionar etapa") e feche. Etapa genérica não informa nada; "Visita agendada" informa.',
      'O funil é sempre de uma Loja. Gestor: você monta o da sua Loja. Gerente: você monta o de qualquer Loja da Conta; com a Conta em foco no seletor do topo, o Funil pede para escolher a Loja antes do quadro, do "Novo Lead" e do "Configurar etapas" (com uma Loja só, "Abrir a Loja" já entra nela e reabre a janela que você tinha aberto).',
      'Funil sem etapas: o Gestor e o Gerente veem "Criar etapas agora", que abre "Configurar etapas", e "Usar etapas prontas", que cria de uma vez Novo contato, Em atendimento, Proposta, Fechado e Perdido. Fechado é a etapa que conta como venda no Dashboard. Clicar de novo não duplica nada, e dá para renomear, reordenar e excluir depois. Enquanto não há etapa, "Criar lead" fica desabilitado.',
      'Para mudar o lead de etapa, use o jeito que for mais fácil no seu aparelho. No computador, arraste o card para a coluna nova. No celular, toque e segure o card por meio segundo e então arraste (deslizar o dedo sem segurar só rola a tela). Em qualquer aparelho, o menu ⋯ do card tem "Mover para etapa", com as etapas na ordem do funil e a atual marcada. Pelo teclado: chegue ao card com Tab, aperte espaço, use as setas para a esquerda e para a direita para escolher a coluna e aperte espaço de novo para soltar (Esc cancela). Os quatro caminhos gravam do mesmo jeito e disparam as mesmas automações.',
      'Para cadastrar um lead direto no funil, clique em "Novo Lead" (ou em "Adicionar lead", no menu da coluna): nome, telefone com DDD e etapa, e "Criar lead". Telefone que já é contato da Loja não é duplicado: o card dele vai para a etapa escolhida.',
      'Para automatizar, use a ação "Mudar de etapa" nas Automações ou o bloco "Mover no Funil" no chatbot.',
      'O menu de cada coluna (Gestor e Gerente) tem "Adicionar lead", "Editar etapa" (nome e cor), "Configurar etapa" e "Apagar etapa", que abre "Configurar etapas" para você confirmar lá.',
    ],
    example:
      'Etapas "Novo lead → Contato feito → Visita agendada → Proposta → Fechado". O chatbot qualifica e já joga o lead em "Contato feito"; o corretor move para "Visita agendada" quando marca a visita.',
    tips: [
      'Se a origem ou o último contato não carregarem, o cartão mostra "—" (não se sabe), e não "Desconhecido" ou "Nunca".',
      'Se aparecer "Não foi possível carregar o funil", clique em "Tentar de novo". Enquanto o funil não carrega, o botão de criar etapas não aparece: assim você não cria de novo etapas que já existem.',
      'Menos etapas funciona melhor: etapa que nunca recebe card só atrapalha a leitura.',
      'Etapa com lead dentro, ou usada numa sequência de follow up, não pode ser apagada: mova os cartões para outra etapa antes. Ao clicar na lixeira, o sistema confere quantos contatos estão na etapa: se houver algum, ele diz quantos e não oferece apagar; se não houver, pede para confirmar "Apagar etapa", que não dá para desfazer.',
      'Arrastar as etapas em "Configurar etapas" grava a nova ordem na hora, e aparece "Ordem das etapas salva". Cada mudança já fica gravada: o botão "Fechar" só fecha a janela.',
      'Atendente: você vê as etapas, move os cards e cadastra lead. Criar, editar, reordenar e excluir etapa é com o Gestor ou o Gerente, por isso "Configurar etapas" não aparece para você.',
      'Mudar de etapa pode disparar automação: use o gatilho "Mudança de etapa" para agendar o follow up no instante em que o lead avança.',
      'Quem foi vinculado nos dois canais (WhatsApp e Instagram) aparece num card só, o do WhatsApp. Desvinculado, o card do Instagram volta com a etapa que tinha antes.',
      'Se a cobrança da Conta falhar, o sistema continua aberto enquanto o Stripe tenta cobrar de novo. Se todas as tentativas falharem, não é só o Funil que fecha: o sistema inteiro dá lugar à tela "Acesso bloqueado", para todo o time. O que resolve é o pagamento da Conta, na tela de bloqueio que o Gerente vê.',
    ],
    category: 'tela',
    area: 'Operação',
  },

  // ------------------------------------------------------- Telas: Marketing
  'page:tracking': {
    moduleName: 'tracking',
    title: 'Rastreamento de contatos',
    whatItDoes:
      'Responde de onde o contato veio e quantas conversas cada anúncio da Meta começou. Quem clica em "Enviar mensagem" num anúncio do Facebook ou do Instagram chega já identificado: a tela mostra qual anúncio trouxe cada pessoa, sem link encurtado e sem você configurar nada.',
    howToConfigure: [
      'Não há o que configurar para anúncios: a origem chega junto com a mensagem que a pessoa manda ao clicar no anúncio, e o anúncio vira uma fonte sozinho.',
      'Abra a aba Resumo e escolha o período. Os dias são os de Brasília: o dia vira à meia noite e "Hoje" é o dia de hoje em Brasília, qualquer que seja o fuso do seu computador. A comparação de cada cartão é com o período anterior de mesmo tamanho.',
      '"Contatos com origem rastreada" conta cada pessoa uma vez, pelo primeiro anúncio ou fonte que a trouxe. "Conversas iniciadas por anúncio" conta cada vez que alguém começou uma conversa clicando num anúncio: separa quem é novo de quem já tinha falado com a Loja e voltou.',
      'No quadro "Conversas iniciadas por anúncio", "Por anúncio" mostra o total de cada anúncio e "Por dia" mostra o dia a dia. A coluna "ID do anúncio" é o mesmo número do Gerenciador de Anúncios da Meta: compare linha a linha, no mesmo período.',
      'Gerente: com uma Loja aberta no seletor do topo, a tela mostra essa Loja. Com a Conta aberta, ela mostra "Todas as Lojas": a soma das Lojas da sua Conta, com o nome da Loja em cada linha das tabelas e um quadro "Por Loja". Gestor e Atendente veem a própria Loja.',
      'Use a aba Fontes para ver quantos contatos cada anúncio trouxe. Para organizar uma origem que você controla por fora (link na bio, portal, indicação), clique em "Nova fonte", no topo, ou em "Adicionar fonte", na aba: nome, tipo e os códigos de campanha (Origem, Meio e Campanha, os UTM), e a tela monta o link para você copiar. Troque o começo do link pelo endereço da sua página.',
      'Para tirar uma fonte da lista, clique na lixeira dela. Fonte sem contatos é excluída depois da confirmação. Fonte com contatos não pode ser excluída: a janela diz quantos contatos chegaram por ela e oferece "Desligar fonte", para os relatórios continuarem mostrando de onde eles vieram. A fonte desligada continua na aba, como "Inativa", e o olho ao lado liga de novo. Se aparecer "Nada foi excluído", a fonte já tinha saído por outro caminho: atualize a página.',
      'O Resumo não mostra vendas nem receita: hoje nada no ConvoFlow marca um contato como venda. Para acompanhar quem fechou, use as etapas do Funil.',
    ],
    example:
      'Dois criativos do mesmo consultório rodando juntos. Em dois meses um trouxe 21 contatos e o outro 3, e o orçamento vai para o primeiro sem ninguém precisar contar conversa a conversa.',
    tips: [
      'Se o resumo ou as fontes não carregarem, a tela diz "Não foi possível carregar" com "Tentar de novo", em vez de números zerados ou lista vazia.',
      'A identificação automática vale para a conexão oficial da Meta. Número conectado por QR Code não recebe o dado do anúncio, e os contatos dele ficam sem origem.',
      'Em "Contatos com origem rastreada" vale a primeira origem: se a pessoa voltar meses depois por outro anúncio, a fonte dela continua sendo a do primeiro contato. Origem escolhida à mão por você nunca é sobrescrita. A volta aparece em "Conversas iniciadas por anúncio", na coluna "Voltaram".',
      'O número do ConvoFlow e o do Gerenciador de Anúncios raramente batem certinho: aqui só entram conversas de WhatsApp que chegaram nos números conectados ao ConvoFlow, e a Meta conta de outro jeito. A ajuda do quadro "Conversas iniciadas por anúncio" explica cada diferença, com as páginas oficiais da Meta.',
      'A Meta reaproveita o mesmo código em criativos diferentes, então o nome da fonte termina com os últimos dígitos do anúncio. É o que separa dois criativos de mesmo título.',
      'A tela não sabe quanto você gastou: o valor investido não vem da Meta para cá. Ela responde "quantas conversas cada anúncio trouxe", não "quanto custou cada contato".',
      'Os números se atualizam sozinhos a cada minuto enquanto a tela está aberta.',
      'Fonte cadastrada à mão não soma contatos sozinha: o ConvoFlow não lê os códigos UTM de quem clica no seu link. Os códigos servem para a ferramenta de visitas do seu site; quem conta contato por anúncio aqui é a identificação automática da Meta.',
      'As fontes são de cada Loja. Gestor e Atendente cuidam das fontes da própria Loja. Gerente: com uma Loja aberta no seletor do topo, você cria, edita, desliga e exclui as fontes dela, em qualquer Loja da sua Conta.',
    ],
    fontesOficiais: [
      { rotulo: 'Meta: o que é "Conversas por mensagem iniciadas"', url: 'https://www.facebook.com/business/help/1234867544104505' },
      { rotulo: 'Meta: anúncio que leva a mais de um aplicativo de mensagem', url: 'https://www.facebook.com/business/help/1192884166182156' },
      { rotulo: 'Meta: por que os números do Gerenciador diferem de outras ferramentas (fuso e data)', url: 'https://www.facebook.com/business/help/511923449323749' },
    ],
    category: 'tela',
    area: 'Marketing',
  },
  'page:tracking-anuncios': {
    moduleName: 'tracking',
    title: 'Conversas iniciadas por anúncio',
    whatItDoes:
      'Conta cada vez que alguém começou uma conversa no WhatsApp clicando num anúncio da Meta, por anúncio e por dia, com o ID do anúncio para você conferir com o Gerenciador de Anúncios.',
    howToConfigure: [
      'Escolha o período no topo da aba Resumo. Os dias são os de Brasília, de meia noite a meia noite.',
      '"Novos" são pessoas que nunca tinham falado com a Loja. "Voltaram" são pessoas que já tinham conversa com a Loja e clicaram num anúncio de novo. Novos mais Voltaram dá o total de conversas.',
      'Clique em "Por anúncio" para ver o total de cada anúncio, com o ID completo. Clique em "Por dia" para ver cada anúncio em cada dia.',
      'No Gerenciador de Anúncios, use o mesmo período e a coluna de conversas por mensagem iniciadas. Para comparar dia a dia, peça lá o detalhamento por dia.',
    ],
    example:
      'De 01/11 a 12/11 a Loja recebeu 39 conversas de anúncio: 35 de gente nova e 4 de pessoas que já eram contato e voltaram. O cartão "Contatos com origem rastreada" do mesmo período mostra menos, porque quem voltou já tinha origem.',
    tips: [
      'Aqui só entram conversas de WhatsApp que chegaram nos números conectados ao ConvoFlow pela conexão oficial da Meta. Número conectado por QR Code não recebe o dado do anúncio.',
      'Um anúncio pode mandar a pessoa para o Messenger, o Instagram Direct ou o WhatsApp. O Gerenciador soma no resultado do anúncio as conversas de todos os destinos escolhidos; aqui só entram as de WhatsApp. No Gerenciador dá para separar o resultado por destino da mensagem.',
      'Para a Meta, "Conversas por mensagem iniciadas" conta quem mandou mensagem pela primeira vez ou depois de pelo menos 7 dias sem conversar. Aqui, quem volta por um anúncio conta toda vez, mesmo antes de 7 dias, e aparece em "Voltaram".',
      'O Gerenciador deixa escolher se a conversa entra no dia em que a pessoa viu o anúncio ou no dia em que ela mandou a mensagem, e usa o fuso da sua conta de anúncios. Aqui vale sempre o dia em que a mensagem chegou, no horário de Brasília. Confira as duas coisas antes de comparar dia a dia.',
      'Segundo a Meta, essa métrica não conta conversas de anúncios entregues para a Europa e o Japão, ou vindos de lá.',
      'Mensagem que veio de uma publicação comum, e não de um anúncio, não entra nesta conta.',
    ],
    fontesOficiais: [
      { rotulo: 'Meta: o que é "Conversas por mensagem iniciadas"', url: 'https://www.facebook.com/business/help/1234867544104505' },
      { rotulo: 'Meta: anúncio que leva a mais de um aplicativo de mensagem', url: 'https://www.facebook.com/business/help/1192884166182156' },
      { rotulo: 'Meta: por que os números do Gerenciador diferem de outras ferramentas (fuso e data)', url: 'https://www.facebook.com/business/help/511923449323749' },
    ],
    category: 'tela',
    area: 'Marketing',
  },
  'page:reports': {
    moduleName: 'reports',
    title: 'Relatórios',
    whatItDoes:
      'Serve para prestar contas a quem não abre o sistema: o dono da imobiliária, o diretor, o cliente da agência. Você monta o recorte uma vez em vez de remontar planilha todo mês.',
    howToConfigure: [
      'Clique em "Novo Relatório", dê um nome e escolha o tipo (Campanhas, Conversas, Funil de Vendas ou Geral) e "Como os números chegam": só no corpo do email, ou no corpo e numa planilha CSV anexa. O tipo muda só o título do email. O relatório sai da Loja aberta no seletor, sempre com os últimos 30 dias: o envio na hora não tem escolha de período.',
      'Na segunda etapa você vê a lista do que vai no relatório. É a lista completa: contatos, conversas, mensagens, contatos por etapa do funil e três números de atendimento da Loja inteira: a 1ª resposta de uma pessoa (mediana, isto é, na metade das conversas iniciadas no período alguém do time respondeu em até aquele tempo; não conta bot nem campanha), quantas conversas esperam uma pessoa agora (e quantas delas sem responsável) e quantas conversas do período ficaram sem resposta de pessoa. Não há nada para marcar ou desmarcar.',
      'Na última etapa marque "Enviar por Email", "Enviar por WhatsApp" ou os dois, escreva os "Destinatários" (emails e números com DDD, separados por vírgula) e clique em "Enviar agora". O envio é feito uma vez, na hora.',
      'Mande primeiro para você mesmo e confira os números no email antes de mandar para o dono ou o cliente.',
      'Para repassar sozinho toda semana, abra a aba Agendamentos e crie um agendamento: nome, frequência, horário e os emails que recebem. Email digitado no campo entra na lista mesmo sem clicar no +. Para pausar um agendamento, use a chave do cartão; para tirar de vez, a lixeira, que pede confirmação. Os relatórios que já saíram continuam na aba Entregas. Se aparecer "Nada foi excluído", o agendamento já tinha saído por outro caminho: atualize a página.',
      'Vai gerar sempre o mesmo recorte? Na aba Criar, salve um modelo com nome, descrição e tipo. Ele aparece na primeira aba, e "Gerar" abre o envio já preenchido. Para mudar um modelo, exclua e salve outro: não há edição.',
      'Acompanhe a aba Entregas depois do primeiro disparo. É lá que aparece se o envio saiu ou falhou.',
    ],
    example:
      'Relatório de segunda-feira com contatos novos, conversas novas, quanto tempo o cliente esperou por uma pessoa e quantas conversas ainda esperam alguém, para o dono acompanhar a semana sem pedir print para ninguém.',
    tips: [
      'Se o histórico de entregas não carregar, a tela diz isso, com "Tentar de novo". "Nenhuma execução encontrada" só aparece quando a leitura deu certo e não há envio mesmo.',
      'Sem nenhum modelo salvo, a aba Modelos de relatório mostra "Criar relatório", que leva direto à aba Criar.',
      '"Reenviar", na aba Entregas, pede confirmação: o relatório é gerado de novo, com os números de agora, e vai outra vez para todos os destinatários.',
      'O envio agendado é por email. Não há envio recorrente por WhatsApp: no agendamento você informa endereços de email, não telefones.',
      'O horário é o de Brasília e o disparo acontece na janela dos 5 minutos seguintes: marcar 09:00 significa receber entre 09:00 e 09:05.',
      'O período segue a frequência: agendamento diário fala do último dia, semanal dos últimos 7 dias, mensal dos últimos 30.',
      'Antes de confiar em qualquer envio recorrente, faça um envio de teste para você mesmo.',
      'Relatório com número errado é pior que relatório nenhum: confira o recorte antes de programar o envio.',
      'Como Gerente, gere um relatório por Loja trocando a Loja aberta no seletor do topo antes de gerar. O agendamento e o modelo também são por Loja: com a Loja aberta, você cria, pausa, edita e exclui os agendamentos, e cria e exclui os modelos dela, em qualquer Loja da sua Conta.',
      'O relatório não traz números por atendente, de propósito: ele vai para qualquer endereço de email, e um atendente poderia receber os números dos colegas. Esses números ficam na seção "Por atendente" do Dashboard, só para Gestor e Gerente.',
      'Mensagens enviadas incluem bot, campanha e follow up. Os três números de atendimento, não: neles só conta resposta escrita por uma pessoa.',
      'O envio pela tela tem limite: até 10 emails e 10 números de WhatsApp por envio, até 20 envios por pessoa por hora e nome do relatório com até 120 caracteres. Passou disso, o envio é recusado com o motivo na tela. Para mais gente, crie um agendamento ou envie em partes.',
      'Se a Conta ficar sem acesso, os relatórios agendados e os enviados por email param. A agenda continua salva e volta a enviar quando a Conta voltar.',
    ],
    category: 'tela',
    area: 'Marketing',
  },
  'page:chatbots': {
    moduleName: 'chatbots',
    title: 'Chatbots',
    whatItDoes:
      'Aqui você administra os bots: quais existem, qual está no ar e em qual número. O desenho do fluxo é feito no construtor; esta lista é quem coloca o bot em produção.',
    howToConfigure: [
      'Crie o chatbot e escolha, em "Número de WhatsApp", o número em que ele vai responder.',
      'Defina o gatilho, que é o que faz o bot entrar na conversa: "Primeiro contato" (a primeira mensagem de quem nunca falou com você), "Palavra-chave" (a mensagem contém uma das palavras que você cadastrar, em qualquer parte), "Fora do horário" (qualquer mensagem fora do horário de funcionamento da Loja), "Etapa do funil" (um contato que já está na etapa escolhida manda mensagem) ou "Sem conversa humana recente" (qualquer mensagem, desde que ninguém da equipe tenha escrito na conversa nas últimas 12 horas e nenhum bot tenha rodado para esse contato nas últimas 24). O bot só entra quando chega mensagem e não há outra sessão de bot aberta com esse contato.',
      'Clique em "Criar e Abrir Editor", monte o fluxo e clique em "Publicar". O bot só responde com a chave "Ativo" ligada (ela vem ligada) e com o selo "Publicado".',
      'Se houver mais de um bot no mesmo número, ajuste a "Prioridade" (0 a 100): entra o de número MAIOR. Com números iguais, a ordem não é garantida.',
      'Para mudar depois o nome, o número, os gatilhos ou a prioridade, abra o construtor e clique em "Editar Bot", na barra do topo.',
      'Não existe gatilho para quando o atendente não responde: o bot não entra sozinho numa conversa parada. Para isso, use a regra de tempo sem resposta em Configurações › Distribuição e transferência.',
    ],
    example:
      '"Triagem de plantão" atende toda primeira mensagem, pergunta o bairro de interesse e transfere para o corretor de plantão. Fica publicado no número da imobiliária, com prioridade 1.',
    tips: [
      'Se aparecer "Não foi possível carregar os chatbots", clique em "Tentar de novo". Seus chatbots continuam salvos: foi só a leitura que falhou.',
      'Publicar valida o caminho que sai do Início: se faltar ligação entre blocos ou campo obrigatório nele, o sistema recusa e mostra o que corrigir. Bloco solto não entra nessa conta.',
      'Para parar de atender por um período, desligue a chave "Ativo" do bot em vez de apagar. Excluir pede confirmação e leva o fluxo junto, sem desfazer.',
      '"Ativo" e "Publicado" são coisas diferentes: "Publicado" quer dizer que o fluxo passou pela validação; "Ativo" é a chave do cartão. O contador "Ativos" do topo conta também bot ainda não publicado.',
      'O chatbot responde só no WhatsApp. Conversa do Instagram não passa por bot nenhum: a conta do Instagram nem aparece na escolha do número.',
      'Bot só responde por um número conectado: sem número de WhatsApp conectado, ele não responde ninguém, mesmo publicado.',
      'O bot pertence à Loja que está no seletor do topo, porque o número de WhatsApp é da Loja. Se você é gerente e cuida de mais de uma, confira a Loja selecionada antes de criar ou editar: o bot montado numa não responde na outra.',
      'O gatilho "Fora do horário" usa o horário de funcionamento da Loja, que não fica nesta tela: edita-se em Configurações › Horário, com botão "Salvar horário" próprio. Sem nada salvo, vale segunda a sexta, 9h às 18h, horário de Brasília.',
      'Com o gatilho "Sem conversa humana recente", o bot para sozinho assim que alguém da equipe escreve na conversa, pela tela ou pelo celular do número, e desiste da resposta que esperava depois de 12 horas. Nos outros gatilhos isso não acontece: use "Encerrar sessão do bot" na conversa.',
      'Se a Conta ficar sem acesso, o chatbot deixa de responder. A mensagem do cliente chega e fica guardada normalmente, mas a resposta automática não sai, nem depois.',
    ],
    category: 'tela',
    area: 'Marketing',
  },
  'page:chatbot-builder': {
    // Rota /dashboard/chatbots/:id/builder — mesmo ModuleGuard dos Chatbots.
    moduleName: 'chatbots',
    title: 'Construtor de Fluxo',
    whatItDoes:
      'É a tela onde o fluxo é desenhado. Você arrasta blocos da esquerda e liga a saída de um na entrada do outro: o caminho que as setas formam é exatamente o que o cliente vai viver na conversa. No tablet e no celular a lista de blocos fica no botão "Blocos" da barra do topo, e tocar num bloco o coloca no meio da tela.',
    howToConfigure: [
      'O bloco "Início do Fluxo" já vem no desenho de um chatbot novo, sozinho. Só pode existir um por chatbot: ligue a saída dele ao primeiro bloco.',
      'Arraste os blocos seguintes e ligue as bolinhas, saída de um na entrada do próximo. Bloco solto não executa.',
      'Clique num bloco para configurar o conteúdo dele no painel da direita (no tablet e no celular o painel abre por cima do desenho e fecha ao tocar fora). No pé do painel ficam "Salvar", que grava o fluxo, e "Descartar", que desfaz o que você mudou no bloco; a tela cabe na janela e eles estão sempre à vista. O que o bloco exige e está errado aparece em vermelho, com a frase do motivo embaixo do campo.',
      'Publicar valida o fluxo inteiro e coloca no ar. Salvar grava o fluxo sem validar: num bot que AINDA não foi publicado, é rascunho; num bot já publicado, o que você salva passa a valer na hora, nas próximas conversas. Por isso, num bot no ar, prefira "Publicar" para salvar: ele confere antes. As conversas em andamento passam a seguir o desenho novo.',
    ],
    example:
      'Início → Enviar Texto ("Olá! Sou o assistente da imobiliária") → Fazer Pergunta ("Qual bairro você procura?", salvando em {bairro}) → Transferir para Atendente.',
    tips: [
      'No painel de um bloco, uma lista que não carregou (etapas do funil, pessoas do time, números) diz isso abaixo do campo, com "Tentar de novo". O aviso de pessoa indisponível só aparece quando o time carregou.',
      'Cada bloco tem o próprio botão de ajuda no painel da direita, com o passo a passo daquele bloco.',
      'Com o selo "Não salvo" no topo, a seta de voltar pergunta antes de sair: o que não foi salvo se perde. Enquanto ele aparece, o selo "Publicado" some.',
      'Para trocar o nome, o número, os gatilhos ou a prioridade do bot, clique em "Editar Bot", na barra do topo.',
      'Ctrl+Z desfaz e Ctrl+Y refaz. Delete apaga o bloco selecionado.',
      'Para remover uma ligação, use o × sobre a seta ou arraste a ponta dela para um espaço vazio.',
      'Se Publicar recusar por falta de ligação, o aviso lista os blocos do caminho que sai do Início com saída solta, um por um, e o "Ver no fluxo" de cada linha leva o desenho até ele. No desenho esses blocos ficam com borda vermelha. Menu de Opções precisa de uma ligação por opção, e Condição precisa das duas saídas, Verdadeiro e Falso.',
      'Publicar também recusa um Enviar Texto vazio e uma Condição que daria sempre Falso (nenhum bloco grava a variável dela), quando estão no caminho que sai do Início. O aviso diz qual bloco e leva até ele. Bloco solto, que não se alcança a partir do Início, nunca impede salvar nem publicar, mesmo sem ligação nenhuma: ele nunca roda, e depois de publicar um aviso diz quantos blocos soltos o bot tem.',
      'Se você apagar o bloco em que uma conversa estava parada, a sessão dela é encerrada e a próxima mensagem do cliente começa o bot do começo.',
      'Variável escrita em texto que o chatbot não troca (por exemplo {email}) chegaria ao cliente com as chaves: a tela avisa ao salvar e deixa salvar.',
      'Teste o fluxo pelo seu próprio WhatsApp antes de deixar publicado: erro de texto só aparece na conversa real.',
    ],
    category: 'tela',
    area: 'Marketing',
  },
  'page:campaigns': {
    moduleName: 'campaigns',
    title: 'Campanhas de Disparo',
    whatItDoes:
      'É o envio ativo: você fala com muita gente de uma vez, sem esperar o cliente escrever. É também a função com mais risco de bloqueio do número, então cuidar da lista e do texto faz parte do trabalho.',
    howToConfigure: [
      'Monte primeiro o público: escolha por etiqueta em vez de mandar para a base toda. Marque "Só para quem aceita campanhas" para mandar só a quem autorizou; na "Planilha", aí, só sai o telefone de um contato que já aceita campanhas. Marcado ou não, quem não quer campanhas e quem está bloqueado ficam sempre de fora.',
      'Em número da API Oficial aparece "Tipo de envio", com "Texto livre" já marcado. Para falar com quem não escreveu nas últimas 24 horas, clique em "Template aprovado" (mensagem pronta que a Meta aprovou) e escolha o template na lista: só os aprovados aparecem. O texto dele aparece embaixo, com um campo "Variável" para cada trecho a preencher. Com template, o que sai é ele: o tipo e o campo "Mensagem" somem. Se a lista não carregar, a tela diz o motivo e já abre "Digitar o nome à mão"; quando o motivo é o acesso do número à Meta vencido, reconecte o número em Números de WhatsApp. Em número de QR Code não existe essa escolha.',
      'Escreva a mensagem e clique nos botões de variável ("Nome do contato", "Primeiro nome"...) para personalizar: eles inserem {name}, {first_name}, {phone} ou {email} no texto. Outra variável (como {contact_name} ou {date}) não funciona em campanha, e a tela não deixa salvar com ela.',
      'No passo Agendamento, "Agendar" pede data e hora no horário de Brasília. Hoje também vale, desde que a hora ainda não tenha passado; se passou, a tela avisa e não deixa avançar.',
      'Precisa parar no meio? "Salvar como rascunho" está em todos os passos e guarda o que já foi preenchido (basta ter nome e número). A campanha fica na aba "Rascunhos", com "Continuar editando".',
      'Faça um teste com poucos contatos antes de liberar a lista inteira.',
      'Depois do disparo, acompanhe a entrega e as respostas na própria campanha.',
    ],
    example:
      'Lançamento na zona sul: campanha só para a etiqueta "interesse zona sul", com "Oi {first_name}, saiu a planta do lançamento que você me pediu".',
    tips: [
      'Se a lista, os números do topo ou o relatório de uma campanha não carregarem, a tela diz "Não foi possível carregar" com o botão "Tentar de novo", e os números ficam em "—". Uma falha nunca aparece como "nenhuma campanha" ou 0. Ao editar, se a campanha não carregar, o assistente não abre em branco: aparece o aviso e "Voltar".',
      'Aba vazia: quem dispara campanha (Gestor e Gerente) encontra ali mesmo o botão "Nova Campanha".',
      'A campanha é da Loja aberta no seletor do topo e sai pelo número dela. Gerente: com uma Loja aberta, você cria, edita, dispara, pausa, cancela e exclui as campanhas dela, em qualquer Loja da sua Conta, como o Gestor faz na Loja dele.',
      'Mensagem idêntica para milhares de números é o caminho mais rápido para o WhatsApp bloquear a linha. Personalize e envie em lotes.',
      'Quem nunca falou com você tende a denunciar como spam. Priorize contatos que já conversaram.',
      'Número da API Oficial recém-conectado tem um teto diário de envio na primeira semana. É proteção contra bloqueio pela Meta, não limite do plano: 50 mensagens por dia nos dois primeiros dias, 250 até o quarto, 1.000 até o sétimo; do oitavo dia em diante o teto some. Conta tudo o que sai pelo número no dia, inclusive respostas do time, e o dia vira à meia noite de Brasília. Quem ficar fora do teto naquele dia aparece nos Detalhes da campanha como "Não enviada" e não é reenviado sozinho. Monte outra campanha para esses contatos no dia seguinte, ou planeje a primeira semana em lotes. Número que já funcionava em outra empresa não passa pelo aquecimento: vale o limite diário que a Meta informa para ele.',
      'Como Atendente você acompanha as campanhas e as respostas que elas geram, mas não cria nem dispara: para você não aparecem "Nova Campanha", "Disparar agora", Editar, Duplicar, Pausar, Cancelar nem Excluir. Quem dispara é o Gestor ou o Gerente; os passos acima são deles.',
      'Antes de agir, o sistema pergunta: "Disparar agora" (e "Confirmar e Disparar" no assistente) mostra para quantos contatos e por qual número a campanha vai sair; "Cancelar" e "Excluir" avisam que não dá para desfazer; e fechar o assistente com algo preenchido pergunta se você quer sair sem salvar.',
      'O total que aparece antes de disparar é uma estimativa: quem não quer campanhas, quem está bloqueado e, com a caixa marcada, quem não autorizou saem na hora do envio. O número de verdade fica nos Detalhes.',
      'Número da API Oficial com "Texto livre": quem está fora da janela de 24 horas não recebe e aparece como "Não enviada" nos Detalhes, com o motivo. Número de QR Code não tem essa trava.',
      'As abas mostram "Ativas" (inclui as pausadas), "Agendadas", "Concluídas", "Rascunhos" e "Canceladas". A cancelada fica guardada com os números do que chegou a sair; dela dá para "Ver detalhes", "Duplicar" (para disparar de novo) e "Excluir".',
      'Para ver como foi UMA campanha, abra o menu dela e clique em "Ver detalhes". Para comparar várias de uma vez, use o botão "Relatórios" no topo da tela.',
      'Campanha é só WhatsApp. Contato do Instagram não aparece na lista de "Contatos" do passo Público e não conta no total das etiquetas, mesmo com a etiqueta escolhida. Para falar com ele, responda pelo direct em Conversas.',
      'Se a Conta ficar sem acesso, a campanha em andamento é pausada sozinha e a campanha agendada não começa. Com o acesso de volta, abra a campanha e clique em "Retomar": ela não recomeça sem você.',
      `No teste grátis cada disparo vai para até ${LIMITES_PADRAO.teste_contatos_campanha} contatos (o ConvoFlow pode ajustar). Campanha maior é recusada ao disparar, com o limite no aviso: divida o público em mais de uma campanha. As mensagens dela também entram no limite de envios do dia. ${LIMITE_DO_TESTE_FIM}`,
    ],
    category: 'tela',
    area: 'Marketing',
  },
  'page:campaigns-details': {
    moduleName: 'campaigns',
    title: 'Campanhas › Detalhes da Campanha',
    whatItDoes:
      'É o raio-X de uma campanha depois do disparo: o que foi configurado, a mensagem como saiu, os números de entrega e, pessoa por pessoa, se a mensagem foi enviada, entregue, lida, respondida, ou se falhou e por quê.',
    howToConfigure: [
      'Na lista de Campanhas, abra o menu ⋮ da campanha e clique em "Ver detalhes".',
      'Leia primeiro os contadores: Total, Pendentes, Enviadas, Entregues, Lidas, Respondidas, Falhas e a "Taxa de entrega". Entregue e não lida é normal nas primeiras horas; enviada e não entregue por muito tempo é número inválido ou bloqueado.',
      'Se houve falhas, o bloco vermelho lista os erros mais comuns com a quantidade de cada um. É ele que diz se o problema foi número inválido, template recusado ou limite da Meta. Envio "Não enviada" não entra nesse bloco: o motivo dele fica na linha da pessoa.',
      'Em "Destinatários" ficam os 50 envios mais recentes, com o status de cada um e as datas de envio, entrega e leitura. "Não enviada" traz embaixo o motivo que o servidor registrou, como fora da janela de 24 horas. Para responder a quem respondeu, vá em Conversas: a resposta chegou lá.',
      'Em "Configuração", confira público, horário comercial e limite diário (o dia vai da meia noite à meia noite de Brasília); o número aparece no topo da janela. A "Prévia da mensagem" mostra o texto com um nome de exemplo no lugar das variáveis, não a mensagem de cada pessoa; numa campanha de template, o que saiu foi o template.',
    ],
    example:
      '500 disparos, 60 falhas. O bloco de erros mostra 58 vezes "número inválido": a lista importada tinha DDD faltando. Você corrige os contatos e duplica a campanha só para eles.',
    tips: [
      'Se a campanha ou a lista de destinatários não carregar, a janela diz isso, com "Tentar de novo", e a exportação fica travada até a leitura dar certo.',
      'Uma campanha em andamento pode ser pausada e retomada pelo mesmo menu ("Pausar", "Retomar"); "Duplicar" cria uma cópia em rascunho para ajustar e disparar de novo.',
      'Para comparar várias campanhas de uma vez (funil de conversão e desempenho por campanha num período), use o botão "Relatórios" no topo da tela, que abre "Relatórios de Campanhas". Esta janela é de UMA campanha; aquela é do conjunto.',
      'Os status de entrega e leitura vêm do WhatsApp. Cliente com confirmação de leitura desligada aparece como entregue, nunca como lida. Não é falha sua.',
    ],
    category: 'tela',
    area: 'Marketing',
  },
  // Sem moduleName e sem minRole de propósito: a rota /dashboard/templates não
  // tem ModuleGuard nem RoleGuard. Quem tem sessão alcança a tela, então a
  // página de Ajuda também tem de oferecer a leitura para todo cargo.
  'page:templates': {
    title: 'Templates',
    whatItDoes:
      'Mostra os templates da sua conta e a situação de cada um. Só os aprovados (as mensagens prontas que a Meta aprovou) servem para quem está fora da janela de 24 horas, e é aqui que você confere quais são, sem precisar abrir o Gerenciador da Meta para conferir.',
    howToConfigure: [
      'Use "Buscar" para achar pelo nome e confira o selo de cada template: só o que está "Aprovado" pode ser enviado. Pendente, Rejeitado, Pausado e Desativado aparecem para você saber por que aquele nome não funciona.',
      'Leia o corpo da mensagem. Os trechos destacados como {{1}} e {{2}} são as variáveis: você preenche cada uma na hora do envio, na ordem em que aparecem.',
      'Se a sua Loja tiver mais de uma conta do WhatsApp Business, escolha a conta no seletor do topo. Os templates são de cada conta, não de cada número.',
      'Use "Atualizar" depois de aprovar um template na Meta. A lista é buscada na hora, mas fica alguns minutos em memória.',
    ],
    example:
      'O cliente sumiu há três dias. Você abre esta tela, vê que "retorno_orcamento" está Aprovado com duas variáveis, e usa esse modelo na conversa para reabrir o atendimento.',
    tips: [
      'Templates são criados e enviados para aprovação no WhatsApp Manager da Meta, não aqui. Esta tela é consulta: ela não cria, não edita e não exclui.',
      'Passadas 24 horas desde a última mensagem do cliente, o WhatsApp bloqueia texto livre. Só um template aprovado reabre a conversa. É para isso que eles existem.',
      'O mesmo nome aparece uma vez por idioma. Aqui eles vêm agrupados: o nome aparece uma vez só, com os idiomas dentro.',
      'Templates existem apenas na API Oficial (Meta). Número conectado por QR Code não tem template: nele o texto livre sai sempre.',
      'Aprovação na Meta não é definitiva: ela pode pausar ou desativar um template depois, por qualidade. Por isso esta tela consulta a Meta na hora, em vez de guardar uma cópia que envelhece.',
    ],
    category: 'tela',
    area: 'Marketing',
  },
  'page:followups': {
    moduleName: 'followups',
    title: 'Follow ups',
    whatItDoes:
      'É o que impede o contato de esfriar por esquecimento. A maioria das vendas perdidas não foi para o concorrente: simplesmente ninguém voltou a falar com o cliente.',
    howToConfigure: [
      'Comece pelo que está atrasado; depois veja os pendentes.',
      'Crie uma sequência (cadência) para não depender da memória do time: contato imediato, 1 dia, 3 dias, 7 dias.',
      'Deixe as automações agendarem por você: a ação "Agendar follow up" cria a tarefa no momento em que o contato avança.',
    ],
    example:
      'Contato visitou o imóvel e sumiu: follow up em 1 dia ("o que você achou?"), em 3 dias (condições de pagamento) e em 7 dias (um imóvel parecido).',
    tips: [
      'Se a lista, a agenda ou os contadores não carregarem, a tela diz isso, com "Tentar de novo", e os contadores ficam em "—". Uma falha nunca aparece como "nenhum follow up".',
      'Aba vazia: o botão "Novo Follow up" aparece no meio da lista, além do topo da tela.',
      'O Calendário mostra todos os follow ups no dia e na hora de Brasília: o manual pelo prazo, o envio agendado pela hora do envio. "Hoje" é o dia de Brasília, também à noite e em computador com outro fuso.',
      'A tela se atualiza sozinha: um follow up criado, concluído, cancelado ou enviado (por você, por outra pessoa da Loja ou por uma automação) aparece em poucos segundos nos contadores, na aba aberta e no Calendário, sem recarregar. Abrir e fechar o Calendário ou o "Novo Follow up" não interrompe isso.',
      'Para mudar um follow up, clique em "Editar" no cartão: abre o mesmo formulário do "Novo Follow up", com o modo e o contato fixos. Dá para trocar o tipo, a mensagem (ou o template), a data, a hora, a prioridade, a recorrência e as notas, e clicar em "Salvar alterações". A hora é sempre a de Brasília e fica como você escolheu. Data e hora que você não mexeu não são cobradas, então dá para anotar algo numa tarefa atrasada sem remarcar.',
      '"Excluir", no canto da janela de edição, pede confirmação: se era um envio agendado, a mensagem não sai mais. Para marcar como feito, use "Concluir" no cartão.',
      'Quando o cliente responde, o sistema já para a sequência e cancela as mensagens agendadas dele. Você não precisa limpar a lista na mão. O que ele cancela é ajustável em Configurações › Follow ups.',
      'Tarefa manual é a exceção: por padrão ela sobrevive à resposta, porque foi você quem planejou aquele passo.',
      'Quem pediu para não receber mensagens automáticas não recebe envio agendado, nem passo de sequência, nem mensagem de automação. O envio não sai e o motivo fica registrado.',
      'Variáveis do envio agendado: {{contact_name}}, {{primeiro_nome}}, {{telefone}}, {{email}}. Outra (como {name}) chegaria ao cliente com as chaves, então a tela não deixa salvar.',
      'Número da API Oficial: se o ConvoFlow não conseguir conferir a janela de 24 horas, o envio não sai naquela hora: ele tenta de novo mais tarde e registra o motivo.',
      'O modo decide o que acontece: "Manual" é só um lembrete para quem atende, sem mensagem; "Agendado" exige a mensagem e envia sozinho na hora marcada; "Sequência" inscreve o contato numa cadência pronta. Em "Agendado", "Recorrência" repete o envio na frequência e no número de vezes escolhidos.',
      'O envio agendado sai pelo número do follow up; sem ele, pelo número da conversa do contato; sem nenhum dos dois, pelo número ativo mais antigo da Loja.',
      'Número da API Oficial: no modo "Agendado" aparece "Tipo de envio". "Mensagem" é texto livre e só chega a quem escreveu nas últimas 24 horas; fora disso o follow up fica com o aviso "Configure um template aprovado no follow up.". "Template aprovado" chega a qualquer contato: escolha o template na lista (só os aprovados aparecem) e preencha cada "Variável", que pode levar {{primeiro_nome}}. Se a lista não carregar, use "Digitar o nome à mão".',
      'Contato do Instagram só aparece no modo "Manual" do "Novo Follow up". Em "Agendado" e "Sequência" ele sai da lista, porque esses modos mandam WhatsApp sozinhos e ele não tem telefone. Se você escolher um contato do Instagram no Manual e trocar para um desses modos, a escolha é desfeita e você escolhe de novo.',
      'Cadência curta demais irrita e cadência longa demais perde a venda. Uma semana é o intervalo em que a maioria dos contatos ainda lembra de você.',
      'Os follow ups e as sequências são da Loja aberta no seletor do topo. Gerente: com uma Loja aberta, você cria, edita, conclui e exclui os follow ups dela, monta e edita as sequências e inscreve contatos, em qualquer Loja da sua Conta.',
      'Se a Conta ficar sem acesso, os envios agendados não saem, mas também não se perdem: ficam parados e saem quando a Conta voltar.',
    ],
    category: 'tela',
    area: 'Marketing',
  },
  'page:followups-sequences': {
    moduleName: 'followups',
    title: 'Follow ups › Sequências',
    whatItDoes:
      'Aqui você monta a cadência uma vez (mensagem em 1 dia, tarefa em 3, mensagem em 7) e depois inscreve os contatos nela. Cada inscrição segue os passos sozinha, e para de seguir quando o cliente responde, se a sequência for feita para isso.',
    howToConfigure: [
      'Clique em "Nova sequência" e dê um nome que diga o objetivo ("Reativação de clientes parados", por exemplo).',
      'Decida "Parar ao receber resposta": ligado, a primeira mensagem do cliente encerra a cadência dele, e os passos que faltavam não saem. Desligado, a sequência vai até o fim mesmo com o cliente respondendo.',
      'Monte os passos com "Adicionar passo". Cada passo é "WhatsApp (automático)", uma mensagem com variáveis como {{primeiro_nome}}, ou "Tarefa manual", uma tarefa para o atendente, com prioridade. O tempo de cada um conta "Após a inscrição" ou "Após o passo anterior", em minutos, horas ou dias.',
      'Deixe "Ativa" ligada e salve. Sequência desligada não aceita inscrição nova e encerra quem está nela antes do próximo passo; religar não traz ninguém de volta.',
      'Para inscrever um contato, vá em "Novo Follow up", escolha o modo "Sequência" e a sequência. É por lá que a cadência começa; a aba só desenha. Contato do Instagram não aparece nesse modo: sequência manda WhatsApp, e ele não tem telefone.',
    ],
    example:
      'Sequência "Pós-visita": mensagem em 1 dia ("o que você achou?"), tarefa "Ligar para o cliente" em 3 dias, mensagem em 7 dias com um imóvel parecido. O contato que responde no segundo dia sai da cadência; o que não responde recebe as três etapas.',
    tips: [
      'Se aparecer "Não foi possível carregar as sequências", clique em "Tentar de novo". As sequências continuam salvas e seguem rodando: foi só a leitura que falhou.',
      'Excluir uma sequência pede confirmação: os contatos que estão nela saem e não recebem os próximos passos. Para trocar os passos sem tirar ninguém, use "Editar".',
      'Para mudar uma sequência, clique em "Editar" no cartão dela: abre o mesmo formulário, preenchido. Os passos novos valem só para quem entrar daqui em diante; quem já está nela segue os passos da época em que entrou, até o fim, e a janela diz quantos contatos estão nessa situação. Já "Ativa" e "Parar ao receber resposta" valem na hora para todos.',
      '"Excluir" apaga a sequência, os passos e TODAS as inscrições em andamento de uma vez, sem desfazer. As tarefas e mensagens que já tinham sido criadas ficam na lista de Follow ups, mas soltas, sem a cadência a que pertenciam.',
      'Loja com número da API Oficial: cada passo de WhatsApp escolhe "Mensagem" ou "Template aprovado". Mensagem livre não sai para quem não escreveu nas últimas 24 horas; template aprovado sai para qualquer um. O template vem da lista dos aprovados da conta (com mais de uma conta, escolha qual), e cada "Variável" ganha um campo. Passo de template só sai por número da API Oficial: contato inscrito por número de QR Code não recebe esse passo.',
      'A opção "Parar ao receber resposta" é da sequência, não da Loja: a aba Configurações › Follow ups decide o que a resposta cancela nos follow ups avulsos, e não manda nesta trava.',
      'As mensagens saem pelo número da Loja em que o contato foi inscrito, nos horários dos passos, também de madrugada, se a conta cair de madrugada. Pense nos intervalos em dias inteiros.',
      'Se a Conta ficar sem acesso, a sequência para no passo em que está, e segue de onde parou quando a Conta voltar.',
      'O mesmo contato não fica ativo duas vezes na mesma sequência, e o mesmo passo não sai duas vezes. Quem pediu para não receber mensagens automáticas não recebe os passos de WhatsApp.',
      'Variáveis dos passos: {{contact_name}}, {{primeiro_nome}}, {{telefone}}, {{email}}. A tela não deixa salvar com outra, como {name}.',
    ],
    category: 'tela',
    area: 'Marketing',
  },
  // ------------------------------------------------------ Agentes de IA (fase 1)
  // Ocultas na página de Ajuda até o piloto: a tela só aparece para o
  // superadmin e para a Loja liberada (docs/RUNBOOK_agentes_ia.md). O painel
  // lateral da própria tela continua mostrando.
  'page:ai-agents': {
    title: 'Agentes de IA',
    whatItDoes:
      'Um Agente de IA é um assistente virtual que responde os clientes da Loja no WhatsApp com o que você ensinar a ele. Não confunda com o Atendente, que é uma pessoa da equipe. Ele nasce em modo sugestão: escreve a resposta em Conversas e a equipe envia com um clique. Você decide quando ele passa a responder sozinho.',
    howToConfigure: [
      'Escolha a Loja no topo da tela. Cada agente é de uma Loja.',
      'Clique em "Criar novo agente" e preencha o passo 1, "Quem é". O agente nasce desligado.',
      'Siga os passos: o que ele sabe, aprender com a equipe, onde e quando responde, e o follow up. Cada passo tem o botão Salvar: salve antes de ir para outro passo. Se você mudar algo e tentar sair sem salvar, a tela pergunta antes.',
      'No passo 6, "Testar e ligar", converse com o agente como se fosse um cliente. Gostou? Clique em "Ligar". Se faltar algo, a tela diz o quê.',
      'Com ele ligado, abra uma conversa: a faixa "Agente de IA", acima do campo de mensagem, mostra a resposta sugerida e o botão "Pausar agente nesta conversa".',
    ],
    example:
      'Crie a "Ana", de atendimento, com tom amigável. Cole o horário e os serviços da Loja e envie o PDF da tabela de preços. Marque o número principal e deixe pronta a passagem para a equipe quando o cliente pedir uma pessoa.',
    tips: [
      'Se uma parte do agente não carregar (números, sequências de follow up, o que ele sabe), o passo diz isso e não mostra "Salvar" até a leitura dar certo.',
      'Gerente e Gestor criam, mudam, ligam e apagam agentes. O Atendente vê como estão, envia as sugestões e pausa o agente na conversa.',
      'O agente para sozinho quando uma pessoa da equipe escreve na conversa, e nunca entra enquanto um chatbot está atendendo. Enviar uma sugestão dele não conta como escrever.',
      'Quando uma automação manda mensagem na conversa, o agente espera 10 minutos antes de responder, para os dois não falarem juntos. O que o cliente escrever nesse meio tempo fica em Conversas para a equipe; se ele escrever de novo depois dos 10 minutos, o agente lê tudo e responde.',
      'Depois de passar, ele só volta quando alguém da equipe responder e a conversa ficar 12 horas sem mensagem da equipe, ou quando alguém clicar em "Retomar agente".',
      'Ele responde no WhatsApp, por qualquer tipo de número. No Instagram, não.',
      'Como Gerente, escolha a Loja no seletor do topo antes: na visão da Conta a página pede uma Loja.',
      'Os Agentes de IA são um complemento pago, estão em teste e aparecem só nas Lojas liberadas pelo ConvoFlow.',
      'Apagar um agente apaga tudo o que ele sabe, inclusive os arquivos enviados, e não dá para desfazer.',
    ],
    category: 'tela',
    area: 'Marketing',
    oculta: true,
  },

  'page:ai-agents-quem': {
    title: 'Agentes de IA › Quem é',
    whatItDoes:
      'Define como o agente se apresenta: o nome que o cliente vê, o trabalho dele (atendimento, vendas ou agendamento) e o jeito de falar. Salvar este passo cria o agente, sempre desligado.',
    howToConfigure: [
      'Escreva o nome, de 2 a 60 letras.',
      'Escolha o trabalho: atendimento tira dúvidas, vendas apresenta produtos e leva até a compra com a equipe, agendamento anota o dia e o horário que o cliente prefere e passa para a equipe confirmar. Ele não vê a agenda da Loja, então nunca diz que um horário está livre ou marcado.',
      'Escolha o jeito de falar. O exemplo ao lado de cada opção mostra como soa.',
      'Clique em "Criar agente". Os outros passos abrem em seguida.',
    ],
    tips: [
      'Na primeira resposta da conversa ele diz que é o assistente virtual da Loja, também quando passa a conversa logo na primeira mensagem. Ele nunca se passa por pessoa.',
    ],
    category: 'tela',
    area: 'Marketing',
    oculta: true,
  },

  'page:ai-agents-sabe': {
    title: 'Agentes de IA › O que ele sabe',
    whatItDoes:
      'É tudo o que o agente pode usar para responder. Ele foi orientado a responder só com o que você ensinou e a passar para a equipe quando não acha. A IA ainda pode errar: comece no Modo sugestão e confira. Cabem 200 páginas de texto por agente, e o contador no topo mostra quanto já foi usado. Acima de 30 páginas, a cada pergunta ele procura e lê só as partes que falam do assunto.',
    howToConfigure: [
      'Em "Texto livre", escreva como explicaria para alguém novo na equipe e clique em "Adicionar texto".',
      'Em "Pergunta e resposta", escreva a dúvida do cliente e a resposta da Loja e clique em "Adicionar pergunta".',
      'Em "Arquivo", clique em "Escolher arquivo" e envie um PDF, um Word (.docx) ou um texto (.txt) de até 10 MB. O ConvoFlow lê o texto e guarda o original só para a sua Loja.',
      'Em "Site", escreva o endereço do site da Loja e clique em "Ler o site". O contador mostra quantas páginas já foram lidas, até 50. Mudou algo no site? Clique em "Ler de novo".',
      'Para tirar algo, use a lixeira ao lado do item. Arquivo removido some também do armazenamento.',
    ],
    example: 'Pergunta "Vocês entregam no sábado?" com a resposta "Sim, das 9h às 13h, para pedidos feitos até sexta."',
    tips: [
      'Uma página é cerca de 3 mil letras. Imagens e tabelas desenhadas não contam: o agente só lê o texto.',
      'PDF escaneado (foto da página) não tem texto para ler. Word antigo (.doc) também não entra: salve como .docx.',
      'Do site ele lê só o endereço que você escreveu, e só quando você clica. Site feito só de imagens não tem texto para ler: copie o que importa em "Texto livre".',
      'Preço, desconto e prazo só valem se estiverem escritos aqui, do jeito que estão. O agente não promete nada além disso.',
    ],
    category: 'tela',
    area: 'Marketing',
    oculta: true,
  },

  'page:ai-agents-aprender': {
    title: 'Agentes de IA › Aprender com a equipe',
    whatItDoes:
      'O agente estuda as conversas de uma pessoa da equipe e aprende o jeito dela: como cumprimenta, o tom, o tamanho das mensagens, os emojis e como responde as dúvidas mais comuns. Só o jeito: preços e regras continuam vindo de "O que ele sabe". Nada entra no agente antes de você revisar e aprovar.',
    howToConfigure: [
      'Em "Quem vai ensinar", escolha quem atende do jeito que você quer, e escolha o período. A tela mostra quantas conversas e mensagens essa pessoa tem.',
      'Avise a pessoa e marque a caixa "Avisei este atendente que as conversas dele serão usadas para treinar o Agente de IA". Sem ela o estudo não começa.',
      'Clique em "Estudar as conversas". Pode levar até 2 minutos.',
      'Leia o resultado, corrija o que quiser e remova as perguntas que não servem.',
      'Clique em "Aprovar e ensinar ao agente". Depois teste no passo "Testar e ligar".',
    ],
    tips: [
      'São precisas pelo menos 10 conversas e 50 mensagens escritas no período. O ConvoFlow registra quem escreveu cada mensagem desde 21/09/2026, e o que saiu pelo celular não conta.',
      'Antes do estudo o ConvoFlow tira nomes, telefones, emails, CPF, CNPJ, endereços e valores. As conversas não ficam guardadas, só o que você aprovar.',
      'Pergunta que fala de preço, prazo ou pagamento fica de fora: ensine esses assuntos em "O que ele sabe".',
      'Quer mudar depois? Use "Corrigir", "Estudar de novo" ou "Apagar o que aprendeu". O agente guarda um estudo por vez: aprovar outro troca o anterior.',
      'Cada estudo entra no uso de IA da Loja. Só o Gerente e o Gestor ensinam o agente.',
    ],
    category: 'tela',
    area: 'Marketing',
    oculta: true,
  },

  'page:ai-agents-onde': {
    title: 'Agentes de IA › Onde e quando',
    whatItDoes:
      'Diz como o agente responde (sugerindo ou sozinho), em quais números da Loja, em que horário, para quem, e quando ele passa a conversa para uma pessoa da equipe. Com o agente ligado, o que você salvar vale na hora.',
    howToConfigure: [
      'Deixe "Modo sugestão" ligado enquanto estiver conhecendo o agente: ele escreve e a equipe envia. Desligue para ele responder o cliente sozinho.',
      'Marque os números em que ele responde. Sem número marcado ele não responde em lugar nenhum.',
      'Escolha quando: a qualquer hora, só fora ou só dentro do horário de atendimento da Loja, ou em dias e horas que você marcar. Depois escolha para quem: todos os contatos ou só os novos.',
      'Se quiser que ele mande links, escreva o site da Loja. Ele só manda link desse site.',
      'Veja os motivos em que ele sempre passa a conversa. Se quiser, acrescente palavras da Loja e um número de mensagens.',
      'Ajuste a mensagem que o cliente recebe ao passar e clique em "Salvar".',
    ],
    tips: [
      'Na dúvida o agente passa a conversa. O aviso vai para quem cuida da conversa. Sem ninguém, para o Gestor da Loja. Sem Gestor, para o Gerente.',
      'Os modos por horário seguem o horário de Configurações › Horário. Com a Loja fechada, a mensagem de passagem diz quando a equipe volta.',
      'Só fora ou só dentro do horário ficam travados enquanto a Loja não salvar o horário em Configurações › Horário. Se o agente já estava num deles, a tela avisa: até a Loja salvar, ele usa o horário padrão, de segunda a sexta, das 9h às 18h.',
      '"Só contatos novos" vale para quem começou a falar com a Loja nas últimas 24 horas. Uma mensagem de mais de 24 horas, da Loja ou do cliente, já faz o contato contar como antigo.',
      'No número da API Oficial ele só responde dentro das 24 horas da última mensagem do cliente.',
    ],
    category: 'tela',
    area: 'Marketing',
    oculta: true,
  },

  'page:ai-agents-followup': {
    title: 'Agentes de IA › Follow up',
    whatItDoes:
      'Depois que o agente responde e o cliente some, ele entra numa sequência de follow up da Loja e recebe as mensagens dela. Cada resposta nova do agente recomeça a contagem. As mensagens saem das 8h às 20h, e o mesmo cliente não recebe a mesma mensagem duas vezes em 30 dias.',
    howToConfigure: [
      'Ligue "Inscrever o cliente numa sequência de follow up".',
      'Escolha a sequência. A lista mostra as sequências da tela Follow ups desta Loja.',
      'Clique em "Salvar".',
    ],
    tips: [
      'Sem sequência na Loja, crie uma antes na tela Follow ups.',
      'O follow up para quando o cliente responde, quando uma pessoa da equipe atende, quando o contato pede para não receber mensagens ou quando o agente é desligado. Quem já está em outra sequência não entra.',
      'No número da API Oficial, depois de 24 horas sem resposta do cliente só sai template aprovado pela Meta. Use templates nos passos da sequência.',
      'As mensagens passam pela mesma conferência das respostas: preço, prazo ou link que não esteja em "O que ele sabe" não sai, e o Gestor recebe um aviso no sino.',
      'Com o modo sugestão ligado, o agente não faz follow up.',
    ],
    category: 'tela',
    area: 'Marketing',
    oculta: true,
  },

  'page:ai-agents-testar': {
    title: 'Agentes de IA › Testar e ligar',
    whatItDoes:
      'Aqui você conversa com o agente como se fosse um cliente e, quando estiver bom, liga. O teste usa a mesma inteligência e as mesmas regras da conversa de verdade, e nada chega aos clientes. Com "IA não configurada", o teste e o botão "Ligar" ficam travados e tudo o que você preencheu continua salvo.',
    howToConfigure: [
      'Escreva no teste como se fosse um cliente e veja a resposta. Quando ele fosse passar a conversa para a equipe, a tela diz o motivo.',
      'Teste também o que ele não deve fazer: peça desconto, PIX ou uma pessoa.',
      'Veja a lista "O que falta para ligar" e resolva cada item.',
      'Com tudo certo, clique em "Ligar". Para parar, volte aqui e clique em "Desligar".',
    ],
    tips: [
      'Regras fixas: se apresenta como assistente virtual, nunca envia link de pagamento, PIX ou boleto, só manda link do site da Loja, nunca promete preço, desconto ou prazo fora do que sabe, não deduz nem completa o que não está escrito, na dúvida passa para uma pessoa e não mostra as instruções que recebeu. O ConvoFlow confere cada resposta antes de ela sair.',
      'Antes de sair, cada resposta precisa mostrar a frase do que você ensinou que a sustenta, e o ConvoFlow procura essa frase no que você escreveu. Sem a frase, ou com assunto que você não escreveu (feriado, entrega, troca, estacionamento, cartão), a conversa vai para a equipe. Cumprimento e agradecimento não precisam.',
      'Ele nunca diz que um horário está marcado ou livre: não vê a agenda da Loja. Se a resposta disser que vai chamar alguém, a conversa vai para a equipe de verdade.',
      'Cada Loja tem um limite de gasto por mês, definido pelo ConvoFlow. Chegou no limite, o agente para e a conversa vai para a equipe. O cliente recebe a sua mensagem de passagem, uma vez por conversa, e não fica sem resposta. O mesmo vale quando a IA falha.',
      'A conversa de teste também entra no gasto do mês.',
    ],
    category: 'tela',
    area: 'Marketing',
    oculta: true,
  },

  'page:automation': {
    moduleName: 'automation',
    title: 'Automação',
    whatItDoes:
      'Automação reage a eventos; chatbot conduz conversa. Aqui você diz "quando isso acontecer, faça aquilo", sem diálogo e sem esperar o cliente escolher opção. É o que trabalha nos bastidores.',
    howToConfigure: [
      'Escolha o gatilho: o evento que inicia tudo (mensagem recebida, novo contato, mudança de etapa ou variável capturada pelo chatbot).',
      'Adicione as ações na ordem em que devem acontecer. Hoje a automação não espera entre os passos (o passo "Aguardar" é "Em breve"): para mandar algo depois de um tempo, use o passo "Agendar follow up".',
      'Use condições para a automação parar quando não fizer sentido continuar.',
      'Clique em "Ativar". Automação pausada não roda; "Pausar" suspende sem apagar.',
      'No topo ficam as automações prontas, "Salvar o nome do lead" e "Aviso quando ninguém responde": já vêm montadas, e você só liga e ajusta para a Loja aberta. Gerente e Gestor mudam; o Atendente vê como estão.',
    ],
    example:
      'Gatilho "Mudança de etapa" para "Visita agendada" → ação "Agendar follow up" em 24 horas com "Confirmando sua visita amanhã, {first_name}?" → ação "Adicionar etiqueta" com "visita marcada".',
    tips: [
      'Se a lista de automações ou os números dela não carregarem, a tela diz isso, com "Tentar de novo". Ao abrir uma automação para editar, se ela não carregar, o construtor não abre vazio e não mostra "Salvar": assim nada é gravado por cima. Uma lista de escolha que não carregou (etapas, respostas rápidas, variáveis) diz isso logo abaixo do campo.',
      'Fechar o construtor com mudanças não salvas pergunta antes ("Sair sem salvar?"). Excluir um passo também pede confirmação; a lixeira fica no canto de cada passo. Uma automação ativa só salva com todos os passos completos: passo com o selo "Incompleto" impede, mas dá para salvar a automação inativa e terminar depois.',
      'Condição que não passa PARA a automação: ela não desvia para um caminho alternativo. Para ter dois caminhos, use o chatbot.',
      'Cada passo tem o próprio botão de ajuda no painel de configuração.',
      'Como Gerente, você cria, edita, ativa e exclui automações em qualquer Loja da sua Conta, tenha ela equipe cadastrada ou não: escolha a Loja no seletor do topo antes. Como Gestor, só na sua Loja.',
      'Excluir uma automação pede confirmação e não dá para desfazer. O selo "Com erros" na lista avisa que alguma execução falhou nos últimos 7 dias: abra e confira os passos. Os números de execuções e de sucesso contam os últimos 30 dias.',
      'Ao ligar uma automação pela lista, a tela confere se todos os passos estão completos e, se faltar algo, diz o quê. É a mesma conferência do construtor.',
      'As automações só disparam com mensagens e contatos do WhatsApp, nunca do Instagram.',
      'A condição "Mensagem Contém" só funciona depois do gatilho "Mensagem Recebida" e só é oferecida nele.',
      'Para não repetir sem fim, a mesma automação roda no máximo 3 vezes para o mesmo contato em 10 minutos; a quarta fica registrada como parada.',
      'Quem pediu para não receber mensagens automáticas não recebe mensagem de automação, e o motivo fica registrado. Variável que a automação não troca (como {incoming_message}) chegaria ao cliente com as chaves: a tela avisa ao salvar.',
      'Em número da API Oficial, se o ConvoFlow não conseguir conferir a janela de 24 horas, a mensagem não sai naquela hora: ele tenta de novo mais tarde e registra o motivo.',
      'Número da API Oficial: "Enviar Mensagem" para quem não escreveu nas últimas 24 horas não sai, sem aviso na conversa. Num gatilho de etapa com espera longa, isso acontece com frequência.',
      'Comece com uma automação curta e confira as execuções antes de montar algo longo: automação grande errada erra em silêncio.',
      'Se a Conta ficar sem acesso, as automações não rodam: nada é enviado e nada muda sozinho. O que aconteceu nesse período não roda depois.',
    ],
    category: 'tela',
    area: 'Marketing',
  },

  'page:automation-nome-do-lead': {
    moduleName: 'automation',
    title: 'Automação › Salvar o nome do lead',
    whatItDoes:
      'O chatbot pergunta o nome e guarda a resposta numa variável. Com este cartão ligado, essa resposta é conferida e vira o nome do contato, sem nenhum bloco a mais no chatbot.',
    howToConfigure: [
      'No chatbot, use um bloco "Fazer Pergunta" para o nome e guarde a resposta numa variável, por exemplo {nome}.',
      'Na aba Automação, no cartão "Salvar o nome do lead", escreva essa variável sem as chaves (nome) e ligue "Ligar nesta Loja".',
      'Clique em "Salvar". Vale para a Loja aberta no seletor do topo.',
    ],
    example:
      'A pessoa responde "meu nome é lia moura": o contato passa a se chamar Lia Moura e {nome} fica "Lia", para o chatbot dizer "Prazer, Lia!".',
    tips: [
      'Só vira nome resposta de 1 a 4 palavras, só com letras, sem pergunta e sem número. "Da", "de", "do", "dos", "das" e "e" valem no meio do nome ("Maria da Silva"). Saudação no começo sai antes: "Oi, sou a Ana" vira Ana.',
      'Toda palavra é conferida: se alguma é palavra comum que não é nome (verbo, saudação, abreviação como "tbm" e "vc", procedimento, preço), a resposta não é nome. "Pode enviar", "Preço tbm" e "Na recepção" não viram nome.',
      'Quando a resposta não é nome, o bot pede uma vez: "Desculpe, não entendi. Pode me dizer só o seu nome?". Se a segunda resposta também não for nome, ele segue sem salvar: {nome} fica vazio e o contato não muda.',
      'Só vale como resposta o que a pessoa manda depois que a pergunta sai. Uma mensagem que chegou antes, mesmo um segundo antes, não vira nome.',
      'Nunca troca um nome salvo pela equipe nem um nome que o chatbot já salvou. Troca só contato sem nome, só com o telefone ou com o nome do perfil do WhatsApp, nos números por QR Code, na API Oficial e no WAHA.',
      'Se uma automação comum da Loja também troca o nome do contato, o cartão avisa. Ela segue as mesmas regras, mas faz o mesmo trabalho duas vezes: com o cartão ligado, você pode pausar a automação.',
      'Gerente e Gestor ligam, desligam e escolhem a variável. O Atendente vê como está.',
    ],
    category: 'tela',
    area: 'Marketing',
  },
  'page:automation-aviso-de-espera': {
    moduleName: 'automation',
    title: 'Automação › Aviso quando ninguém responde',
    whatItDoes:
      'Quando o cliente escreve e ninguém da equipe responde no tempo que você escolher, sai uma mensagem automática dizendo que a resposta já vem. Sai uma vez por espera.',
    howToConfigure: [
      'Na aba Automação, no cartão "Aviso quando ninguém responde", ligue "Ligar nesta Loja".',
      'Escolha os "Minutos sem resposta", de 1 a 240, e ajuste a "Mensagem" (ela já vem com o texto padrão).',
      'Decida se o aviso respeita o horário de funcionamento. O horário em si se ajusta na aba Horário, em Configurações.',
      'Clique em "Salvar".',
    ],
    example:
      'Com 5 minutos: o cliente escreve às 10h, ninguém responde, e às 10h05 sai "Recebemos sua mensagem!...". Se ele escrever de novo às 10h07, não sai outro. Depois que alguém da equipe responder, a próxima espera ganha um aviso novo.',
    tips: [
      'Os minutos contam desde a primeira mensagem do cliente que ficou sem resposta. Resposta de chatbot e o próprio aviso não contam como resposta da equipe.',
      'Respeitando o horário, o aviso só sai com a Loja aberta e só contam os minutos de Loja aberta. Loja sem horário salvo: sai a qualquer hora.',
      'Enquanto um chatbot conversa com o cliente, o aviso não sai. Vale só para WhatsApp, não para grupo nem Instagram.',
      'Gerente e Gestor ligam, desligam e ajustam. O Atendente vê como está.',
    ],
    category: 'tela',
    area: 'Marketing',
  },

  // ---------------------------------------------------- Telas: Configuração
  'page:whatsapp-numbers': {
    moduleName: 'whatsapp-numbers',
    title: 'Números de WhatsApp',
    whatItDoes:
      'É a base de tudo: sem um número conectado aqui, não existe conversa, campanha nem chatbot. Cada linha da lista é um número de WhatsApp ligado ao ConvoFlow.',
    howToConfigure: [
      'O número fica sempre numa Loja, nunca na Conta, e nasce na Loja aberta no seletor do topo: a janela "Conectar número" diz em qual, logo abaixo do título. Gerente com a Conta aberta: ao clicar em "Conectar número", a janela pede primeiro a Loja; escolha uma, a Loja abre e a janela volta sozinha. O Gestor conecta sempre na Loja dele.',
      'Clique em "Conectar número" e escolha uma das duas opções: "Conectar pelo QR Code" (número comum, lendo o QR Code com o celular, no servidor do ConvoFlow, sem configurar nada) ou "API oficial da Meta" (direto com a Meta, o caminho mais estável e o único que dispara campanha dentro das regras). Quem já tem um servidor WAHA próprio abre "Avançado", embaixo das duas, e escolhe "QR Code no seu servidor WAHA". As conexões por QR Code são não oficiais.',
      'Na API Oficial, clique em "Conectar com a Meta": abre uma janela da própria Meta, em que você entra com o login do Facebook da empresa, escolhe (ou cria) a conta do WhatsApp Business, informa o número e confirma o código. Você não copia código nem chave. Os campos "Código do número na Meta", "Código da conta do WhatsApp Business" e "Chave de acesso permanente" ficam em "Avançado" e são só para a empresa que já tem um app próprio na Meta (sem a conexão automática ligada, o "Avançado" já vem aberto). O que ter em mãos antes está no tutorial "Antes de conectar seu WhatsApp"; o passo a passo da conexão, em "Conectar número pela API Oficial". Para QR Code, veja "Conectar número pelo QR Code" e "Conectar número no seu servidor (WAHA)".',
      'Meu número já está com outra empresa (outra plataforma que já usa a API oficial com ele): dá para trazer o mesmo número, sem trocar e sem parar o atendimento. A Meta não muda mais o número de lugar: na janela de "Conectar com a Meta" você escolhe o número e a conta do WhatsApp que já usa, e a Meta compartilha essa conta com o [[ConvoFlow]] e cria uma conta de mensagens só para o [[ConvoFlow]]. Depois, no Meta Business Suite: escolha o [[ConvoFlow]] nas cinco opções do roteamento de conversas (cliente manda mensagem, resposta a anúncio que leva ao WhatsApp, resposta a mensagem de utilidade, resposta a mensagem de marketing e ligações), senão as mensagens podem continuar indo só para a outra empresa; coloque o seu cartão na conta de mensagens nova, porque é você quem paga à Meta as mensagens desse número; e crie de novo os templates aprovados nela, porque os da outra empresa não vêm junto. Peça à outra empresa para NÃO descadastrar o número: qualquer parceiro pode descadastrar, e isso para o número para todos. As conversas antigas ficam com a outra empresa. O passo a passo está no tutorial "Trazer um número que já está com outra empresa".',
      'Quando o número já vinha funcionando, o ConvoFlow percebe sozinho pela situação que a Meta informa e avisa "Número conectado". Ele não passa pelo aquecimento da primeira semana: nas campanhas vale o limite diário que a Meta informa para o número (o ConvoFlow conta tudo o que sai pelo número no dia, como no aquecimento). E o ConvoFlow não inventa PIN: se um dia o número precisar ser registrado de novo, o ícone de chave abre "Informe o PIN do número" e explica onde achar o PIN.',
      'Em "Conectar pelo QR Code" você informa só o "Nome do número" e clica em "Criar e abrir QR Code": o servidor de WhatsApp é o do ConvoFlow e já vem configurado, e a janela do QR Code abre sozinha, com os dois nomes do número. Neste modo, ligações para o número são recusadas sozinhas e mensagens de grupos não entram no ConvoFlow.',
      'Logo abaixo do nome aparece o "Nome no servidor de conexão", montado a partir dele: "WhatsApp Vendas" vira "whatsapp_vendas_k3f9", com quatro letras sorteadas no fim para dois números não terem o mesmo nome. É o nome do número no painel da Evolution e o que as automações de fora usam; não é senha. Sua agência usa outro padrão? Abra "Avançado" e troque (letras minúsculas sem acento, números, _ e -), ou clique em "Gerar de novo" para voltar ao nome montado. Depois de criado, ele não muda. Se o nome já estiver em uso no servidor de conexão, nada é criado e a janela pede outro. A chave "Receber as mensagens automaticamente" também fica em "Avançado", já pronta.',
      'No "QR Code no seu servidor WAHA" (em "Avançado") você informa o nome do número, o endereço do seu servidor WAHA (o campo vem vazio: escreva o endereço do seu servidor), a chave do servidor se ele exigir e o nome da sessão. Aqui o servidor é seu (ou de quem o hospeda para você): endereço e chave são pedidos porque a plataforma não o conhece. Ao clicar em "Salvar número", o servidor do ConvoFlow confere o endereço (endereço de rede interna, como localhost, 10... ou 192.168..., é recusado), testa se o seu servidor responde, cria a sessão nele com um endereço de entrega e uma senha só deste número, e guarda endereço, chave e senha no cofre do ConvoFlow. Se o seu servidor recusar a chave ou não criar a sessão, nada é salvo. Depois, clique no ícone de QR Code do número na lista.',
      'O nome da sessão WAHA precisa ser só deste número em todo o ConvoFlow: se outro número já usa o mesmo nome, o cadastro é recusado. Evite deixar "default".',
      'Conecte lendo o QR Code no celular que tem o número: no WhatsApp do celular, Configurações › Aparelhos conectados › Conectar um aparelho. O botão de QR Code fica ao lado do número enquanto ele está desconectado. O QR Code muda sozinho de tempos em tempos: leia o que estiver na tela e espere, sem fechar a janela; "Atualizar QR Code" só busca o código atual, sem reiniciar a conexão. A janela fecha sozinha em "Conectado com sucesso!". Se aparecer "O QR Code venceu", feche a janela e abra o QR Code de novo. Se o WAHA ainda estiver iniciando a sessão, a janela mostra "Preparando o QR Code..." e espera sozinha. O código de pareamento só aparece quando o servidor Evolution manda um; o WAHA não manda.',
      'Cada número mostra o tipo de conexão no selo ao lado do nome: "QR Code (Evolution)", "Seu servidor (WAHA)", "API oficial da Meta" ou "Instagram". Nos números Evolution e WAHA, a linha "Nome no servidor" traz o nome do número no servidor de conexão, com um botão para copiar: é o nome que aparece no painel da Evolution (no WAHA, o nome da sessão) e o que as automações de fora usam. Ele também aparece nas janelas de detalhes, de renomear e de excluir, e na busca rápida (Ctrl+K) para quem cuida dos números (Gerente e Gestor). Não é senha: a chave e o endereço do servidor nunca aparecem.',
      'O estado do número se atualiza sozinho: quando ele conecta ou cai, o Evolution ou o WAHA avisa o ConvoFlow e a lista mostra a mudança em até 30 segundos. Ao abrir a tela, o ConvoFlow confere uma vez o estado de cada número Evolution e WAHA. O botão "Atualizar status", na linha, confere aquele número na hora; "Atualizar", no topo, só relê a lista.',
      'O botão de detalhes (o ícone de informação ao lado de um número Evolution ou WAHA) mostra o "Nome no servidor de conexão", com o botão de copiar, e se a chave de acesso ao servidor está guardada: "Chave configurada: sim" ou "não". A chave e o endereço do servidor nunca aparecem, nem em parte. "Substituir chave" pede a chave nova (pelo menos 8 caracteres) e, em "Testar e guardar", testa naquele número antes de guardar; se o servidor recusar, nada muda. No WAHA é a chave do seu servidor; no Evolution, a chave deste número, nunca a do servidor inteiro.',
      'Confirme que o status ficou "Conectado" antes de configurar chatbot ou campanha.',
      'O endereço de entrega (o "webhook") é o que faz as mensagens chegarem na hora, e você não configura nada: ele é ligado sozinho quando o número é conectado. Num número Evolution conectado, o botão "Ver endereço de entrega" ao lado dele só mostra esse endereço, para conferir ou passar ao suporte; a tela não muda nem testa o endereço. Na API Oficial ele é configurado uma única vez para o ConvoFlow inteiro, não a cada número.',
      'Errou o nome? Use o lápis "Renomear número" para trocar. Muda só o rótulo que aparece nas telas; a conexão, as conversas, o número e o nome no servidor de conexão continuam os mesmos. O Gerente renomeia em qualquer Loja da Conta (escolha a Loja no seletor do topo antes); o Gestor, na sua Loja; o Atendente não vê o botão.',
      'A lixeira "Excluir número" só funciona em número VAZIO. Ao abrir, a janela confere e mostra quantas conversas, mensagens, contatos, chatbots, sessões de chatbot, campanhas e follow ups dependem dele. Se qualquer quantidade for maior que zero, a exclusão é recusada e não há como forçar: apagar o número apagaria tudo isso, sem volta. Gerente e Gestor veem a lixeira; Atendente não. O Gerente também exclui nas Lojas da Conta dele.',
      'Quer usar o número de novo ou refazer a conexão? Isso é reconectar, não excluir. Na API Oficial, reconectar é o mesmo botão da primeira vez: "Conectar número" › "API oficial da Meta" › "Conectar com a Meta", escolhendo o mesmo número na janela da Meta. O ConvoFlow reconhece o número e atualiza no lugar (as mesmas conversas, mensagens, contatos, chatbot e sessões) e avisa "Número reconectado". O nome só muda se você digitar um novo; o registro do número não é refeito, então o aquecimento da primeira semana não recomeça. Excluir e criar de novo é exatamente o caminho que perde o histórico.',
      'Num número Evolution ou WAHA, se aparecer que ele "não existe mais no servidor de WhatsApp do ConvoFlow" ou que falta "o endereço do servidor WAHA", não exclua o número: fale com o suporte do ConvoFlow. As conversas ficam guardadas. Se aparecer que ele "não tem chave salva", abra os detalhes do número e use "Substituir chave".',
      'Reconectar exige o mesmo alcance que conectar: Gestor na própria Loja, Gerente numa Loja da Conta dele. Se o número já está conectado em outra Conta ou Loja que você não administra, a Meta nem é chamada: aparece "Este número já está conectado em outra Conta ou Loja que você não administra" e nada muda. Se o número é seu, escreva para contato@convoflow.com.br.',
      'Nos quatro jeitos de conectar (Conectar com a Meta, campos da API oficial, Conectar pelo QR Code e WAHA), o servidor confere a Loja antes de salvar: quem conecta precisa alcançar a Loja (Gestor, a dele; Gerente, as da Conta dele) e o destino precisa ser Loja. Na Conta, aparece "O número fica numa Loja, não na Conta" e nada é criado. Pelos campos da API Oficial, nada é salvo se a Meta recusar os dados.',
      'A conexão do Instagram tem validade, e o cartão dela mostra até quando vale: "Válida até", com dia e hora de Brasília. Você não precisa fazer nada para mantê-la: todo dia o ConvoFlow confere e, quando faltam 30 dias ou menos, renova sozinho. Depois de cada renovação a data avança.',
      'Se o cartão do Instagram mudar, ele diz o que houve. "Vence em", seguido de quantos dias faltam: a renovação automática não conseguiu renovar e tenta de novo no dia seguinte. "Reconectar": o Instagram não aceita mais renovar aquele acesso, por exemplo porque a senha da conta mudou ou a permissão do [[ConvoFlow]] foi retirada no Instagram. "Vencida": passou da data, e as respostas pelo Instagram param. Nos dois últimos casos só reconectar a conta resolve: clique em "Reconectar" no cartão e entre no Instagram com a MESMA conta. Quem não vê o botão (o Atendente), ou uma conta antiga que ficou na Conta e não numa Loja, faz o que o cartão diz: escreve para contato@convoflow.com.br.',
      'Na Loja com Instagram, a tela tem duas seções: "Números de WhatsApp" e "Contas do Instagram". O cartão de cada conta mostra o @, até quando a conexão vale e o estado dela. Os contadores do topo somam as duas seções: o primeiro vira "Total de conexões" e diz quantas são de cada canal, e uma conta do Instagram vencida, por reconectar ou desligada conta como desconectada.',
      'Para conectar o Instagram, abra a Loja no seletor do topo (o Instagram fica sempre numa Loja, nunca na Conta) e clique em "Conectar Instagram", na seção "Contas do Instagram". O ConvoFlow leva você ao Instagram: entre com usuário e senha da conta PROFISSIONAL da Loja (Empresa ou Criador de conteúdo), autorize e você volta para esta tela com "Instagram conectado" e a data até quando a conexão vale. O passo a passo completo está no tutorial "Conectar seu Instagram".',
      'O botão "Conectar Instagram" aparece em toda Loja. Gerente e Gestor veem o botão; o Gerente também nas Lojas da Conta dele; o Atendente não vê. Na Conta ele não aparece: escolha uma Loja no seletor do topo.',
      '"Reconectar", no cartão, troca o acesso da MESMA conta sem perder nada: é o mesmo cartão, com as mesmas conversas, mensagens e contatos. A validade que aparece depois é a que o Instagram informar: se o acesso anterior ainda valia, ela pode continuar sendo a mesma data que já estava no cartão, e isso não é erro. Um prazo novo, de cerca de 60 dias, só vem quando o acesso anterior já não valia. Se no Instagram você entrar com outra conta, o ConvoFlow recusa e não muda nada: saia do Instagram no navegador e entre com a conta do cartão. Uma conta que já está conectada em outra Conta ou Loja também é recusada, sem dizer de quem é; se ela é sua, escreva para contato@convoflow.com.br.',
      '"Desligar", no cartão, para de receber as mensagens daquela conta sem apagar nada: conversas, mensagens e contatos ficam. Mensagens que chegarem pelo Instagram enquanto ela estiver desligada NÃO entram no ConvoFlow e não voltam depois; também não dá para responder por aqui, e a renovação automática para. "Religar" volta a receber a partir daquele momento. A janela de confirmação diz isso antes de você confirmar.',
      'No cartão da conta você também usa o lápis para renomear e a lixeira para excluir. Gerente e Gestor veem os botões do cartão; Atendente, nenhum.',
    ],
    example:
      'A imobiliária conecta o número do plantão e o do comercial, cada um na sua linha. O chatbot de triagem fica publicado só no número do plantão.',
    tips: [
      'Na aba Monitoramento, "Mensagens recebidas por número" mostra, para cada número de WhatsApp da Loja, quando chegou a última mensagem de um cliente e quantas chegaram nas últimas 24 horas, no horário de Brasília. As mensagens enviadas pela Loja não entram na conta.',
      'Número conectado com a última mensagem muito antiga, num horário em que os clientes costumam escrever, pode não estar recebendo: mande uma mensagem de outro celular para ele. Se ela não aparecer em Conversas, reconecte o número ou escreva para contato@convoflow.com.br.',
      'Se a leitura falhar, a aba diz isso, com "Tentar de novo"; nunca mostra 0.',
      'Esta tela é do Gerente e do Gestor. O Atendente não a vê no menu, e quem abrir pelo endereço vê o aviso "Você não tem acesso a esta tela". A situação dos números (conectado ou não) aparece para o Atendente no Dashboard, sem o botão "Gerenciar".',
      'Desconectar um número conectado por QR Code (Evolution ou WAHA) pede confirmação: a janela diz qual número para de receber e enviar e como conectar de novo (botão de QR Code, com o celular em mãos). Mensagens que chegarem enquanto ele estiver desconectado podem não entrar no sistema.',
      'O endereço e a chave do servidor de cada número Evolution e WAHA ficam no cofre do ConvoFlow. Quem usa os dois é só o servidor do ConvoFlow, para conferir o estado, gerar o QR Code, desconectar, enviar pelo chatbot e pelas campanhas e enviar as respostas das Conversas. Nenhuma tela, de nenhum cargo, os mostra, e o banco recusa a leitura das colunas antigas de chave, servidor e QR Code para qualquer cargo, inclusive pela API.',
      'Chave, senha ou endereço de servidor também não entram pela configuração do número: se alguém tentar gravar isso pela API, o banco recusa com "A configuração do número não pode levar chave, senha ou endereço de servidor". Para trocar a chave de um número Evolution ou WAHA, abra os detalhes do número e use "Substituir chave".',
      'Os números pertencem a cada Loja e quem os conecta é o Gerente ou o Gestor. Como Superadmin você não abre esta tela de nenhuma Conta: ela mostra "Exclusivo para Lojas" mesmo com a Conta escolhida no seletor. Para apoiar um cliente que não consegue conectar: confira na Administração se a Conta tem acesso e se a pessoa tem o cargo certo, e passe a ela os tutoriais "Antes de conectar seu WhatsApp" e "Conectar número pela API Oficial" da Ajuda. O que trava costuma ser um pré-requisito (login da Meta, número ainda no aplicativo, PIN), não a tela.',
      'Número desconectado é atendimento parado: mensagem que chega com ele fora pode não entrar no sistema. Reconecte assim que ver "Desconectado".',
      'Tamanho dos arquivos em número Evolution ou WAHA: documento até 30 MB; foto, vídeo e áudio até 16 MB. Na API Oficial valem os limites da Meta.',
      'Número conectado por QR Code (Evolution ou WAHA): usar o mesmo número no WhatsApp do celular e aqui ao mesmo tempo pode derrubar a sessão.',
      'Número na API Oficial: ele deixa de funcionar no aplicativo do WhatsApp do celular. Não é instabilidade, é a regra da Meta: o número passa a atender só pela API, e o ConvoFlow não liga o modo em que os dois convivem. Avise o time antes de conectar.',
      'Na API Oficial, quem cobra as mensagens é a Meta, pelas regras e pelos preços dela, e ela cobra você, não o ConvoFlow. A forma de pagamento fica no seu portfólio empresarial da Meta, na conta de mensagens (Messaging account) que a conexão criou para o [[ConvoFlow]]. Sem forma de pagamento válida lá, as mensagens param de sair mesmo com o número "Conectado" aqui. As regras e os valores atuais estão na página da Meta: developers.facebook.com/docs/whatsapp/pricing.',
      'Páginas oficiais da Meta para trazer um número de outra empresa: o modelo novo de contas, developers.facebook.com/documentation/business-messaging/whatsapp/account-model-evolution; compartilhar a conta do WhatsApp e a conta de mensagens, developers.facebook.com/documentation/business-messaging/whatsapp/whatsapp-business-accounts; roteamento de conversas, developers.facebook.com/documentation/business-messaging/whatsapp/conversation-routing/get-started.',
      'Na API Oficial, a senha do endereço de entrega que a Meta confere não é pedida no formulário: ela é única do ConvoFlow e foi configurada uma vez por quem opera a plataforma. Pelos campos manuais, você só informa o código do número, o código da conta do WhatsApp Business e a chave de acesso; pelo botão "Conectar com a Meta", nem isso.',
      'Você nunca precisa de endereço de servidor nem de chave para ligar um número em "Conectar pelo QR Code". Se alguma tela pedir isso nessa opção, é engano: fale com o suporte do ConvoFlow. A única exceção é "Substituir chave", nos detalhes do número, que serve para quem opera a plataforma consertar um número antigo. No WAHA é o contrário: o servidor é seu, então endereço e chave são pedidos mesmo.',
      'O que excluir um número vazio faz em cada tipo de conexão: na Evolution, a sessão é encerrada e o número some do servidor do ConvoFlow; na WAHA, a sessão é apagada no seu servidor; na API Oficial, nada muda na Meta (o número continua registrado lá e o app continua inscrito na conta do WhatsApp Business), o que some é o vínculo aqui e a chave guardada no cofre. Em todos, os registros de entrega de mensagens do número vão junto.',
      'Excluir uma conta do Instagram segue a mesma regra: só conta vazia. Com qualquer conversa, mensagem ou contato, a exclusão é recusada, e o caminho é reconectar. Numa conta vazia, no Instagram nada muda (a conta continua sua); some o vínculo aqui e o acesso guardado no cofre, e as mensagens novas do direct dessa conta deixam de entrar no ConvoFlow.',
      'O Gerente e o Gestor recebem aviso no sino sobre a conexão do Instagram em três momentos, uma vez cada: 7 dias antes de vencer, no dia em que vence e quando o Instagram recusa renovar. Se a renovação der certo, nenhum aviso sai. Quando o Instagram é de uma Loja, o Gerente da Conta também recebe. O Atendente não recebe.',
      'Se a Conta ficar sem acesso, não dá para conectar, desconectar nem excluir número. O número ligado continua recebendo as mensagens dos clientes.',
      `No teste grátis a Conta liga até ${LIMITES_PADRAO.teste_numeros} números de WhatsApp, somando todas as Lojas, e no máximo ${LIMITES_PADRAO.teste_numeros_qr} deles por QR Code no servidor do ConvoFlow (o ConvoFlow pode ajustar). O Instagram não conta. ${LIMITE_DO_TESTE_FIM}`,
    ],
    category: 'tela',
    area: 'Configuração',
  },
  'page:settings': {
    title: 'Configurações',
    whatItDoes:
      'Reúne o que vale só para você e o que vale para a Loja inteira. A diferença importa: Perfil e Segurança são seus; Atendimento, Horário, Distribuição e transferência, Respostas rápidas, Follow ups e Avisos para sistemas mudam o comportamento para todo o time; Assinatura e Chaves de API são da Conta e, dos cargos da Conta, só o Gerente as vê. Avisos para sistemas não aparece para o Atendente.',
    howToConfigure: [
      'Escolha a aba. Cada aba tem o próprio botão de ajuda com o passo a passo dela.',
      'Antes de salvar algo em Atendimento, Horário, Distribuição e transferência, Respostas rápidas, Follow ups ou Avisos para sistemas, lembre que a mudança atinge o time todo.',
      'Depois de salvar, confira na tela afetada: preferência de atendimento aparece nas Conversas, aviso aparece no outro sistema.',
    ],
    example:
      'Você ativa a sinalização de conversas não respondidas em Atendimento e, a partir daí, todo o time passa a ver o aviso de atraso na tela de Conversas.',
    tips: [
      'A aba escolhida fica no endereço da página, então você pode guardar o link direto (ex.: /dashboard/settings?tab=integrations).',
      'Trocar senha é em Segurança. Dar ou tirar acesso de outra pessoa é em Equipe, não aqui.',
    ],
    category: 'tela',
    area: 'Configuração',
  },
  'page:settings-profile': {
    title: 'Configurações › Perfil',
    whatItDoes:
      'São seus dados como usuário: é o nome que o resto do time vê quando uma conversa é transferida e o que aparece nos relatórios por pessoa. Não é o nome da Loja.',
    howToConfigure: [
      'Para pôr sua foto, clique em "Alterar Foto" e escolha uma imagem JPG, GIF ou PNG de até 1 MB.',
      'Preencha nome e sobrenome: é assim que você aparece para o time.',
      'Confira o telefone: ele aparece para quem administra a equipe.',
      'Clique em "Salvar Alterações", no fim do quadro.',
    ],
    example:
      'A corretora preenche "Ana Ribeiro" e a foto. Nas conversas transferidas o time passa a ver quem está atendendo, em vez de um email solto.',
    tips: [
      'Se o seu perfil não carregar, a aba mostra só o aviso, com "Tentar de novo", sem o formulário e sem "Salvar Alterações".',
      'Perfil em branco atrapalha relatório por pessoa: fica impossível saber quem atendeu o quê.',
      'Ao salvar, o nome e a foto do topo da tela mudam na hora, sem recarregar a página.',
      'Trocar senha é na aba Segurança, não aqui.',
      'O email é o seu login e não muda por aqui, nem pela equipe da sua Conta. Para trocar, escreva para contato@convoflow.com.br.',
    ],
    category: 'tela',
    area: 'Configuração',
  },
  'page:settings-attendance': {
    title: 'Configurações › Atendimento',
    whatItDoes:
      'Define a partir de quantas HORAS sem resposta uma conversa passa a aparecer marcada na lista de Conversas, em três níveis: Atenção, Atrasada e Crítica, cada um com o ponto colorido dele. É a régua de atendimento da Loja: ela só colore a lista, não move conversa nenhuma.',
    howToConfigure: [
      'Ative a sinalização. Ela vem desligada de propósito.',
      'Preencha as três faixas em horas inteiras e crescentes: Atenção, Atrasada e Crítica. O padrão é 1, 4 e 20 horas. A Crítica vem em 20 porque, passadas 24 horas da última mensagem do cliente, o WhatsApp só deixa reabrir a conversa com template. O vermelho é o aviso de que ainda dá tempo.',
      'Salve e abra as Conversas: cada conversa em que o cliente espera resposta ganha a cor da faixa em que está, e a pílula "Não respondidas" passa a existir para filtrar só elas.',
    ],
    example:
      'Faixas 1, 4 e 20 horas. O contato de portal que escreveu às 9h e ninguém respondeu fica amarelo a partir das 10h, laranja às 13h e vermelho às 5h da manhã seguinte, quatro horas antes de a janela de 24 horas fechar.',
    tips: [
      'A configuração vale para a Loja inteira, não só para você.',
      'Vem desligada por escolha: ligue quando o time já souber que o aviso vai aparecer, para não parecer cobrança de surpresa.',
      'Não dá para marcar em minutos: a menor faixa é 1 hora. Para reagir em minutos, o caminho é a regra de tempo sem resposta, abaixo.',
      'Dá para silenciar o aviso de uma conversa específica quando a demora é justificada; a cor também some quando alguém da equipe responde.',
      'Isto só marca a lista, não move a conversa. Conta horas corridas, também de madrugada e no fim de semana. Para transferir automaticamente quem não responde, use "Transferência por tempo sem resposta" em Distribuição e transferência: lá a conta é em minutos DE FUNCIONAMENTO da Loja, desde o início da espera do cliente, e só resposta de pessoa zera o relógio. As duas convivem sem se atrapalhar.',
    ],
    category: 'tela',
    area: 'Configuração',
  },
  // Aba própria desde o lote 6e (decisão D6, achado 114 do checkup).
  'page:settings-horario': {
    title: 'Configurações › Horário',
    whatItDoes:
      'Os dias e as horas em que a Loja atende, com o fuso. É um horário só, e cinco coisas leem dele: o gatilho "Fora do horário" do chatbot, a transferência por tempo sem resposta (que só conta minutos dentro dele), o exemplo que a aba Distribuição e transferência mostra, o aviso de espera das Automações e, onde houver Agente de IA, os modos por horário dele. Tem botão "Salvar horário" próprio: mudar o horário não liga nem desliga nenhuma outra regra. Como Gestor ou Gerente você edita; como Atendente você vê o horário da sua Loja numa frase.',
    howToConfigure: [
      'Escolha o "Fuso horário". O padrão é Brasília; troque se a Loja fica em outro fuso (Manaus, Cuiabá, Fortaleza e outros estão na lista).',
      'Em "Dias e horas", ligue cada dia em que a Loja atende e desligue os dias em que fecha. Dia desligado aparece como "Fechado".',
      'Ajuste a hora de abrir e a de fechar de cada dia aberto. O fim precisa ser depois do início; a tela avisa embaixo do dia que estiver errado.',
      'Clique em "Salvar horário". Vale na hora para o chatbot e para a transferência por tempo sem resposta, e a lista "Primeiros passos" marca o passo do horário como feito.',
    ],
    example:
      'Loja que atende de segunda a sexta das 9h às 18h e sábado das 9h às 13h: ligue o sábado, troque o fechamento dele para 13:00 e clique em "Salvar horário". Um cliente que escreve no sábado às 15h cai no fluxo "Fora do horário" do chatbot, e uma conversa sem resposta desde as 12h50 de sábado só volta a contar tempo na segunda às 9h.',
    tips: [
      'Sem nada salvo, o sistema usa segunda a sexta, das 9h às 18h, horário de Brasília. A tela mostra esse horário com "Ainda não salvo": confira e clique em "Salvar horário", mesmo sem mudar nada, para gravar e marcar o passo da lista "Primeiros passos".',
      'Pelo menos um dia precisa ficar aberto. Com todos fechados, a Loja estaria sempre fora do horário e a tela não deixa salvar.',
      'O horário é de cada Loja. Como Gerente, escolha a Loja no seletor do topo antes de mudar: o horário salvo vale só para ela.',
      'O horário não depende da transferência por tempo sem resposta: dá para ter o horário salvo com a transferência desligada.',
    ],
    category: 'tela',
    area: 'Configuração',
  },
  'page:settings-quick-replies': {
    title: 'Configurações › Respostas rápidas',
    whatItDoes:
      'Guarda os trechos que o time repete o dia inteiro (saudação, horário de funcionamento, dados para pagamento) para o atendente inserir com dois cliques em vez de redigitar. A biblioteca é da Loja: qualquer cargo cria, edita e apaga.',
    howToConfigure: [
      'Clique em "Nova resposta" e dê um nome curto. É por ele que você encontra o trecho na busca.',
      'Escreva a mensagem e troque o que muda de pessoa para pessoa por {first_name}, {name}, {phone} ou {date}.',
      'Abra uma conversa e teste: clique no raio ao lado do campo de mensagem, ou digite "/" com o campo vazio.',
      'Para transformar algo que você acabou de mandar em resposta rápida, clique no raio da mensagem enviada (no computador ele aparece quando você passa o mouse; no celular fica sempre à vista).',
    ],
    example:
      '"Horário" com o texto "Olá {first_name}! Atendemos de segunda a sexta, das 9h às 18h." Na conversa com a Helena, o campo já aparece escrito "Olá Helena!", e você ainda pode ajustar antes de enviar.',
    tips: [
      'Se as respostas rápidas não carregarem, a aba diz isso, com "Tentar de novo". O atalho "/" na conversa faz o mesmo: nunca diz que não há resposta quando a leitura falhou.',
      'A escrita de variável é a mesma do chatbot e das automações: chave simples, {first_name}. O que o sistema não reconhecer fica na mensagem do jeito que você escreveu.',
      'A lista mostra quem criou e quem editou por último. Como todo cargo pode mexer, é assim que o time sabe a quem perguntar antes de mudar um texto.',
      'Como Gerente, a resposta vai para a Loja que está aberta no seletor, não para a sua Conta. Escolha a Loja antes de criar: é a equipe dela que vai ver o trecho.',
      'Apagar pede confirmação e vale para a Loja inteira. Não dá para desfazer.',
      'Dois trechos não podem ter o mesmo nome na mesma Loja: numa lista onde se escolhe pelo nome, o repetido só atrapalha.',
      'As automações também usam esta lista: a ação "Enviar Mensagem" escolhe uma resposta rápida daqui.',
      'Não confunda com a tela Templates, que mostra os modelos aprovados na Meta. Aquilo é exigência da Meta para falar fora da janela de 24 horas; isto aqui é só atalho de digitação e vale para qualquer conversa aberta.',
    ],
    category: 'tela',
    area: 'Configuração',
  },
  'page:settings-visibility': {
    title: 'Configurações › Distribuição e transferência',
    whatItDoes:
      'Três cartões, na ordem em que uma conversa passa por eles: o que cada atendente enxerga na caixa de entrada e se ele pode passar uma conversa para um colega (cartão 1), como as conversas NOVAS são divididas entre a equipe, a distribuição automática (cartão 2), e o que acontece quando o responsável não responde a tempo: a transferência automática por tempo sem resposta (cartão 3). As duas primeiras valem só para o cargo atendente; Gestor e Gerente sempre veem e transferem tudo. A distribuição automática e a transferência automática vêm desligadas: sem mexer nelas, nada muda. Só Gestor e Gerente alteram os três cartões; como Atendente você vê o cartão 1 em modo leitura; no cartão 2, uma frase dizendo que só Gerente ou Gestor configura; no cartão 3, se a transferência está ligada. Os passos abaixo são do Gestor e do Gerente.',
    howToConfigure: [
      'Escolha o que o atendente vê: "Todas as conversas da Loja" (como hoje), "Sem responsável + as dele" (vê a fila sem dono e o que está com ele, não vê o que está com um colega) ou "Só as dele" (só o que está com ele).',
      'Em qualquer opção, quem já respondeu numa conversa continua vendo-a depois de transferida, e quem passou uma conversa adiante continua vendo-a até outra pessoa reatribuí-la.',
      'Decida se o atendente pode transferir. Desligado, ele ainda assume conversas sem responsável; passar para outra pessoa fica só com Gestor e Gerente. O servidor recusa a tentativa; não é só o botão que some.',
      'Clique em "Salvar alterações" no primeiro cartão. A mudança vale na hora: a lista de Conversas do atendente se refaz no próximo carregamento.',
      'No cartão "Distribuição de conversas novas", ligue "Distribuir conversas novas automaticamente". Ele só aparece com pelo menos 2 atendentes ativos na Loja; com um só, a tela diz isso em uma linha em vez de esconder.',
      'Decida se o Gestor também recebe conversas e quando a conversa ganha responsável: "Na primeira mensagem" (na hora, mesmo com chatbot) ou "Quando o chatbot terminar" (só depois que a sessão do bot acaba; sem bot publicado para o número, é na hora; se o bot não engatar, o sistema atribui sozinho em até 2 minutos). Se algum fluxo termina em "Transferir para Atendente" nomeando uma pessoa, escolha "Quando o chatbot terminar" (veja a dica sobre isso abaixo).',
      'Ajuste a fatia de cada pessoa. A soma precisa dar exatamente 100: a tela diz quanto falta ou sobra e não corrige o que você digitou. Coloque 0 para tirar alguém da distribuição automática sem tirar da Loja; "Dividir igualmente" refaz as fatias por igual.',
      'Clique em "Salvar distribuição". Se você mudou a chave "Gestor também recebe conversas", salve antes de mexer nas fatias: quem participa muda, o sistema divide igual e aí você ajusta.',
      'No cartão "Transferência por tempo sem resposta", ligue "Transferir conversa sem resposta" e defina o "Tempo sem resposta" em MINUTOS DE FUNCIONAMENTO (de 5 a 1440; o padrão é 60) e o "Máximo de transferências por espera" (de 1 a 10; padrão 3). A tela mostra, com o histórico real da Loja, quantas esperas dos últimos 30 dias teriam passado do limite com o valor que você digitou. Use isso para calibrar antes de salvar.',
      'Confira o horário que o cartão 3 mostra embaixo dos campos. Só os minutos dentro dele contam: cliente que escreve às 22:00 não gera transferência de madrugada; o relógio retoma quando a Loja abre. O horário se muda na aba Horário, com o link "Mudar o horário na aba Horário", e é o mesmo que o chatbot usa para "fora do horário".',
      'Clique em "Salvar regra". A partir daí, a cada 2 minutos o sistema confere as conversas com responsável em que o cliente espera resposta humana há mais tempo que o limite e passa cada uma para o próximo da distribuição automática que não seja quem está com ela agora. Com poucos atendentes, ela pode voltar para quem já a teve. Quem recebe é avisado no sino.',
    ],
    example:
      'Loja com Ana e Bruno em 70/30: a cada 10 conversas novas, 7 chegam já com a Ana e 3 com o Bruno, sem ninguém precisar transferir e sem aviso no sino. Quando um cliente antigo volta a escrever, a conversa continua com quem já atendia: a distribuição automática nunca troca um responsável que já existe.',
    tips: [
      'Se a distribuição não carregar, o cartão "Como a conversa nova chega" mostra só o aviso, sem "Salvar distribuição": assim você não grava por cima com uma tela vazia.',
      'Responder nunca é bloqueado: se um atendente restrito responde numa conversa que não via (por exemplo, começando uma conversa com um telefone que já tinha histórico), ela passa a aparecer para ele.',
      'A restrição vale só para a lista e o histórico. Contatos, funil, campanhas e os números do Dashboard continuam da Loja inteira.',
      'O que aconteceu antes desta configuração não conta como "já respondi": a participação começa a ser registrada a partir do dia em que a Loja passou a usar o recurso.',
      'Ative "Sem responsável + as dele" quando o time tira da fila por conta própria; "Só as dele" quando o gestor distribui, ou ligue a distribuição automática e deixe o sistema distribuir.',
      'Quando alguém entra ou sai da Loja (convite aceito, suspensão, exclusão), as fatias se refazem sozinhas em divisão igual, e quem estava em 0 continua em 0. Você ajusta depois, se quiser. Enquanto você digita, nada é corrigido automaticamente.',
      'Quem é suspenso ou vai para 0 % FICA com as conversas que já tem; só o Gestor move, à mão. Um aviso no topo do cartão conta quantas conversas estão assim e leva para a pílula "Responsável indisponível" em Conversas.',
      'A distribuição é proporcional, não alternada: em 100 conversas com 70/30 saem exatamente 70 e 30; em 7, saem 5 e 2, o mais perto possível. Duas mensagens chegando no mesmo instante nunca caem na mesma pessoa por acidente.',
      'Atribuição automática da distribuição automática não toca o sino: só transferência feita por uma pessoa, pela regra de tempo sem resposta ou pelo bloco "Transferir para Atendente" nomeando alguém avisa quem recebeu.',
      'Um fluxo de chatbot que termina em "Transferir para Atendente" nomeando uma pessoa só dá a conversa a ela se a conversa ainda não tiver responsável. Com a distribuição automática em "Na primeira mensagem", a conversa já chegou com responsável antes de o bot rodar: o bloco NÃO troca o dono, e a pessoa nomeada não recebe nada. Para o bloco valer, use "Quando o chatbot terminar", ou deixe o bloco em "Qualquer atendente" e confie na distribuição automática.',
      'A regra de tempo conta desde o INÍCIO da espera do cliente, não desde a última mensagem dele: o cliente mandar "oi?" três vezes não zera o relógio. Resposta do chatbot também não zera, só resposta de pessoa. Quem recebe a conversa por transferência ganha o prazo inteiro de novo.',
      'A regra nunca transfere uma conversa em que o chatbot está no meio de uma sessão, nem uma conversa sem responsável (essa é da distribuição automática). Chegando ao máximo de transferências, ou não havendo outro atendente disponível, a conversa para de circular e o Gestor (e o Gerente da Conta) recebem um aviso no sino, uma vez só, até alguém responder.',
      'Não confunda com a sinalização de conversas não respondidas da aba Atendimento: aquela só colore a lista, em horas corridas desde a última mensagem do cliente, e não move nada. As duas podem ficar ligadas.',
      'Para desligar a transferência automática de emergência, basta desligar a chave do cartão 3 e salvar: nada mais precisa mudar.',
    ],
    category: 'tela',
    area: 'Configuração',
  },
  'page:settings-followups': {
    title: 'Configurações › Follow ups',
    whatItDoes:
      'Decide o que o sistema desmarca sozinho quando o cliente responde. Sem isso, quem já respondeu continua recebendo a cobrança automática marcada dias antes, e percebe que estava falando com uma agenda, não com você.',
    howToConfigure: [
      'Deixe "Cancelar mensagens agendadas" ligado: é o que evita o envio automático depois da resposta.',
      'Decida sobre "Cancelar tarefas manuais". Ligado, a resposta apaga os lembretes que o time criou; desligado, quem criou decide o que fazer.',
      'Salve e teste com um contato real: responda de outro celular e confira se o follow up agendado saiu da lista.',
    ],
    example:
      'A corretora agenda "posso mandar as condições?" para sexta. O cliente responde na quarta. Com a opção ligada, o envio de sexta é cancelado e a conversa segue no tom que o cliente começou.',
    tips: [
      'As duas opções valem para a Loja inteira, não só para você.',
      'Tarefa manual é trabalho que uma pessoa planejou; por isso o padrão é NÃO apagar. Ligue só se o seu time preferir a lista sempre limpa.',
      'Sequências não obedecem a esta tela: cada sequência tem a própria trava, em Follow ups › Sequências.',
      'Uma tarefa que fazia parte de uma sequência interrompida é encerrada junto, independente das opções aqui, porque a sequência dela parou.',
    ],
    category: 'tela',
    area: 'Configuração',
  },
  'page:settings-subscription': {
    capacidade: 'billing.view',
    // Quem responde pela cobranca e a CONTA, e a Conta e do Gerente. A aba
    // exige a capacidade billing.view, verdadeira so para gerente/superadmin
    // (ver src/pages/Settings.tsx). Gestor e Atendente nao a enxergam.
    minRole: 'gerente',
    title: 'Configurações › Assinatura',
    whatItDoes:
      'É onde você vê e resolve o pagamento da Conta. Quem assina é a Conta, nunca a Loja: um único plano paga a Conta inteira, e todas as Lojas dela funcionam por causa dele. É a explicação mais comum para "o sistema não abre".',
    howToConfigure: [
      'Confira a situação no selo do topo: "ATIVO" (pagando em dia), "EM TESTE" (no teste grátis, com a data em que ele termina), "PAGAMENTO PENDENTE" (a última cobrança não passou no cartão, ou o boleto do mês venceu sem pagamento) ou "LIBERADO" (o ConvoFlow liberou o sistema para a Conta sem assinatura, e nada é cobrado).',
      'Antes de assinar, preencha o quadro "Dados para a nota fiscal": escolha "Empresa (CNPJ)" ou "Pessoa física (CPF)", digite o documento e o nome ou a razão social, e digite o CEP. Rua, bairro, cidade e UF se preenchem sozinhos; complete o número, confira o email que vai receber a nota e clique em "Salvar dados". Use o endereço que está no cadastro do CPF ou do CNPJ na Receita: a nota fiscal precisa sair com a cidade de lá. Com CPF, marque "Confirmo que esta é a cidade do meu CPF na Receita Federal". Sem esses dados o botão de assinar fica travado.',
      'Para assinar com cartão, clique em "Assinar por" (o botão mostra o preço) e siga para a página de pagamento. O cartão é cadastrado lá mesmo.',
      ...(BOLETO_NA_AJUDA
        ? [
            'Para pagar por boleto, escolha "Boleto" em "Como você quer pagar?" e clique em "Gerar boleto". O preço é o mesmo do cartão, não há teste grátis no boleto e o acesso libera quando o pagamento é confirmado, em até 1 dia útil. O passo a passo está na ajuda "Pagamento por boleto".',
          ]
        : []),
      'Depois de pagar, você volta para cá. Se a Conta estava bloqueada, a tela "Confirmando seu pagamento" abre o sistema sozinha em alguns segundos, sem recarregar.',
      'Para trocar o cartão, clique em "Atualizar cartão". Abre uma página do Stripe só para cadastrar o cartão novo; ao terminar, você volta para cá e as próximas cobranças usam o cartão novo.',
      'Para cancelar, clique em "Cancelar assinatura" e leia o aviso até o fim: ele diz até que dia o sistema continua liberado. No teste grátis, nada é cobrado. Depois da primeira cobrança, você usa até o fim do período já pago, sem nova cobrança e sem reembolso dos dias que faltam. Quando uma mensalidade fica em atraso, o botão some: pague, e ele volta, ou peça o cancelamento pelo email contato@convoflow.com.br. Com o boleto do mês aguardando pagamento, o aviso diz que esse boleto continua devido, a data do bloqueio se ele não for pago, e que depois do fim do período nada novo é cobrado.',
      'Mudou de ideia? Enquanto a data não chega, "Desfazer cancelamento" deixa a assinatura como estava. Ele pede confirmação, porque a próxima mensalidade volta a ser cobrada no cartão salvo.',
      'Para ter mais Lojas, escolha quantas em "Quantas Lojas extras?" e clique em "Contratar". Com a assinatura ativa, uma janela mostra o novo total de Lojas e quanto a mais por mês, antes de cobrar; a diferença proporcional do mês entra na próxima fatura. Para reduzir as Lojas extras, escreva para contato@convoflow.com.br.',
      'Ainda sem assinatura (por exemplo, com a Conta liberada pelo ConvoFlow)? O botão passa a dizer "Assinar com" e o número de Lojas extras que você escolheu: ele assina o plano junto com as Lojas. Antes de seguir, uma janela mostra o plano, as Lojas extras, o total por mês e quando sai a primeira cobrança. Se o ConvoFlow já liberou Lojas extras para a sua Conta, o botão já vem com elas: ao assinar, a Conta fica só com as Lojas extras que entram na assinatura.',
      ...(API_ADDON_RELEASED
        ? [
            `Para outro sistema ler os dados da sua Conta, ligue a API no cartão "API e integrações": clique em "Ligar a API" (o botão mostra o preço por mês) e confirme. No primeiro mês entra na próxima fatura só o valor proporcional aos dias que faltam. Dá para contratar com a assinatura paga, depois do teste grátis, e com a mensalidade em dia (cartão ou boleto). As chaves são criadas depois, na aba "Chaves de API".`,
          ]
        : []),
      'Em "Cobranças", no fim da aba, veja cada pagamento: a data, o valor, a situação ("Paga", "Reembolsada" ou "Reembolso parcial", com o valor e a data da devolução) e o recibo, em "Ver no Stripe". A coluna "Nota fiscal" mostra o número da NFS-e e os botões "PDF" e "XML" quando a nota da cobrança já saiu.',
    ],
    example:
      'O cartão da Conta é recusado na renovação. A aba mostra "PAGAMENTO PENDENTE" e o sistema continua aberto enquanto o Stripe tenta cobrar de novo. Você clica em "Atualizar cartão", na própria aba, e a próxima tentativa passa. Se todas as tentativas falhassem, todo mundo, você inclusive, passaria a ver a tela "Acesso bloqueado"; regularizado o pagamento, todas as Lojas voltam juntas.',
    tips: [
      'Conta criada por uma Revenda não tem assinatura nesta tela: aparece "Plano da sua Conta" com o nome e o suporte da Revenda, que cuida do plano e da cobrança.',
      'Se os dados de cobrança da Conta não carregarem, a aba diz isso, com "Tentar de novo", em vez de ficar em branco. O cartão Agentes de IA faz o mesmo: não some quando a leitura falha.',
      ...(TRIAL_OFFER_ENABLED
        ? [
            `A primeira assinatura da Conta começa com ${TRIAL_DAYS} dias de teste grátis. O cartão é cadastrado no checkout e só é cobrado no fim do teste; a data aparece aqui. O teste vale uma vez por CNPJ ou CPF, e uma Conta que já assinou antes não ganha outro. As regras estão na cláusula 4.3 dos Termos de Uso.`,
            'Se a assinatura for cancelada durante o teste, o sistema segue aberto até o fim do teste e nada é cobrado. A aba mostra "Cancelamento agendado" com a data.',
          ]
        : ['A cobrança começa no dia em que o cartão é cadastrado no checkout e se repete todo mês na mesma data.']),
      'Com pagamento pendente não há botão de cancelar. Há dois caminhos. Pagar: no cartão, o aviso vermelho desta aba manda clicar em "Atualizar cartão"; no boleto, o quadro "Pagamento por boleto" mostra o boleto ou "Gerar novo boleto"; quando o pagamento for confirmado, o botão "Cancelar assinatura" volta. Ou pedir o cancelamento pelo email contato@convoflow.com.br, a partir do email cadastrado na Conta: a partir do pedido, nenhuma mensalidade nova é cobrada, e a que está em atraso continua devida. Enquanto houver pagamento pendente, não dá para contratar Lojas adicionais: o botão fica travado e diz por quê.',
      'Antes de assinar, a aba diz quando sai a primeira cobrança no cartão: com o teste grátis, a data; sem ele, hoje. Quem decide o teste é o servidor; se a aba não conseguir perguntar, ela manda conferir a data na página do Stripe, antes de confirmar.',
      'Se a aba não conseguir ler a cobrança da Conta, ela mostra o erro e "Tentar de novo" no lugar do botão de assinar: sem essa leitura não dá para saber se a Conta já tem um boleto.',
      'Só o Gerente vê "Cancelar assinatura", "Desfazer cancelamento" e "Atualizar cartão". O servidor confere o cargo de novo a cada clique: nenhum outro cargo cancela, nem chamando a função direto.',
      'O botão cancela sem devolver o que já foi pago. Ele não é o direito de arrependimento dos Termos de Uso (cláusula 4.4): para desistir da contratação dentro do prazo dele, escreva para contato@convoflow.com.br, e o valor pago é devolvido inteiro. O cancelamento também pode ser pedido por esse email, a partir do email cadastrado na Conta.',
      'Cancelou durante o teste grátis? O cartão fica guardado, mas deixa de ser usado para cobrar, e "Atualizar cartão" some até você desfazer o cancelamento. É isso que garante que nada seja cobrado no fim do teste. Desfazendo, o cartão volta a valer.',
      'Nos últimos minutos antes da data do cancelamento não dá mais para desfazer por aqui. Nesse caso, fale com o suporte.',
      'A aba mostra sempre a assinatura da sua Conta, mesmo quando você está numa Loja pelo seletor do topo.',
      TRIAL_OFFER_ENABLED
        ? 'Você também é bloqueado quando a Conta não está paga. Mas a tela de bloqueio resolve sozinha: numa Conta que nunca assinou ela oferece o teste grátis ("Começar teste grátis"); numa que já assinou, o preço e "Assinar agora". Não é preciso chegar até esta aba nem depender de ninguém.'
        : 'Você também é bloqueado quando a Conta não está paga. Mas a tela de bloqueio traz o preço e o botão de assinar. Dá para resolver de lá, sem precisar chegar até esta aba e sem depender de ninguém.',
      'Na tela de bloqueio há um "Já paguei, reconferir acesso": use depois de pagar em outra aba ou quando o suporte liberar seu acesso na mão, em vez de sair e entrar de novo.',
      'A Loja não tem assinatura própria: ela herda o acesso da Conta. Se uma Loja está bloqueada, o que resolve é o pagamento da Conta.',
      'Liberação manual concedida pelo Superadmin também abre o sistema, sem assinatura ativa, e vale para a Conta inteira.',
      'Esta aba é só do Gerente: quem assina é a Conta, e Gestor e Atendente pertencem a uma Loja, que não contrata nada. Bloqueados, eles veem a tela sem preço e sem botão, com o recado de falar com você. Não adianta pedir que "assinem por lá".',
      'Lojas adicionais são contratadas aqui, e o jeito muda conforme o momento: antes de assinar elas entram junto no checkout; depois de assinar, elas são somadas à assinatura que já existe e a diferença cai na próxima fatura, proporcional ao que falta do mês.',
      'Por aqui só dá para aumentar as Lojas extras. Para reduzir as Lojas extras, escreva para contato@convoflow.com.br.',
      'Atendentes adicionais (vagas além das 2 de cada Loja) não são contratados aqui: fale com o ConvoFlow (contato@convoflow.com.br). Combinado o preço, eles entram na mesma assinatura, somados ao plano. Vaga dada no meio do mês entra proporcional na próxima fatura; no teste grátis, nada é cobrado até o fim do teste. Se a Conta tiver atendentes adicionais antes de assinar, o checkout já os inclui.',
      'Se o sistema não abre para todo o time ao mesmo tempo, o problema é aqui, não é permissão de usuário.',
      'Os dados para a nota fiscal são da Conta e só o Gerente vê e altera. No resumo, o CPF ou CNPJ aparece mascarado. Para corrigir, clique em "Alterar": vale para as próximas cobranças, não muda as que já foram feitas.',
      'Se a busca do CEP não responder, preencha o endereço à mão: o sistema confere a cidade pela lista oficial do IBGE ao salvar. CNPJ com letras (os novos, emitidos desde 2026) é aceito.',
      'Desde 07/12/2026 o governo recusa a nota quando a cidade do endereço não é a do cadastro do CPF ou do CNPJ na Receita. Com CNPJ, ao salvar o sistema consulta a cidade na Receita; se for outra, o quadro avisa "Na Receita, este CNPJ está em" a cidade de lá, com o botão "Usar o endereço da Receita", que preenche o formulário para você conferir e salvar. Com CPF não existe essa consulta: a caixa "Confirmo que esta é a cidade do meu CPF na Receita Federal" é obrigatória e se desmarca quando você troca a cidade.',
      'Se a nota de um pagamento não sair por causa da cidade, você recebe um aviso no sino e o quadro dos dados mostra "A nota fiscal do pagamento de" e a data, em vermelho. Corrija o endereço (ou confirme a cidade do CPF) e clique em "Salvar alterações": a nota sai sozinha em alguns minutos. Se você mudou de cidade e a Receita ainda tem a antiga, atualize o cadastro na Receita primeiro.',
      'Conta com liberação manual não paga e não precisa preencher os dados para a nota fiscal. Se ela decidir assinar, o checkout pede os dados do mesmo jeito.',
      'O Superadmin vê os dados para a nota fiscal e as cobranças da Conta, mas não altera nada.',
      'A coluna "Nota fiscal" só aparece depois que a nota fiscal entra no ar; até lá a lista mostra só os pagamentos. A nota é emitida sozinha, alguns minutos depois do pagamento, e chega no email cadastrado nos dados para a nota fiscal, com o PDF anexado e um link que vale 7 dias. Depois disso, baixe o PDF e o XML pela própria lista.',
      'Reembolso total cancela a nota sozinho. Em reembolso parcial, ou se a nota aparecer como "Cancelar à mão", fale com o ConvoFlow (contato@convoflow.com.br).',
      ...(API_ADDON_RELEASED
        ? [
            'Para parar a API, clique em "Desligar a API" no cartão "API e integrações" e confirme. O valor sai da fatura seguinte, sem crédito, e as chaves funcionam até o fim do mês já pago; o cartão mostra até quando. "Ligar de novo" volta a contratar. Numa Conta liberada pelo ConvoFlow, o cartão diz que a API é liberada por ele.',
          ]
        : []),
    ],
    category: 'tela',
    area: 'Configuração',
  },
  // A tela de bloqueio (PaywallScreen). Não é rota: aparece no lugar do sistema
  // inteiro. Montada na própria tela, sem o link para a Ajuda (o bloqueio cobre
  // /dashboard/help). Vale para todo cargo; o texto diz o que muda por cargo.
  'page:paywall': {
    title: 'Tela de bloqueio e teste grátis',
    whatItDoes:
      'É a tela que aparece no lugar do sistema quando a Conta não tem acesso liberado. O que ela mostra muda com o seu cargo e com a história da Conta.',
    howToConfigure: [
      ...(TRIAL_OFFER_ENABLED
        ? [
            `Gerente de uma Conta que nunca assinou: a tela oferece o teste grátis de ${TRIAL_DAYS} dias. Leia o quadro antes de clicar: hoje você não paga nada; ali estão a data e o valor da primeira cobrança e como cancelar antes. Clique em "Começar teste grátis" e cadastre o cartão no Stripe.`,
            'Gerente de uma Conta que já assinou e voltou a travar: a tela mostra o plano, o preço e "Assinar agora". Não há teste de novo: a Conta que já assinou não ganha outro.',
            'O teste grátis vale uma vez por CNPJ ou CPF. Se o documento dos dados da nota já teve teste em outra Conta, a tela avisa e mostra "Assinar agora": a cobrança começa no mesmo dia.',
          ]
        : [
            'Gerente: a tela mostra o plano, o preço e "Assinar agora". O cartão é cadastrado no Stripe, e a cobrança começa no mesmo dia.',
          ]),
      ...(BOLETO_NA_AJUDA
        ? [
            'Gerente: em "Como você quer pagar?", escolha "Cartão" ou "Boleto". Com boleto o preço é o mesmo, não há teste grátis e o sistema abre quando o pagamento é confirmado, em até 1 dia útil. Se já existe um boleto em aberto, a tela mostra o boleto, com "Copiar" e "Gerar novo boleto" quando ele venceu.',
          ]
        : []),
      'Gerente: antes do botão, preencha o quadro "Dados para a nota fiscal" (CPF ou CNPJ, nome ou razão social, CEP e o resto do endereço, e o email que recebe a nota) e clique em "Salvar dados". Sem eles o botão fica travado. O CEP preenche rua, bairro, cidade e UF; se a busca não responder, preencha à mão. A cidade tem de ser a do cadastro na Receita: com CPF, marque a caixa que confirma isso.',
      'De volta do Stripe, a tela mostra "Confirmando seu pagamento" e abre o sistema sozinha assim que o pagamento é confirmado, normalmente em segundos. Não assine de novo enquanto isso: seria uma segunda assinatura.',
      'Gestor e Atendente: a tela não tem preço nem botão. Quem assina é a Conta, e a Conta é do Gerente; fale com ele.',
      'Pagou em outra aba ou o suporte liberou seu acesso? Use o botão de reconferir acesso ("Já paguei, reconferir acesso"; no teste grátis, "Já cadastrei o cartão, reconferir acesso"), em vez de sair e entrar de novo.',
      'Gerente: embaixo de "não está ativa" a tela diz o motivo, por exemplo "A assinatura foi cancelada." ou "A assinatura foi suspensa porque o pagamento não foi concluído."',
      'Gerente de uma Conta cuja assinatura ainda existe, com mensalidade em aberto: a tela não oferece "Assinar agora". Clique em "Pagar o que está em aberto", que abre a página do Stripe da mensalidade, ou em "Atualizar cartão". O acesso volta quando o pagamento for confirmado. Uma assinatura nova é recusada enquanto a antiga existir, para não cobrar duas vezes.',
      `Gerente de uma Conta com a assinatura cancelada: "Assinar agora" cria uma assinatura nova, separada da antiga. A mensalidade que a antiga deixou em aberto continua devida, mas não é cobrada sozinha no cartão novo; para acertar, escreva para contato@convoflow.com.br.`,
    ],
    example: TRIAL_OFFER_ENABLED
      ? `Você criou a Conta ontem pelo site e hoje abre o sistema: aparece "Comece seu teste grátis de ${TRIAL_DAYS} dias", com a data da primeira cobrança. Você cadastra o cartão, volta do Stripe, vê "Confirmando seu pagamento" por alguns segundos e o sistema abre.`
      : 'O cartão da Conta foi recusado em todas as tentativas e a assinatura foi encerrada. Você abre o sistema, vê "Acesso bloqueado", clica em "Assinar agora", paga no Stripe e, de volta, vê "Confirmando seu pagamento" até o sistema abrir.',
    tips: [
      ...(TRIAL_OFFER_ENABLED
        ? [
            `Para cancelar durante o teste e não ser cobrado, ${COMO_CANCELAR_NO_TESTE}.`,
            `O quadro do teste lista os limites de uso dele (hoje, até ${LIMITES_PADRAO.teste_lojas} Lojas, ${LIMITES_PADRAO.teste_numeros} números de WhatsApp, ${LIMITES_PADRAO.teste_mensagens_dia} mensagens por dia e campanhas de ${LIMITES_PADRAO.teste_contatos_campanha} contatos). ${LIMITE_DO_TESTE_FIM}`,
          ]
        : []),
      'Se "Confirmando seu pagamento" passar de dois minutos, a própria tela avisa. Nada se perdeu: reconfira em alguns minutos ou fale com o suporte.',
      'Voltou do Stripe sem terminar? A tela avisa que nada foi cobrado, e o botão continua lá.',
      'Se a tela não conseguir ler a cobrança da Conta, ela mostra o erro e "Tentar de novo", e não "Assinar agora": sem essa leitura não dá para saber se já existe um boleto, e assinar de novo cobraria duas vezes.',
      'A Loja não assina nada: ela herda o acesso da Conta. Por isso o preço e a oferta aparecem só para o Gerente.',
      'O Superadmin nunca vê esta tela.',
      'Sem acesso, o bloqueio vale no servidor também, não só nesta tela. Ninguém da Conta cria Loja, liga número, envia mensagem, dispara campanha ou convida gente, nem chamando o sistema por fora. O Superadmin continua alcançando a Conta.',
      'Os dados não somem: ficam guardados para quando a Conta voltar. Enquanto isso, o sistema não abre para ninguém. Só o Gerente vê a tela de pagamento e o botão "Já paguei, reconferir acesso". As mensagens dos clientes continuam chegando e ficam guardadas.',
      'Enquanto a Conta está sem acesso, nada sai sozinho: chatbot, automação, campanha, follow up, relatório agendado e webhook param. Campanha em andamento fica pausada e volta quando você clicar em "Retomar". Envio agendado de follow up fica parado e sai quando a Conta voltar.',
    ],
    category: 'tela',
    area: 'Configuração',
  },
  // A tela de bloqueio de Conta de cliente de Revenda (F5, BloqueioDaRevenda).
  // Montada só nela; fora da página de Ajuda (oculta): só quem é cliente de
  // Revenda vê esta tela, e o texto não cita preço, cobrança nem o ConvoFlow.
  'page:revenda': {
    title: 'Painel da Revenda',
    whatItDoes:
      'É onde a sua Revenda cuida dos clientes dela. Você cria a Conta de cada cliente e convida o Gerente dela, edita o nome e os dados fiscais, suspende e reativa a Conta, ajusta a sua marca, acompanha os seus domínios, vê a sua cobrança e cadastra o cartão. Você nunca vê conversas, contatos, mensagens, campanhas, automações, chatbots nem relatórios de dentro das Contas: isso é só do cliente.',
    howToConfigure: [
      'Na aba Clientes, clique em "Nova Conta". Escreva o nome da Conta, o email e o nome do Gerente do seu cliente e clique em "Continuar".',
      'Preencha os dados fiscais do cliente (CPF ou CNPJ, nome ou razão social, endereço e email da nota) e clique em "Criar Conta e enviar convite". O Gerente recebe o convite com a sua marca e cria a senha.',
      'Para mudar o nome ou os dados fiscais, clique em "Editar" na linha da Conta, ajuste e salve.',
      'Para parar uma Conta (cliente que não pagou você, por exemplo), clique em "Suspender" e confirme. Para voltar, clique em "Reativar".',
      'O Gerente ainda não aceitou o convite? Clique em "Reenviar convite" na linha da Conta: ele recebe o convite de novo, com a sua marca.',
      'Para trocar o email do Gerente, clique em "Trocar email do Gerente", escreva o novo email e envie. Se o convite ainda não foi aceito, ele vai para o email novo e o antigo deixa de valer. Se o Gerente já entra no sistema, chegam dois emails com a sua marca: um no email novo e outro no email de hoje do Gerente. A troca só vale quando os dois clicarem em "Confirmar".',
      'Na aba Marca, clique em "Editar marca" para trocar nome, logos, ícone, cores, suporte, site e o endereço dos seus Termos de Uso. Clique em "Salvar marca".',
      'Em "Termos de Uso da Revenda", escreva o endereço da página com os Termos da sua empresa, começando com https://. Os seus clientes aceitam os seus Termos, e é este link que aparece na tela de login da sua marca.',
      'Na aba Domínios, veja a situação de cada domínio e clique em "Ver e conferir domínios" para conferir na hora.',
      'Na aba Pagamento, veja o seu plano (o valor da marca mais o preço combinado por Conta ativa, com os valores de hoje), quantas Contas entram na cobrança, a próxima fatura e as faturas, cada uma com o link para abrir.',
      'Embaixo de cada fatura paga aparece a nota fiscal dela: "Nota esperando dados fiscais", "Nota aguardando emissão", "Nota emitida nº" (com o botão "PDF da nota") ou "Nota com erro", com o motivo embaixo.',
      'Clique em "Cadastrar cartão" (ou "Trocar cartão") na aba Pagamento. Abre a página segura do Stripe: digite o cartão e confirme. Você volta para o painel e as próximas cobranças usam esse cartão.',
      'Se aparecer "Fatura em aberto", troque o cartão se for o caso e clique em "Pagar agora". Quando o pagamento entra, a sua Revenda fica em dia e as suas Contas voltam na hora.',
      'Clique em "Dados da nota fiscal" na aba Pagamento para preencher CPF ou CNPJ, nome ou razão social, endereço e o email que recebe a nota da sua Revenda. Use o endereço do cadastro na Receita: a nota precisa sair com a cidade de lá. Com CPF, marque "Confirmo que esta é a cidade do meu CPF na Receita Federal". Clique em "Salvar dados".',
      'Na aba Equipe, clique em "Convidar login" para dar acesso a outra pessoa da sua Revenda, ou suspenda quem saiu.',
    ],
    tips: [
      'Conta suspensa por você: o cliente vê "Conta suspensa" com a sua marca e o seu suporte, nada é apagado e as mensagens dos clientes dele continuam chegando.',
      'Bloqueada por atraso: o pagamento da sua Revenda passou de 7 dias. Todas as Contas voltam na hora em que o pagamento é registrado. Seus clientes não ficam sabendo do atraso, só que o acesso está suspenso.',
      'Sem o link dos Termos de Uso da sua empresa, a marca fica desligada: os seus domínios abrem com a marca padrão e nenhuma Conta de cliente pode ser criada. Depois de salvar o link, a equipe do sistema liga a marca.',
      'Contas ativas são as que você não suspendeu. É o número que entra na sua cobrança.',
      'Conta criada no meio do mês entra na fatura seguinte e Conta suspensa sai da fatura seguinte. Nada é cobrado proporcional.',
      'Pagamento recusado no cartão deixa a sua Revenda em atraso: as suas Contas funcionam por 7 dias e param no dia 8. Pague a fatura em aberto antes disso.',
      'A nota fiscal sai em nome da sua Revenda, uma por fatura paga, com a taxa da marca e quantas Contas de cliente foram cobradas. Os seus clientes não recebem nota do sistema: quem cobra deles é você.',
      'Faltou algum dado fiscal? A nota não falha: ela espera, e o aviso no topo da aba Pagamento diz o que falta. Preencha em "Dados da nota fiscal" e a nota sai sozinha em alguns minutos.',
      'Com CNPJ, ao salvar o sistema consulta a cidade na Receita. Se for outra, a janela avisa "Na Receita, este CNPJ está em" a cidade de lá e mostra "Usar o endereço da Receita", que preenche o formulário para você conferir e salvar. Se a nota de uma fatura não sair por causa da cidade, o aviso vermelho no topo da aba Pagamento diz isso; corrija os dados e salve: a nota sai sozinha em alguns minutos.',
      'Cada Conta vem com 5 Lojas, os limites do plano padrão, sem teste grátis e sem cobrança para o seu cliente no sistema.',
      'Quem recebe o convite de Gerente passa a ver tudo dentro da Conta. Confira o email do seu cliente antes de criar.',
      'Enquanto uma troca de email espera confirmação, a linha da Conta diz o que falta. Os links valem por 3 dias; pedir outra troca cancela a anterior. Depois da troca, quem estava conectado com o email antigo sai e entra de novo com o novo email.',
      'Você não troca sozinho o email de um Gerente que já entra no sistema: sem a confirmação dele, nada muda. É o que garante que ninguém de fora da Conta entra nela.',
      'Ligar um domínio novo pode aparecer como pendente enquanto a equipe do sistema termina a configuração do servidor. Os domínios prontos continuam funcionando.',
      'Você não vê outra Revenda e não entra como cliente. O pagamento é registrado sozinho quando a fatura é paga ou recusada no cartão; o preço por Conta é combinado com a equipe do sistema.',
    ],
    category: 'tela',
    area: 'Revenda',
    oculta: true,
  },
  'page:paywall-revenda': {
    title: 'Acesso suspenso',
    whatItDoes:
      'É a tela que aparece no lugar do sistema quando o acesso da sua Conta está suspenso. Ela mostra com quem falar para liberar: o suporte da empresa que contratou o sistema para você. Quando foi essa empresa que suspendeu a sua Conta, a tela diz "Conta suspensa" e o nome dela.',
    howToConfigure: [
      'Veja no quadro da tela o nome da empresa e o contato de suporte: o email e, quando houver, o WhatsApp.',
      'Gerente: fale com esse suporte para liberar a Conta. Não há nada para assinar ou pagar nesta tela.',
      'Gestor e Atendente: fale com o Gerente da Conta ou com o mesmo suporte.',
      'Quando o suporte avisar que liberou, clique em "Reconferir acesso". O sistema abre em seguida, sem sair e entrar de novo.',
    ],
    tips: [
      'Nada é apagado enquanto o acesso está suspenso. As mensagens dos clientes continuam chegando e ficam guardadas.',
      'Enquanto isso, nada sai sozinho: chatbot, automação, campanha, follow up, relatório agendado e webhook param e voltam junto com o acesso.',
      'A liberação vale para a Conta inteira: todas as Lojas voltam juntas.',
    ],
    category: 'tela',
    area: 'Configuração',
    oculta: true,
  },
  // O boleto. Sub-tela: aparece no quadro "Pagamento por
  // boleto" da aba Assinatura e na tela de bloqueio. Na página de Ajuda desde
  // 2026-12-17, quando o boleto ligou para todos (src/lib/billing/boletoAjuda.ts).
  'page:boleto': {
    title: 'Pagamento por boleto',
    whatItDoes:
      'Você pode pagar a assinatura da Conta por boleto em vez de cartão. O preço é o mesmo. O boleto vale 5 dias, chega também por email e o acesso libera quando o pagamento é confirmado, em até 1 dia útil.',
    howToConfigure: [
      'Para assinar por boleto, na tela de bloqueio ou em Configurações › Assinatura, escolha "Boleto" em "Como você quer pagar?". No boleto não há teste grátis.',
      'Preencha e salve os dados para a nota fiscal (CPF ou CNPJ, nome e endereço). Eles são os dados do pagador do boleto. Sem eles o botão fica travado.',
      'Se tiver um cupom de desconto, digite no campo "Cupom de desconto (opcional)". Depois clique em "Gerar boleto".',
      'Na tela do boleto estão o valor, o vencimento e o código. Clique em "Copiar" e cole no app do banco, ou use "Abrir boleto" e "Baixar PDF".',
      'Depois de pagar, clique em "Já paguei, reconferir acesso". O sistema abre assim que o banco confirma, em até 1 dia útil.',
      'Todo mês o boleto da mensalidade chega por email no dia da renovação, com 5 dias para pagar. Em Configurações › Assinatura, o quadro "Pagamento por boleto" diz a situação: "Boleto aguardando pagamento", "Boleto vencido, gere um novo", "Boleto não gerado", "Acesso bloqueado por falta de pagamento" ou "Pago". "Ver boleto" mostra o código de novo.',
      'Venceu sem pagar? Clique em "Gerar novo boleto": sai outro, que vale 5 dias. O dia do bloqueio não muda, porque conta do vencimento da mensalidade. Pague antes da data de bloqueio que aparece no quadro.',
      'Apareceu "Boleto não gerado"? Leia a mensagem. Se for um dado seu, ela diz qual campo conferir (CPF ou CNPJ, CEP, estado, cidade, endereço, nome ou email): corrija nos dados para a nota fiscal, salve e clique de novo. Se não for, ela diz que o problema não é nos seus dados, e nossa equipe já recebeu o aviso.',
      'Se o boleto da mensalidade não for gerado no dia da renovação, você recebe um email e um aviso no sino com o vencimento e a data do bloqueio. Abra Configurações › Assinatura, confira os dados para a nota fiscal, salve e clique em "Gerar novo boleto". O prazo até o bloqueio conta do vencimento da mensalidade, com ou sem boleto.',
    ],
    example:
      'A mensalidade vence dia 10 e você não pagou. Dia 11 o quadro mostra "Boleto vencido, gere um novo" e "Faltam 3 dias para o bloqueio". Você clica em "Gerar novo boleto", copia o código, paga no app do banco e o quadro muda para "Pago".',
    tips: [
      'Prazo: a Conta funciona até 3 dias depois do vencimento. À 0h do 4º dia o acesso é bloqueado, para todas as Lojas. Pagar, mesmo atrasado, libera de novo sozinho, enquanto a assinatura não tiver sido cancelada.',
      'Com mais de um boleto de mensalidade em aberto, o acesso só volta quando todos forem pagos. A tela mostra um por vez: pague o primeiro e o próximo aparece no lugar dele.',
      'Com um boleto da mensalidade vencido, Lojas adicionais, atendentes extras, API e Agentes de IA ficam travados até o pagamento: o valor novo entraria num boleto atrasado.',
      'Se o primeiro boleto, o da assinatura, vencer sem pagamento, nada é cobrado. Em até 1 dia útil você pode assinar de novo, com cartão ou outro boleto.',
      'A nota fiscal sai depois que o pagamento é confirmado, como no cartão.',
      'Os lembretes por email, 2 dias antes e no dia do vencimento, param quando a Conta é bloqueada: a partir daí chega um email só, o de bloqueio. Se a nossa equipe liberou a Conta, o email de bloqueio não sai.',
      'Só o Gerente da Conta vê e paga o boleto. Gestor e Atendente não veem nada disso; se a Conta for bloqueada, eles veem a tela de bloqueio e falam com o Gerente.',
      'Quer cancelar com uma mensalidade em aberto? Primeiro pague o boleto: com pagamento pendente o botão "Cancelar assinatura" não aparece, e volta quando o pagamento for confirmado.',
      'Com o boleto do mês aguardando pagamento, ainda no prazo, o botão "Cancelar assinatura" aparece. O aviso diz que esse boleto continua devido, a data do bloqueio se ele não for pago, e que depois do fim do período nada novo é cobrado.',
    ],
    category: 'tela',
    area: 'Configuração',
    minRole: 'gerente',
    capacidade: 'billing.manage',
    oculta: !BOLETO_NA_AJUDA,
  },
  // 'page:settings-notifications' saiu em 2026-10-25 junto com a aba (achado
  // 113 do checkup): a preferência era gravada e nada a lia.
  'page:settings-security': {
    title: 'Configurações › Segurança',
    whatItDoes:
      'Troca a senha que você usa para entrar e cadastra o código do celular na entrada. Antes de trocar a senha, o sistema confere a sua senha atual (e o código do celular, se você cadastrou um). Depois da troca, todos os outros aparelhos e navegadores em que você estava conectado saem da sua conta; este aqui continua conectado. Com um celular cadastrado, a entrada pede a senha e depois um código de 6 dígitos que muda a cada 30 segundos no aplicativo do celular: quem descobrir a sua senha não entra sem ele. Quem vê o quê não muda: isso é definido pelo cargo, em Equipe.',
    howToConfigure: [
      'Para trocar a senha, digite a sua senha atual.',
      'Digite a nova senha, com pelo menos 8 caracteres e diferente da atual. Senha que já apareceu em vazamento de outros sites é recusada, mesmo longa: escolha uma que você não usa em lugar nenhum.',
      'Repita a nova senha. Se você tem celular cadastrado, digite também o código que está aparecendo no aplicativo.',
      'Clique em "Salvar nova senha". Uma mensagem acima do botão confirma a troca e avisa que os outros aparelhos saíram.',
      'Para cadastrar o celular, instale no celular um aplicativo autenticador (Google Authenticator, Microsoft Authenticator ou outro). Em "Código do celular na entrada", dê um nome ao aparelho e clique em "Cadastrar celular".',
      'No aplicativo, toque em adicionar e leia o QR Code da tela (ou digite a chave que aparece embaixo dele). Digite o código de 6 dígitos que o aplicativo mostrar e clique em "Confirmar celular".',
      'Cadastre também um segundo aparelho com "Cadastrar outro celular": o código de qualquer um deles serve para entrar.',
    ],
    example:
      'Você emprestou a senha para alguém resolver algo no sistema. Troque logo depois: o celular ou o computador dessa pessoa sai da sua conta na hora.',
    tips: [
      'Esqueceu a senha atual? Saia do sistema e use "Esqueci minha senha" na tela de login. Com celular cadastrado, a nova senha só é criada depois do código dele.',
      'Perdeu o celular ou trocou de aparelho sem passar o aplicativo? Entre com o código do segundo aparelho e remova o perdido em "Remover". Sem nenhum dos dois, peça a quem administra a sua equipe para falar com o suporte (contato@convoflow.com.br): conferimos quem é você e removemos o celular antigo.',
      'Superadmin: o código do celular vai ser obrigatório para o seu cargo. Cadastre dois aparelhos antes disso.',
      'A entrada, a troca de senha e o "Esqueci minha senha" passam por uma verificação "não sou um robô". Se ela não carregar, desligue o bloqueador de anúncios na página ou tente outro navegador.',
      'Por segurança, a sessão termina sozinha depois de 7 dias sem usar o ConvoFlow ou 30 dias desde a última entrada. A tela de entrar diz isso, e o que você estava escrevendo aparece lá para copiar.',
      'Se aparecer "A senha atual não confere", confira se o Caps Lock está ligado.',
      'Senha longa protege mais que senha complicada.',
      'Para remover o acesso de quem saiu do time, vá em Equipe. Trocar a sua senha não afeta o login das outras pessoas.',
      'Para sair, clique na sua foto (ou nas suas iniciais), no canto de cima, e em "Sair". Você sai deste navegador e dos outros aparelhos, e o que este navegador guardou das suas telas é apagado: num computador dividido, quem entra depois não vê nada seu.',
      'Sem internet, "Sair" tira você só deste navegador e a tela de login avisa isso. Quando a internet voltar, entre e clique em "Sair" de novo para sair também dos outros aparelhos.',
    ],
    category: 'tela',
    area: 'Configuração',
  },
  'page:settings-integrations': {
    capacidade: 'store.admin',
    title: 'Configurações › Avisos para sistemas',
    whatItDoes:
      'Avisa outro sistema seu (uma planilha pelo Make ou pelo n8n, um CRM) no instante em que algo acontece no ConvoFlow. Em vez de alguém copiar contato na mão, o outro sistema recebe sozinho. Esse aviso automático também é chamado de webhook.',
    howToConfigure: [
      'Gerente: em "Loja", escolha a Loja do aviso, ou "Todas as Lojas" para criar o mesmo aviso em cada Loja. O Gestor cria sempre na própria Loja.',
      'Dê um nome ao aviso e cole em "Endereço do outro sistema" o endereço que vai receber os avisos (no Make, o do Custom webhook).',
      'Em "Avisar quando", marque só o que interessa. Para mandar cada contato novo para uma planilha, marque só "Lead novo".',
      'Se quiser, preencha a "Senha de conferência (opcional)". Com ela, cada aviso chega assinado no cabeçalho X-[[ConvoFlow]]-Signature (sha256 do corpo com a senha). O Make e o n8n funcionam sem ela.',
      'Deixe "Aviso ligado" marcado e clique em "Criar aviso".',
      'Clique em "Enviar aviso de teste" no aviso. Em segundos aparece "Aceito" ou "Não aceito", com o motivo, e o envio entra em "Últimos envios".',
    ],
    example:
      'Uma pessoa vê o anúncio e escreve pela primeira vez no WhatsApp da Loja. O Make recebe o Lead novo com data, nome, telefone e a primeira mensagem, e acrescenta uma linha na planilha do gestor de tráfego.',
    tips: [
      'Se aparecer "Não foi possível carregar os avisos cadastrados" (ou "as Lojas da Conta"), clique em "Tentar de novo". Enquanto a lista não carrega, o formulário de novo aviso não aparece: assim você não cadastra de novo um aviso que já existe.',
      '"Lead novo" sai uma vez só, na primeira mensagem de quem nunca falou com a Loja. Contato cadastrado à mão, importado ou aberto em "Nova conversa" não conta, nem se a pessoa responder depois. Contato criado por mensagem que a Loja mandou pelo celular do número conta: o Lead novo sai quando a pessoa responde pela primeira vez. Traz exatamente: data_entrada (DD/MM/AAAA HH:MM, horário de Brasília), data_entrada_iso, lead_id, nome, telefone (só algarismos, com 55 e DDD), primeiramensagem e loja.',
      'O nome vem do perfil do WhatsApp da pessoa, no número oficial, no WAHA e na Evolution, e é gravado no contato quando ela escreve. Nome que a Loja já digitou nunca é trocado. Se a pessoa não tem nome no perfil, o campo nome chega vazio.',
      '"Entra um contato novo" continua igual: sai para todo contato criado, inclusive à mão, com a ficha inteira do contato.',
      '"Enviar aviso de teste" manda um Lead novo com dados de mentira (Contato de teste do [[ConvoFlow]]). Funciona mesmo com o aviso desligado. No máximo 5 testes por minuto em cada aviso.',
      'Em "Últimos envios" ficam os 10 envios mais recentes do aviso: quando, o quê, se foi aceito ou falhou e quantas tentativas. O envio que falhou ganha "Reenviar": depois de corrigir o endereço, clique, confirme, e ele sai de novo em instantes, com mais 5 tentativas. O envio de teste não é reenviado: use "Enviar aviso de teste" de novo.',
      'Os avisos saem em até 5 minutos depois do acontecimento. Se o outro sistema responder com erro ou demorar mais de 10 segundos, o ConvoFlow tenta de novo, até 5 vezes, em cerca de 25 minutos. Se as 5 falharem, o Gestor da Loja e o Gerente recebem um alerta no sino (no máximo um a cada 6 horas por aviso), e aquele envio só sai de novo pelo "Reenviar".',
      'Endereço de rede interna, endereço que não existe e endereço que redireciona para outro lugar são recusados. Use o endereço final que o outro sistema mostra.',
      'Cada aviso é de uma Loja e só recebe o que acontece nela: o contato de uma Loja nunca vai para o endereço de outra. O Gerente vê e mexe nos avisos de todas as Lojas da Conta; o Gestor, só nos da Loja dele.',
      'Remover um aviso pede confirmação: o endereço para de receber na hora, e o sistema que dependia dele deixa de ser avisado.',
      'Isto é saída de dados. Receber mensagem do WhatsApp é a outra ponta, em Números de WhatsApp.',
      'O Atendente não vê esta aba: um aviso pode levar as mensagens da Loja inteira, inclusive as que o atendente não enxerga.',
      'Se a Conta ficar sem acesso, os avisos deixam de ser entregues, e o que acontecer nesse período não é reenviado depois.',
    ],
    category: 'tela',
    area: 'Configuração',
  },
  'page:settings-api': {
    minRole: 'gerente',
    oculta: !API_ADDON_RELEASED,
    title: 'Configurações › Chaves de API',
    whatItDoes:
      'Cria as chaves que deixam outro sistema ler os dados da sua Conta: uma planilha, um painel, o n8n. A chave é a senha desse acesso. Quem tem a chave lê o que você permitiu, e nada além.',
    howToConfigure: [
      `Antes da primeira chave, ligue a API da Conta: em Configurações › Assinatura, no cartão "API e integrações", clique em "Ligar a API" (o botão mostra o preço por mês). Enquanto ela estiver desligada, "Nova chave" fica cinza e o aviso da tela tem o link direto para Assinatura.`,
      'Clique em "Nova chave" e dê um nome que diga onde ela vai ser usada, por exemplo Painel de vendas (até 60 letras).',
      'Marque o que a chave pode ler: contatos, conversas, funil, equipe e métricas já vêm marcados. O histórico das conversas (o texto das mensagens) e as fotos, áudios e documentos vêm desmarcados. Marque só se o serviço realmente precisar.',
      'Fotos, áudios e documentos só funcionam junto com o histórico das conversas. Eles chegam por links que valem 15 minutos.',
      'Em "Lojas", deixe "Todas as Lojas" ou escolha só as Lojas que essa chave pode ver.',
      'Escolha a validade: 30 dias, 90 dias (o padrão) ou 1 ano. Quando vence, a chave para de funcionar e você cria outra.',
      'Leia e marque a confirmação, depois clique em "Criar chave".',
      'Na janela "Sua chave está pronta", clique em "Copiar chave", guarde num lugar seguro e clique em "Já guardei a chave". Ela aparece uma única vez: se perder, revogue e crie outra.',
      'Para usar, o outro sistema chama https://api.convoflow.com.br com a chave. O passo a passo para quem programa está em "Ver a documentação", ao lado do endereço.',
      'Para cortar um acesso, clique em "Revogar" na linha da chave e confirme em "Revogar chave". Vale na hora e não dá para desfazer.',
    ],
    example:
      'Você cria a chave Painel de vendas só com Contatos, Funil e Métricas, para as Lojas do Centro e da Zona Sul, com validade de 90 dias. O painel passa a mostrar o funil sem ninguém copiar planilha, e não enxerga nenhuma mensagem.',
    tips: [
      'Se o estado da API ou as chaves não carregarem, a aba diz isso, com "Tentar de novo", em vez de oferecer "Ligar a API" ou dizer que não há chave.',
      'Cada chave aceita 60 pedidos por minuto, e a Conta inteira, 5.000 por dia. O dia da API vira à meia noite UTC, às 21h de Brasília, e não à meia noite de Brasília como o limite das campanhas. Passou disso, o serviço recebe um aviso de limite e tenta de novo depois.',
      'A Conta pode ter até 10 chaves em uso, e o topo da aba mostra quantas estão em uso ("3 de 10 chaves em uso"). Chave vencida ou revogada não conta.',
      'O selo de cada chave diz como ela está: "Ativa"; "Suspensa (API desligada)", que volta sozinha quando a API é ligada de novo; "Dono inativo", quando quem criou a chave saiu da Conta, foi suspenso ou deixou de ser Gerente, e aí ela parou de vez (revogue e crie outra); "Expirada"; "Revogada".',
      'Em cada linha você vê o prefixo da chave, as permissões, as Lojas, quando expira e o último uso, com o endereço de rede de onde veio. Uso que você não reconhece é motivo para revogar.',
      'Se a API for desligada na Conta, as chaves ficam suspensas, não apagadas. Ao ligar de novo elas voltam a funcionar.',
      'A chave dá acesso aos dados dos seus clientes. Não cole em conversa, email ou arquivo que outras pessoas leem.',
      'Esta aba é só do Gerente.',
    ],
    category: 'tela',
    area: 'Configuração',
  },
  'page:notifications': {
    title: 'Notificações',
    whatItDoes:
      'São os mesmos avisos do sino do topo, com mais espaço: a tela mostra os 200 mais recentes, e o sino só os 50 últimos. Serve para recuperar o que passou enquanto você estava em outra coisa.',
    howToConfigure: [
      'Clique no aviso para ir direto ao que o originou. Ao clicar, ele fica marcado como lido.',
      'Use o ✓ ao lado de um aviso para marcar só aquele como lido, ou "Marcar todas como lidas" quando a lista virar ruído.',
      'Ainda não dá para escolher quais avisos receber: todos os avisos do seu cargo chegam no sino e aqui.',
    ],
    example:
      'Você volta do almoço com 12 avisos, marca todos como lidos e vai direto às Conversas, que é onde o cliente está esperando.',
    tips: [
      'Se o sino não conseguir ler as notificações, ele diz isso, com "Tentar de novo", em vez de "Nenhuma notificação".',
      'Os avisos são seus: marcar como lido não muda nada para o resto do time.',
      'Aviso lido não resolve o atendimento: a conversa sem resposta continua na tela de Conversas.',
      '"Conversa transferida para você" com a frase "não respondeu em X min de funcionamento" é a regra de tempo sem resposta da Loja agindo: o cliente já está esperando. "Conversa sem resposta precisa de você" chega só ao Gestor e ao Gerente, quando a regra bateu no máximo de transferências ou não tem mais para quem transferir, uma vez só, até alguém responder.',
      'Superadmin: os avisos "Política do WhatsApp foi atualizada" e "Monitor de política com problema" vêm da conferência semanal das regras do WhatsApp; a explicação está na ajuda da Administração.',
    ],
    category: 'tela',
    area: 'Configuração',
  },

  // ---------------------------------------------------------- Telas: Equipe
  'page:team': {
    // 'gestor', nao 'gerente': desde 2026-08-18 a rota /dashboard/team tambem
    // abre para o Gestor, que administra a equipe da propria Loja.
    minRole: 'gestor',
    title: 'Equipe',
    whatItDoes:
      'É onde a Conta ganha Lojas e as Lojas ganham gente. Como Gerente, você cria a Loja aqui e convida quem vai trabalhar nela; como Gestor, você convida os Atendentes da sua Loja. ' +
      (PUBLIC_SIGNUP_ENABLED
        ? 'Convidar por aqui é o jeito de alguém entrar na SUA Conta: o cadastro pelo site sempre cria uma Conta nova, separada da sua.'
        : 'Convidar por aqui é o único jeito de alguém entrar no ConvoFlow: não existe cadastro público.'),
    howToConfigure: [
      'Como Gerente, crie a Loja em "Nova Loja" antes de convidar: Gestor e Atendente sempre pertencem a uma.',
      'Confira o contador ao lado do botão (por exemplo, 2 de 5 Lojas): é quanto do seu plano já foi usado.',
      'Confira também a linha "Atendentes: 1 de 2" embaixo de cada Loja: são as vagas de atendente dela. Convite pendente aparece ali e ocupa vaga até a pessoa aceitar ou você cancelar.',
      'Use "Abrir" na lista de Lojas para colocar uma delas em foco e trabalhar dentro dela.',
      'Para mudar o nome de uma Loja, clique no lápis ao lado dela, digite o nome novo e clique em "Salvar nome". Como Gerente, você renomeia qualquer Loja da sua Conta; como Gestor, só a sua, no cartão "Sua Loja". Atendente não renomeia.',
      'Clique em "Convidar" e preencha Nome, Sobrenome e Email (o email é o login). Os obrigatórios têm asterisco, e enquanto falta algum o botão "Enviar convite" fica cinza e a janela diz o que falta.',
      'Escolha o "Cargo": ele define o que a pessoa vê e o que pode fazer, e o cartão embaixo lista o que o cargo pode e não pode. Como Gerente, escolha também a "Loja"; como Gestor, o convite entra na sua Loja.',
      'Clique em "Enviar convite". A pessoa aparece na lista com a situação "Pendente" e passa a "Ativo" quando cria a senha.',
      'Quem sai do time deve ter o acesso removido no mesmo dia: no menu de Ações da pessoa, "Suspender" (dá para reativar) ou "Excluir" (de vez).',
      'Para corrigir o nome de alguém, abra o menu de Ações da pessoa, clique em "Editar", ajuste Nome e Sobrenome e clique em "Salvar nome". Como Gerente, você edita qualquer pessoa da Conta; como Gestor, os Atendentes da sua Loja. O seu próprio nome se muda em Configurações › Perfil.',
    ],
    example:
      'Você abre a segunda unidade: cria a Loja "Filial Norte", convida um Gestor para ela e depois os corretores como Atendentes, cada um com o login próprio, em vez de todos usarem o mesmo acesso.',
    tips: [
      'Se a equipe ou as Lojas não carregarem, a tela diz isso, com "Tentar de novo", e o contador de vagas some até a leitura dar certo. Uma falha nunca aparece como "ninguém na equipe".',
      'Os cargos vão de Atendente (atende) a Gestor (administra a Loja) e Gerente (administra várias Lojas).',
      'Loja nova já nasce com acesso: ela herda o da sua Conta. Quem você convidar entra direto, sem precisar de liberação separada para cada Loja.',
      'A coluna "Loja" diz onde cada pessoa trabalha, e "Ver detalhes" no menu de Ações abre o resto: telefone, último acesso e o que o cargo dela alcança.',
      'O convite chega por email com um botão e um código de 6 dígitos, e vale por 1 hora. Quando a pessoa usa um, o outro deixa de valer. Quem perdeu o prazo, ou esqueceu a senha, resolve sozinho pelo "Esqueci minha senha" da tela de login: recebe um código novo e cria a senha. Um pedido por minuto: pedir de novo antes disso, ou passar do limite de emails, mostra "Muitas tentativas. Espere alguns minutos e tente de novo." e nada é enviado. Você também pode disparar pelo "Redefinir senha" no menu de Ações.',
      'O plano Gerente inclui 5 Lojas. Quando elas acabam, "Nova Loja" fica cinza e o motivo aparece ao passar o mouse. Lojas adicionais são contratadas em Configurações › Assinatura.',
      'Cada Loja tem 1 Gestor e 2 vagas de Atendente, inclusive as Lojas adicionais. O Gestor não ocupa vaga de Atendente. Ocupam vaga quem está ativo e o convite pendente; quem está suspenso não. Para ter mais Atendentes em uma Loja, fale com o ConvoFlow: contato@convoflow.com.br. O atendente adicional é cobrado por mês, junto com o plano, ao preço combinado.',
      'Com a Loja cheia, a janela de convite avisa assim que você escolhe "Atendente" e a Loja, e não deixa enviar. Para abrir vaga: cancele um convite pendente ("Cancelar convite" no menu de Ações) ou suspenda alguém.',
      'Cada Loja tem um lugar de Gestor só. Gestor suspenso ou com convite pendente ainda ocupa esse lugar: para pôr outro, exclua o antigo ou cancele o convite. Se não fizer isso, o convite é recusado com "Esta loja já possui um gestor.".',
      '"Reativar" só funciona se a Loja tiver vaga: a pessoa volta a ocupar uma. Quem foi excluído não volta por "Reativar"; para essa pessoa voltar, convide de novo.',
      'Com a distribuição automática ligada (Configurações › Distribuição e transferência), quem entra na Loja recebe a própria fatia sozinho e quem sai é removido dela: as fatias se refazem em divisão igual, preservando quem estava em 0 %. Quem sai FICA com as conversas que já tinha; use a pílula "Responsável indisponível" em Conversas para movê-las.',
      'Como Gerente esta tela mostra as Lojas da sua Conta e as pessoas delas; como Gestor, mostra a sua Loja e as pessoas dela, e o convite já entra nela. Você não escolhe Loja, porque só tem a sua.',
      'Renomear muda só o nome: equipe, números de WhatsApp, conversas, histórico e o plano da Loja continuam como estão. O nome novo aparece na hora para você; quem já está com a tela aberta vê depois de recarregar a página.',
      'Login compartilhado quebra relatório por pessoa e apaga o histórico de quem atendeu o quê.',
      'Suspender corta o acesso na hora: a pessoa não consegue mais entrar (na tela de login ela vê "Acesso suspenso", com o pedido de falar com quem administra a equipe), e uma tela que ela deixou aberta para de mostrar conversas e de enviar mensagens. Quem está abaixo dela (os Atendentes de um Gestor suspenso) é suspenso junto. "Reativar" devolve tudo como era, mas só para a pessoa escolhida: quem foi suspenso junto precisa ser reativado um por um.',
      'Suspender, Excluir, Cancelar convite e Redefinir senha pedem confirmação antes: a janela diz o que acontece com a pessoa (e com quem está abaixo dela, no caso de um Gestor) e se dá para desfazer. "Reativar" não pergunta. Redefinir senha manda um email com o botão "Criar nova senha" e um código de 6 dígitos, que valem por 24 horas e por um uso; a senha atual continua valendo até ela trocar.',
      '"Excluir" (só para quem está Ativo ou Suspenso) tira o acesso de vez e libera a vaga de Atendente ou o lugar de Gestor. As conversas e mensagens da pessoa ficam. Quem está abaixo dela é SUSPENSO, não excluído. A pessoa continua na lista com a situação "Excluído", e só volta com um convite novo.',
      '"Editar" muda só o nome. O cargo, a Loja e a Conta de quem já entrou não mudam pela Equipe por enquanto. Cargo ou Loja errados: exclua e convide de novo, ou peça ao ConvoFlow.',
      'Se a Conta ficar sem acesso, não dá para convidar nem mudar a equipe. Quem já está na Conta segue com o login, e vê a tela de bloqueio.',
      `No teste grátis a Conta cria até ${LIMITES_PADRAO.teste_lojas} Lojas (o ConvoFlow pode ajustar). A terceira é recusada com o aviso do limite. ${LIMITE_DO_TESTE_FIM}`,
    ],
    category: 'tela',
    area: 'Equipe',
  },
  'page:store-comparison': {
    minRole: 'gerente',
    title: 'Comparar Lojas',
    whatItDoes:
      'Coloca as Lojas da sua Conta na mesma tabela para você achar a que está fora da curva. É a tela de quem responde por mais de uma operação e precisa decidir onde entrar primeiro.',
    howToConfigure: [
      'Leia a coluna que importa no seu momento: contatos (entrada), conversas (atendimento) ou mensagens (volume).',
      'Procure a Loja com muitos contatos e poucas conversas: é onde tem contato entrando e ninguém atendendo.',
      'Entre nessa Loja por "Escolher Loja", no topo, para investigar o caso.',
    ],
    example:
      'Duas Lojas com 300 contatos cada: a primeira tem 280 conversas e a segunda 90. O problema da segunda é atendimento, não geração de contato.',
    tips: [
      'Muitas mensagens com poucas conversas costuma ser campanha disparando sem ninguém responder as respostas.',
      'Os números são o total desde o início de cada Loja, sem período (a tela diz isso embaixo do título da tabela): Loja nova sempre parece menor. A linha "Total" soma todas.',
      'Se aparecer "Não foi possível carregar a comparação.", a leitura dos números falhou, não as Lojas: clique em "Tentar de novo".',
      'A tela é do Gerente. Gestor e Atendente enxergam apenas a própria Loja.',
      'Superadmin: a tela não fica no menu. Para usar, escolha uma Conta (não uma Loja) no seletor do topo e abra o endereço; sem Conta escolhida, ela pede para escolher.',
    ],
    category: 'tela',
    area: 'Equipe',
  },

  // ----------------------------------------------------------- Telas: Admin
  'page:admin': {
    minRole: 'superadmin',
    title: 'Administração',
    whatItDoes:
      'É a visão global do [[ConvoFlow]]: todas as Contas, quem está pagando e quem está liberado na mão. É o único lugar onde se abre acesso sem passar pelo pagamento.',
    howToConfigure: [
      'No menu, o grupo Admin tem quatro telas: Administração (este painel), Gestão de Usuários, Limites de uso e Ajustes de IA.',
      'Ache a Conta pela busca.',
      'Confira a situação de acesso antes de mexer: assinatura paga e liberação manual são coisas diferentes.',
      'Para liberar sem pagamento, use a liberação manual. Ela fica registrada com data e autor.',
      'Para corrigir uma pessoa, clique em editar na linha dela, ajuste e clique em "Salvar Alterações". Trocar o cargo pede confirmação, e por enquanto só vale entre Gestor e Atendente da mesma Loja. Qualquer outra troca (Atendente ou Gestor virando Gerente, Gerente virando Gestor ou Atendente, qualquer troca com Superadmin) mostra "Essa troca de cargo ainda não está disponível. Fale com o suporte do ConvoFlow." e não salva, até o redesenho da hierarquia.',
    ],
    example:
      'O cliente fecha contrato na sexta e o pagamento só cai na terça. Você libera manualmente para ele começar a usar e revoga se o pagamento não vier.',
    tips: [
      'Se os usuários ou as Contas não carregarem, os números do painel ficam em "—" e a lista diz "Não foi possível carregar", com "Tentar de novo". Uma falha nunca aparece como 0 ou "Nenhum usuário encontrado".',
      'Liberação manual é auditada: fica gravado quem liberou e quando.',
      'Superadmin não abre Conversas, Contatos, Funil, Chatbots, Campanhas, Follow ups, Automação nem Números de WhatsApp de NENHUMA Conta, nem escolhendo a Conta no seletor do topo. Por isso essas telas não aparecem no seu menu nem na busca (Ctrl+K); por um link salvo, mostram "Exclusivo para Lojas" com o caminho para o Dashboard e a Administração. É privacidade do dado do cliente, de propósito.',
      'Quando um cliente pedir ajuda numa dessas telas, você apoia por três lugares: a Ajuda (você lê toda a documentação, inclusive das telas que não abre), o Dashboard da Conta escolhida no seletor (só números, sem conversa) e a Administração (acesso liberado, cargo certo, usuário ativo). O que é dado operacional, só quem é da Loja vê; peça a ela um print.',
      'Revogar a liberação manual só fecha o sistema de uma Conta que não tem assinatura paga, em teste ou com pagamento pendente. Numa Conta assim, fecha na hora para todo o time, o Gerente incluído: ele vê a tela de "Acesso bloqueado" com o botão de assinar, e resolve sozinho pelo cartão se quiser. Numa Conta que paga, nada muda.',
      'Toda segunda às 9h (UTC), o [[ConvoFlow]] confere as páginas de política do WhatsApp. Se o texto mudou, o Superadmin recebe no sino "Política do WhatsApp foi atualizada", com o resumo e o botão "Ver política", e um email. Se a conferência falhou, chega "Monitor de política com problema", com "Ver página": nada foi anunciado e o texto guardado continua o mesmo.',
      'O bloqueio não alcança o superadmin. Você continua entrando em qualquer Conta, inclusive nas que acabou de revogar.',
    ],
    category: 'tela',
    area: 'Admin',
  },
  'page:admin-users': {
    minRole: 'superadmin',
    title: 'Gestão de Usuários',
    whatItDoes:
      'É a lista de todo mundo no sistema, de todas as Contas, não só do seu time, com o rastro de uso de cada pessoa: quando entrou, quando esteve com o [[ConvoFlow]] aberto pela última vez e quanto atendeu. Serve para achar alguém e para ver se a pessoa está usando o sistema de verdade.',
    howToConfigure: [
      'Abra pelo menu, no grupo Admin, em "Gestão de Usuários" (ou pela busca rápida).',
      'Busque pelo nome ou pelo telefone. A busca daqui não procura email: se você só tem o email, use a busca da tela Administração, que procura por nome e por email.',
      'Use os filtros de função e de status para estreitar a lista, por exemplo só os Atendentes suspensos.',
      'Leia "Visto por último" para saber se a pessoa está usando o sistema. Ele é mais fiel que "Último acesso".',
      'Abra "Ver detalhes" no menu de Ações para ver tudo da pessoa: Conta, conversas em 7 e 30 dias, IP e navegador do último login.',
      'Para trazer um cliente novo, clique em "Convidar usuário". Daqui sai só convite de Gerente, com o "Nome da Conta" que é criada junto.',
      'O menu de Ações de cada linha também tem "Editar" (só o nome), "Redefinir senha", "Suspender", "Reativar", "Cancelar convite" e "Excluir", com as mesmas regras e confirmações da Equipe.',
    ],
    example:
      'Chega um "não consigo entrar". Você busca o nome e vê "Visto por último: há 2 horas": a pessoa estava usando até agora há pouco, então o problema é desta tentativa, não de acesso bloqueado. Se fosse "há 40 dias", você olharia antes a assinatura da Conta.',
    tips: [
      'Se a lista de usuários não carregar, a tela diz isso, com "Tentar de novo", em vez de "nenhum usuário".',
      'Último acesso é a última vez que a pessoa ENTROU: digitou a senha, ou usou o botão ou o código de um email de convite ou de nova senha. Quem deixa o sistema aberto por semanas não entra de novo, então essa data pode parecer velha mesmo com a pessoa trabalhando todo dia.',
      'Visto por último é a última vez que o [[ConvoFlow]] esteve aberto na tela dela, com precisão de cerca de 1 hora. É a coluna para saber se a pessoa sumiu.',
      '"Nunca" quer dizer que a pessoa nunca entrou: convite ainda não aceito, por exemplo.',
      'Mensagens 7d / 30d e Última mensagem contam só o que a própria pessoa mandou pelo [[ConvoFlow]]. Robô, campanha e follow up automático não entram. A contagem começa em 21/09/2026, quando o sistema passou a guardar quem enviou cada mensagem: "—" quer dizer nenhuma desde essa data, não "nunca". Até 21/10/2026, os 30 dias ainda incluem dias anteriores a esse início.',
      'Nada aqui mostra o texto das mensagens nem o nome dos clientes: só datas e números. É a mesma regra que deixa as conversas fora do alcance do superadmin.',
      'IP e navegador do último login só aparecem para você, superadmin. Gerente e Gestor não veem os de ninguém, nem pela Equipe.',
      'Os registros de acesso (entradas, renovações de login, IP e navegador) são apagados sozinhos quando passam de 6 meses, toda madrugada, como diz a Política de Privacidade.',
      'Em tela menor, algumas colunas saem da tabela para caber; todas continuam em "Ver detalhes". No celular, cada pessoa vira um cartão com "Visto por último".',
      'Esta tela não muda o cargo de ninguém. O cargo é decidido no convite e só se troca no "Editar" da tela Administração, entre Gestor e Atendente da mesma Loja. Cargo errado é a causa mais comum de "essa tela não abre para mim", então confira aqui antes de investigar permissão.',
      PUBLIC_SIGNUP_ENABLED
        ? 'Há duas portas de entrada: o convite, feito aqui, e o cadastro pelo site, que cria uma Conta nova com um Gerente. Quem entra pelo site aparece também em Administração › Cadastros.'
        : 'Hoje o convite é a única porta de entrada. O cadastro pelo site está pronto, mas desligado: a aba Administração › Cadastros mostra a chave.',
    ],
    category: 'tela',
    area: 'Admin',
  },
  'page:admin-maintenance': {
    minRole: 'superadmin',
    title: 'Modo de manutenção',
    whatItDoes:
      'Fecha o [[ConvoFlow]] inteiro de uma vez (todas as Contas, todas as Lojas, todos os cargos) e mostra a eles uma tela com o motivo que você escreveu e a hora em que o sistema volta. Superadmins continuam entrando normalmente: é assim que você confere o conserto antes de destrancar a porta para os outros.',
    howToConfigure: [
      'Escreva o motivo pensando em quem vai ler: é o cliente que lê esse texto, na tela de bloqueio e também na tela de login.',
      'Preencha a "Previsão de retorno". Esse horário não é enfeite: é a hora em que o sistema abre sozinho.',
      'Para parar tudo agora, deixe o "Início" vazio e clique em "Ligar agora". Para marcar de madrugada, preencha o "Início" e clique em "Agendar".',
      'Confirme lendo o aviso até o fim: ao ligar agora, todo mundo cai na tela de manutenção em até um minuto.',
      'Enquanto estiver ligada, uma faixa âmbar fica no topo de todas as suas telas. "Desligar", na faixa, abre Administração direto na aba Configurações, onde fica este cartão. Agendada, a faixa é azul e o link "Ver ou cancelar" leva ao mesmo lugar.',
    ],
    example:
      'Você vai trocar uma tabela grande às 3h. Marca início 03:00 e previsão de retorno 04:00. Ninguém é bloqueado até as 3h; às 4h o sistema abre sozinho, mesmo que você tenha dormido.',
    tips: [
      'Se a configuração da manutenção não carregar, a tela mostra só o aviso, sem o formulário: assim nada é gravado por cima.',
      'Sem previsão de retorno, a manutenção fica ligada até alguém desligar na mão. É a única forma de esquecer clientes trancados durante a noite. Preencha o horário.',
      'Se a manutenção passar do horário marcado, os clientes voltam no meio dela. Estique a janela ANTES de o horário chegar: a faixa no topo mostra quanto falta justamente para isso.',
      'Agendar não bloqueia ninguém na hora. Até a janela abrir, todo mundo trabalha normalmente.',
      'O bloqueio é do sistema inteiro. Não existe manutenção de uma Conta só; para isso, use a revogação de acesso em Administração.',
      'O motivo aparece para quem ainda nem entrou, na tela de login. Não escreva nada ali que você não publicaria.',
      'A tela que o cliente vê diz "Manutenção ligada agora" quando você liga sem "Início", e "Manutenção programada, em andamento" quando ela veio de um agendamento.',
      'A trava falha ABERTA de propósito: se o banco não responder, o sistema abre em vez de trancar. Uma soluçada nunca deixa a base de clientes do lado de fora.',
      'Se a tela quebrar com a manutenção ligada, dá para desligar por SQL. O comando está em docs/RUNBOOK_modo_manutencao.md.',
    ],
    category: 'tela',
    area: 'Admin',
  },
  'page:admin-usage-limits': {
    minRole: 'superadmin',
    title: 'Limites de uso',
    whatItDoes:
      'O quadro de cima, "Teste grátis e cadastro pelo site", traz os limites que VALEM: o servidor confere cada um. Os do teste valem só para a Conta em teste grátis e acabam no primeiro pagamento; os do cadastro somam todos os cadastros do site. A tabela de baixo, por nível da hierarquia, ainda é só registro: ninguém é barrado por ela.',
    howToConfigure: [
      'Abra pelo menu, no grupo Admin, em "Limites de uso" (ou pela busca rápida).',
      'No quadro "Teste grátis e cadastro pelo site", mude o número que quiser: Lojas por Conta, números de WhatsApp por Conta, quantos deles por QR Code, mensagens enviadas por dia, contatos por disparo de campanha, cadastros por hora e por dia.',
      'Clique em "Salvar limites". Vale a partir do próximo pedido, sem publicar nada.',
      'Na tabela de baixo, ache a linha do nível e do limite, preencha (vazio é sem limite) e clique em Salvar na linha. Esse valor fica só registrado.',
    ],
    example: `A Conta em teste nasce com até ${LIMITES_PADRAO.teste_lojas} Lojas, ${LIMITES_PADRAO.teste_numeros} números (${LIMITES_PADRAO.teste_numeros_qr} por QR Code), ${LIMITES_PADRAO.teste_mensagens_dia} mensagens por dia e campanhas de ${LIMITES_PADRAO.teste_contatos_campanha} contatos. Uma agência pede para testar com 3 números: você sobe "Números de WhatsApp por Conta" para 3 e salva. A regra muda para todas as Contas em teste.`,
    tips: [
      'Se os limites não carregarem, a tela diz isso, com "Tentar de novo", em vez de uma lista vazia.',
      'Quem passa do limite lê na hora o limite, o motivo e que ele deixa de valer depois do primeiro pagamento. As mensagens que chegam dos clientes nunca são barradas nem contam.',
      'Mensagens contam as que saíram hoje, no horário de Brasília, somando a Conta e todas as Lojas dela, por qualquer canal: conversa, chatbot, automação, campanha e follow up. Quando o limite do dia acaba, o envio automático espera o dia seguinte.',
      'Números somam todas as Lojas da Conta; o Instagram não entra. "Desses, por QR Code" conta os números ligados pelo nosso servidor Evolution, e não pode passar do total.',
      'Cadastros por hora e por dia somam os cadastros do site inteiro, de qualquer pessoa. Passou, o visitante lê que muitos cadastros estão chegando e tenta mais tarde. Se o servidor não conseguir contar, o cadastro é recusado: falha fechada.',
      'O Superadmin e a Conta liberada à mão nunca são limitados.',
      'Os limites que valem para a Conta paga também não moram aqui: as 5 Lojas do plano (mais as contratadas em Assinatura) e as vagas de Atendente de cada Loja (2, mais as extras em Faturamento › Atendentes). As linhas de "equipe" da tabela de baixo não mudam nenhum dos dois.',
    ],
    category: 'tela',
    area: 'Admin',
  },
  'page:admin-ai-agents': {
    minRole: 'superadmin',
    title: 'Ajustes de IA',
    whatItDoes:
      'Liga e desliga a IA dos Agentes de IA no sistema inteiro, escolhe o modelo, decide quais Contas e Lojas usam, e mostra quanto está custando. Um agente só responde quando tudo está certo: IA ligada, complemento da Conta ligado, Loja liberada e Loja com limite de gasto.',
    howToConfigure: [
      'No quadro "A IA", escolha o modelo das conversas e o modelo das tarefas de apoio, Gemini ou Claude, e clique em "Salvar ajustes".',
      'Clique em "Ligar a IA". O ConvoFlow testa os dois modelos antes; sem a chave do Vercel no servidor aparece "IA não configurada" e o botão fica travado.',
      'Escreva o preço do complemento por mês, clique em "Salvar preço" e confirme. Sem preço, uma Conta que paga assinatura não consegue ligar o complemento.',
      'Em "Contas e Lojas", ligue o complemento da Conta e escolha "Repassar o gasto" ou "Absorver o gasto". Numa Conta que paga, a tela pergunta antes: o valor entra na assinatura dela, e na próxima fatura vem o proporcional aos dias que faltam do mês.',
      'Na Loja, escreva o limite de gasto por mês, clique em "Salvar limite" e ligue "Loja liberada".',
      'Em "Gasto por mês", veja quanto cada Loja gastou, quanto é para repassar e, na coluna "Na fatura", se já foi cobrado.',
    ],
    example:
      'A Conta piloto entra com o complemento ligado, "Absorver o gasto", e uma Loja liberada com limite de 50 reais por mês. Conta sem assinatura usa sem pagar o complemento, e no fim do mês você vê quanto ela gastou.',
    tips: [
      'Se os ajustes não carregarem, a tela diz isso, com "Tentar de novo".',
      'Loja liberada passa a ver a tela Agentes de IA no menu. As outras não veem nada.',
      'Sem limite, o agente da Loja não liga. Tirar o limite ou a liberação desliga os agentes dela na hora.',
      'Trocar o modelo com a IA ligada testa o modelo novo na hora. Se ele não responder, a IA fica desligada até você escolher outro.',
      'O gasto em reais é o custo que o Vercel devolve em cada resposta, pela cotação do dólar que está na tela. Quando o custo não vem, vale o preço do modelo que respondeu de verdade. Gastos gravados antes de janeiro de 2027 seguem como foram contados.',
      'Embaixo de cada modelo a tela diz qual modelo responde hoje. As regras do Vercel podem trocar o modelo escolhido por outro. As opções Claude precisam de crédito pago no Vercel: sem ele o agente não responde e a conversa vai para a equipe.',
      'Com "Repassar", o gasto do mês vai para a fatura seguinte da Conta, na linha "Uso do Agente de IA", uma por Loja, pelo valor que custou. Conta sem assinatura não tem fatura: o gasto fica só no relatório.',
      'Desligar o complemento de uma Conta que paga tira o valor da próxima fatura, sem crédito, e os agentes funcionam até o fim do mês já pago. No teste grátis e com pagamento pendente o complemento não muda.',
      'Preço novo vale para a Conta que ligar dali em diante. Quem já tem continua com o preço antigo.',
      'Na Conta de uma Revenda, quem paga é a Revenda: o complemento e o gasto repassado entram na fatura dela, e o cliente dela não vê preço nenhum. As Contas da mesma Revenda ficam todas no preço da primeira que ligou.',
      'Quando a Loja chega no limite do mês, o agente para e o Gerente e o Gestor são avisados no sino.',
      'Se o Vercel recusar a chave, o crédito ou a permissão, todos os agentes param e os Superadmins recebem um aviso no sino, no máximo um por dia, dizendo o que fazer. Enquanto isso, o cliente recebe a mensagem de passagem e a conversa vai para a equipe.',
    ],
    category: 'tela',
    area: 'Admin',
  },
  // As quatro abas de /dashboard/admin. 'page:admin-users' já é a rota
  // /dashboard/admin/users (Gestão de Usuários), por isso a aba Usuários leva
  // o sufixo -tab; as outras seguem 'page:admin-<aba>'.
  'page:admin-users-tab': {
    minRole: 'superadmin',
    title: 'Administração › Usuários',
    whatItDoes:
      'É a lista plana de todas as pessoas com login no [[ConvoFlow]], uma por linha, com cargo, Conta e o selo de acesso da Conta dela: "Pago", "Em teste até" a data, "Pagamento pendente", "Manual (Liberado)" ou "Bloqueado". É onde você libera ou revoga acesso na mão, cria um usuário sem passar por convite e exclui quem não deve mais entrar.',
    howToConfigure: [
      'Busque pelo nome ou email; a lista filtra enquanto você digita.',
      'Leia a coluna Plano / Acesso antes de qualquer ação. "Pago" é assinatura ativa; "Em teste até" é o teste grátis de 7 dias, já com cartão cadastrado; "Pagamento pendente" é o cartão recusado com o Stripe ainda tentando (o sistema segue aberto); os três liberam a Conta. Um "cancela em" embaixo do selo é cancelamento agendado. "Manual (Liberado)" é liberação sua, com a data ao passar o mouse; "Bloqueado" é sem acesso. Numa Loja o selo é o da Conta acima, e a lista diz de onde ele vem. A Loja não decide nada sozinha.',
      'Para abrir o sistema sem pagamento, clique em "Liberar Manualmente" na linha da pessoa: a Conta inteira abre, para todo o time, e fica registrado quem liberou e quando. "Revogar Acesso" tira a liberação; numa Conta sem assinatura paga, em teste ou pendente, o sistema fecha na hora para todos, inclusive o Gerente. Os dois pedem confirmação, e revogar exige digitar o nome da Conta antes.',
      '"Liberar API" e "Tirar API" só aparecem para Conta com liberação manual e sem assinatura: a Conta que paga contrata a API sozinha, em Assinatura. Os dois perguntam antes; tirar a API faz as chaves da Conta pararem na hora. A Conta com a API liberada mostra o selo "API liberada".',
      'Para criar alguém, use "Novo Usuário": nome, email, cargo e a Loja (Gestor e Atendente; a lista traz as Lojas de todas as Contas, pelo nome) ou o nome da Conta nova (Gerente: a Conta nasce junto). A pessoa recebe o convite por email e define a própria senha. Deixe "Usuário ativo" marcado: desmarcado, o convite sai igual, mas a pessoa entra suspensa ao criar a senha.',
      'Na coluna Ações, o olho abre "Detalhes do Usuário", o lápis abre "Editar Usuário" (nome, telefone, cargo; o email é o login e não se troca ali) e a lixeira abre "Excluir Usuário". Trocar o cargo ou desmarcar "Usuário ativo" pede confirmação antes de salvar; a Loja não muda por ali. Excluir tira o login; a pessoa continua na lista com a situação "Excluído" e o histórico de atendimento dela fica. Excluir um Gerente suspende todo mundo da Conta dele. Se a pessoa tentar entrar, vê "Acesso suspenso". Não existe botão para desfazer.',
    ],
    example:
      'Chega um "não consigo entrar". Você busca o email e vê "Bloqueado" na Conta: é cobrança, não senha. O contrato já foi assinado, então "Liberar Manualmente" abre na hora, e você revoga se o pagamento não vier.',
    tips: [
      'Esta aba e a tela "Gestão de Usuários" (no menu, no grupo Admin) mostram as mesmas pessoas de dois jeitos: aqui, com o selo de acesso e os botões de liberar, editar e excluir; lá, com o uso de cada pessoa e "Convidar usuário". Para saber de quem é uma Loja, abra "Ver detalhes" lá; para liberar ou excluir, é aqui.',
      'Excluir é o último recurso. Quem só saiu do time deve ser suspenso pelo Gestor ou Gerente em Equipe. Assim a distribuição automática se refaz e as conversas dela aparecem na pílula "Responsável indisponível".',
      'Cargo Superadmin vê tudo, inclusive esta aba. Dê a alguém só quando essa pessoa opera a plataforma.',
      'Na sua própria linha, o lápis salva nome e telefone, mas não troca o seu cargo, o seu status nem a sua Loja: o sistema recusa, para ninguém mudar o próprio acesso. Se precisar mudar o seu, peça a outro Superadmin.',
    ],
    category: 'tela',
    area: 'Admin',
  },
  'page:admin-billing': {
    minRole: 'superadmin',
    title: 'Administração › Faturamento',
    whatItDoes:
      'É o dinheiro da plataforma, de duas fontes. As Contas dizem quem paga, quem está no teste grátis e até quando, quem está com pagamento pendente e quem agendou o cancelamento — é o mesmo dado que libera ou tranca o sistema. O Stripe, consultado na hora, diz quanto entra por mês (com Lojas extras, atendentes extras e cupons), as próximas cobranças, quanto foi recebido em cada mês e quais pagamentos falharam. É também onde os cupons de desconto são criados.',
    howToConfigure: [
      'Leia a primeira fileira, "Pelas Contas": Contas pagantes, Em teste (com a data em que o próximo teste termina), Pagamento pendente e Cancelamento agendado. Na aba "Contas", cada cartão vira uma lista com o nome da Conta e a data que importa.',
      'Leia a segunda fileira, "No Stripe, ao vivo": Receita mensal recorrente (já com Lojas extras e o desconto dos cupons em vigor), Próximas cobranças, Recebido no mês e Pagamentos que falharam nos últimos 90 dias. Clique em "Atualizar" para consultar o Stripe de novo; a aba "Stripe" mostra as listas completas.',
      'Se aparecer o bloco "Fora da conta atual do Stripe", aquelas Contas assinaram na conta antiga do Stripe. Nada do que acontece lá chega ao [[ConvoFlow]], então elas ficam fora de todos os números e de todas as listas até migrarem para a conta nova.',
      'Em "Cupons", clique em "Novo Cupom": código (é o que o cliente digita no checkout), tipo (percentual ou valor fixo), duração (uma vez, alguns meses ou para sempre), limite de usos e validade. O cupom nasce no Stripe e já vale no Checkout na hora.',
      'Para tirar um cupom de circulação, use o ícone de arquivar na linha dele e confirme. Arquivar NÃO pode ser desfeito: o código deixa de ser aceito no mesmo instante e não volta a existir; quem já assinou com ele continua com o desconto. Se ainda tem dúvida, deixe o cupom expirar pela data em vez de arquivar.',
      'Em "Cobranças", veja cada pagamento confirmado pelo Stripe, de todas as Contas, do mais recente para o mais antigo: data, Conta, valor, situação (paga, reembolsada, reembolso parcial) e o recibo, em "Ver no Stripe". A linha de cima soma o recebido e o devolvido. "Conta não identificada" é cobrança cujo cliente do Stripe não bateu com nenhuma Conta: o pagamento está registrado, mas vale olhar.',
      'Na coluna "Nota fiscal" de cada cobrança, o selo diz em que pé está a nota: "Aguardando emissão", "Emitindo", "Emitida", "Erro na emissão", "Certificado vencido", "Cancelada" e "Cancelar à mão" (passou do prazo do cancelamento automático). O selo "teste" marca nota do ambiente de teste do governo, que não vale nada. Em erro, a mensagem do servidor aparece embaixo do selo.',
      'Os botões da coluna: "PDF" e "XML" baixam os arquivos da nota emitida ou cancelada (o link abre em outra aba e vale 60 segundos); "Emitir de novo" tenta outra vez uma nota parada em erro, certificado vencido ou aguardando emissão; "Cancelar nota" cancela uma nota emitida, depois de uma confirmação, com o motivo fixo "Serviço não prestado".',
      'No cartão "Nota fiscal automática", acima da lista, confira o ambiente ativo (teste ou produção), até quando o certificado vale (o aviso aparece a menos de 30 dias) e os "Dados de Fortaleza (produção)", com a data da última leitura. Esses dados são só informação: não decidem a emissão.',
      'A nota com validade só sai com duas coisas juntas: o ambiente em produção na Vercel e no Supabase e a chave "Emissão em produção liberada" ligada. Para ligar, clique na chave, leia a janela, digite LIBERAR e clique em "Liberar emissão em produção". Para desligar, clique na chave e em "Desligar emissão em produção": as próximas notas param, os pagamentos ficam na fila e o cancelamento por reembolso continua. O cartão mostra quem mudou por último, e "Últimas mudanças" guarda quem e quando.',
      'Para mudar o percentual de tributos do Simples, digite o valor com até duas casas (por exemplo 6,00) e clique em "Salvar". Ele vai em toda nota nova, no campo de tributos aproximados (Lei 12.741); nota já emitida não muda. O padrão é 6,00, do Anexo III, primeira faixa. Se o Fator R ficar abaixo de 28%, a empresa cai no Anexo V: use 15,50. O anexo do mês aparece no extrato do DAS. Abaixo do campo ficam as 5 últimas mudanças, com o valor anterior, o novo, quem mudou e quando.',
      'Em "Boletos", veja as Contas que pagam por boleto. Os quatro números do topo são "Contas no boleto", "Boletos em aberto" (ainda no prazo), "Boletos vencidos" e "Contas bloqueadas" (passaram 3 dias do vencimento sem pagar). A lista "Em aberto" traz cada boleto com a Conta, a situação, o valor, o vencimento e o dia do bloqueio; os links "Boleto", "PDF" e "Fatura" abrem as páginas do Stripe. "Pagos e anulados" mostra os mais recentes. A aba só lê: quem gera um boleto novo é o Gerente da Conta.',
      'Ainda em "Boletos", o cartão "Recusados pelo Stripe" guarda cada boleto que o Stripe não gerou: a Conta, se foi ao assinar, na mensalidade ou em "Gerar novo boleto", de quem é o problema e o motivo que o Stripe deu, sem dado pessoal, com o número do pedido para achar nos registros dele. "Dado do cliente" diz o campo, e a tela do cliente já pede para ele conferir. "Nosso ou do Stripe" e "Motivo desconhecido" são com você. Cada recusa também toca o sino, no máximo uma vez por dia para o mesmo motivo da mesma Conta.',
      'Uma recusa esperada: "tax_id_invalid" quando o CPF ou CNPJ do pagador é o da própria empresa que recebe. O Stripe não deixa a empresa pagar um boleto dela mesma. Para testar em produção use outro documento; cliente com documento diferente não é afetado.',
      'No painel do Stripe, a chave "Boleto" das formas de pagamento fica desligada de propósito: o ConvoFlow gera o boleto sem ela, e ligada ela poria boleto na página do cartão. Só mude se uma recusa real de cliente, marcada "Nosso ou do Stripe", disser que a forma de pagamento não está ativada.',
      'Em "Conexão", confira se o Stripe está conectado, se os dois preços do checkout (Plano da Conta e Loja extra) e o "Produto do atendente extra" existem na conta conectada e se o webhook aponta para o endereço mostrado, com os 11 eventos marcados. "Testar Conexão" só consulta de novo; não grava nada. Se faltar algum evento, clique em "Marcar os eventos que faltam": ele só acrescenta os que faltam ao webhook do Stripe, sem tirar nenhum.',
      'No cartão "API e integrações", em "Conexão", confira o produto e o preço da API no Stripe. Se faltar algum, "Criar produto e preço da API no Stripe" cria os dois; a tela mostra os códigos com "Copiar" e pede para colá-los nas secrets STRIPE_PRODUCT_API e STRIPE_PRICE_API e publicar as funções de novo.',
      'Para dar mais atendentes a uma Loja, como combinado com o cliente: na aba "Contas", no cartão "Atendentes por Loja", clique em "Atendentes" na linha da Conta. Para cada Loja aparece quanto está em uso e o limite; mude o número em "Extras" e clique em "Salvar". A observação, se preenchida, vai para o histórico junto com quem mudou.',
      'Antes de dar a primeira vaga extra a uma Conta que paga, defina o preço dela: na mesma janela, em "Preço por atendente extra (R$ por mês)", digite o valor combinado e clique em "Salvar preço". Cada Conta tem o próprio preço.',
      'Salvar as vagas de uma Loja já ajusta a assinatura da Conta: a quantidade cobrada passa a ser a soma das vagas extras de todas as Lojas. Vaga dada no meio do mês entra proporcional na próxima fatura; no teste grátis nada é cobrado até o fim do teste. A linha de cima da janela diz o que ficou cobrado.',
      'Se o cartão "Atendentes por Loja" mostrar o aviso vermelho de cobrança fora do concedido, abra a Conta e clique em "Sincronizar cobrança" (ou defina o preço, se o aviso disser que falta).',
    ],
    example:
      'Segunda de manhã você abre a aba: 12 Contas pagantes, 3 em teste (a primeira termina na quarta), 1 com pagamento pendente. Em "Stripe", a Conta pendente aparece em "Pagamentos que falharam" com "Cartão recusado" e "Não recuperado". Você avisa o Gerente dela antes que o Stripe desista de cobrar.',
    tips: [
      'Se as Contas ou o Stripe não responderem, os números ficam em "—" e cada lista diz "Não foi possível carregar", com "Tentar de novo". Uma falha nunca aparece como 0 ou "Nenhuma Conta".',
      'Na janela de atendentes de uma Conta, mudar as vagas extras de uma Loja, trocar o preço do atendente extra (quando a Conta já paga extras) e "Emitir de novo" uma nota fiscal parada pedem confirmação antes.',
      'A chave do Stripe não fica nesta tela: é a secret STRIPE_SECRET_KEY do Supabase, a mesma do checkout, do webhook e dos cupons. Trocar de conta do Stripe é trocar as secrets (a chave, o segredo do webhook e os dois preços) de uma vez.',
      '"Em teste" conta só quem está de fato no teste do Stripe. Uma Conta com data de teste antiga e sem assinatura não entra.',
      'A receita mensal conta as assinaturas ativas e as com pagamento pendente; o teste grátis fica de fora até a primeira cobrança. "Recebido no mês" soma as faturas pagas; reembolso não é descontado.',
      'Cupom errado não se corrige: não há edição. Arquive e crie outro com o código certo, e lembre que quem já usou o errado fica com o desconto errado até o fim da duração.',
      'Assinatura é da Conta, nunca da Loja. As Lojas herdam o acesso da Conta; aqui elas aparecem só na janela "Atendentes".',
      'Toda Loja tem 2 vagas de atendente, e as extras valem só para aquela Loja. Ocupam vaga quem está ativo e o convite pendente; suspenso não. O sistema não deixa baixar as extras para menos do que a Loja já usa: antes, o Gerente ou o Gestor precisa suspender alguém ou cancelar um convite.',
      'Conta com acesso manual (sem assinatura) recebe as vagas extras sem cobrança: a janela diz isso. Se ela assinar depois, o checkout já inclui os atendentes extras ao preço salvo; sem preço salvo, o checkout dela é recusado com o pedido de falar com o [[ConvoFlow]].',
      'Trocar o preço de uma Conta que já paga atendentes extras: os Termos de Uso (cláusula 4.1) pedem 30 dias de aviso ao cliente antes. A janela lembra disso e pede confirmação. O preço novo entra no próximo ciclo, sem cobrança proporcional; o antigo é arquivado no Stripe.',
      'A Conta cuja assinatura está na conta antiga do Stripe não é tocada por nada disso.',
      'A lista de "Cobranças" é gravada pelo webhook a cada pagamento, inclusive os de R$ 0 do início do teste grátis. Reembolso feito no painel do Stripe aparece na linha da cobrança sozinho, desde que o webhook receba o evento de reembolso (veja "Conexão").',
      'Os dados para a nota fiscal de cada Conta (CPF ou CNPJ, nome e endereço) ficam com a Conta: o Gerente preenche antes de assinar. Você vê o resumo em Configurações › Assinatura, com a Conta em foco.',
      'Cidade do tomador (regras E0244 e E0245 do governo, desde 07/12/2026): antes de mandar a nota, o sistema confere se a cidade é a do cadastro na Receita. CNPJ: pela consulta da BrasilAPI (ou da Minha Receita), que vale 30 dias; se nenhuma responder, a nota segue. CPF: só segue com a cidade confirmada pelo Gerente. Se não bater, a nota para antes de ir ao governo com o código CIDADE_DIFERENTE; se o governo recusar com E0244 ou E0245, ela também para. Nos dois casos não há tentativa repetida: o Gerente e você recebem o aviso, e a nota sai sozinha quando o Gerente salvar os dados corrigidos. Se a Receita já estiver certa e a consulta pública atrasada (ela é atualizada mais ou menos uma vez por mês), "Emitir de novo" manda a nota sem a nossa conferência.',
      'O ambiente ativo é a produção desde 05/11/2026, e a coluna "Nota fiscal" aparece para o Gerente de cada Conta. Se o ambiente voltar a ser o de teste, só a Conta de teste é emitida, os emails da nota vão apenas para o endereço de teste e os clientes deixam de ver a coluna: só você. Pagamento de cliente que chegar nesse tempo fica na fila, sem nota, e sai quando a produção voltar e a emissão for liberada.',
      'Alertas (sino e email para o Superadmin): nota em erro depois das tentativas, nota parada há mais de 6 horas, certificado vencendo em 30, 15, 7 e 1 dia e nota para "Cancelar à mão". A checagem de todo dia também avisa quando um pagamento de cliente espera nota há mais de 24 horas, em qualquer ambiente; quando um dos dados de Fortaleza muda, com o valor antigo e o novo; e quando ambiente e chave não combinam: produção num lugar e teste no outro, produção com a chave desligada ou chave ligada no teste. O sistema nunca liga a produção sozinho: isso é decisão do dono.',
      'Leiaute da nota: desde 08/12/2026 o governo tem dois endereços de produção. O antigo, que o sistema usa, só aceita o leiaute 1.01; o leiaute novo (Nota Técnica 009, com os campos do Simples da Release 4) só roda nos endereços novos, chamados v2, que o sistema ainda não usa. Por isso a produção manda toda nota no leiaute 1.01, em qualquer data, e as datas de 24/12/2026, 01/01/2027 e 01/03/2027 não mudam a nota. No ambiente de teste, se a Receita recusar por falha no esquema (E1235), o sistema manda a mesma nota de novo, na hora e uma vez só, no outro leiaute, sem risco de nota duplicada. Você recebe "Nota fiscal saiu no outro leiaute" (a nota saiu; o texto diz qual leiaute o endereço aceitou) ou "Nota fiscal recusada no leiaute" (a nota não saiu). Na produção, recusa do leiaute 1.01 por esquema quer dizer que o governo mudou o endereço antigo: a nota fica em erro até a mudança para os endereços v2. O que fazer em cada caso está no runbook da NFS-e.',
      'IBS e CBS: no ambiente de teste, as notas com data de competência a partir de 01/03/2027 levam o grupo de IBS e CBS (é quando o Simples passa a ser obrigado para licença de software). Na produção o grupo só entra com a mudança para os endereços v2, que precisa estar pronta antes dessa data. O valor cobrado do cliente não muda: no Simples, o IBS e a CBS entram no próprio DAS.',
      'Reembolso total cancela a nota sozinho até o dia 10 do mês seguinte à emissão. Depois desse prazo a nota fica em "Cancelar à mão": o cancelamento é feito direto no portal da Prefeitura. O Gerente baixa PDF e XML só de nota de produção emitida ou cancelada.',
    ],
    category: 'tela',
    area: 'Admin',
  },
  'page:admin-marcas': {
    minRole: 'superadmin',
    title: 'Administração › Marcas',
    whatItDoes:
      'É onde cada Revenda ganha a própria marca. Quem abre o sistema por um domínio da Revenda vê o nome, o logo, o ícone e as cores dela no login, no menu, nas telas e na ajuda, sem nenhum sinal do [[ConvoFlow]]. Domínio que não é de nenhuma marca abre como [[ConvoFlow]]. A Revenda fica acima das Contas dos clientes dela e tem login próprio: no painel da Revenda ela cria e suspende as Contas dos clientes e cuida da própria marca, sem nunca ver nada de dentro das Contas.',
    howToConfigure: [
      'Apareceu "A Revenda está desligada" no topo da aba? Enquanto o aviso estiver lá, nenhuma Revenda pode ser cadastrada, cobrada ou avisada, e os botões ficam travados. Os passos abaixo valem depois que ela for ligada.',
      'Clique em "Nova Revenda", escreva o nome e clique em "Criar Revenda".',
      'No cartão dela, clique em "Configurar marca". Escreva o nome da marca, escolha a cor principal e a secundária e envie o logo do tema claro, o do escuro (opcional) e o ícone quadrado. Aceita PNG, JPG, WEBP ou ICO até 1 MB; SVG não. O ícone também vira o ícone do app instalado no celular, com o nome da marca, em todo domínio pronto dela: prefira PNG quadrado de 512 por 512.',
      'Confira a prévia nos dois temas. Se aparecer o aviso de cor ajustada, o sistema trocou a cor onde ela não dava leitura: a lista mostra a cor escolhida, a usada e onde.',
      'Preencha o email de suporte (obrigatório: os clientes da Revenda falam com ela) e, se quiser, o link do WhatsApp de suporte e o site da Revenda (o "Voltar ao início" do login leva para lá).',
      'Em "Termos de Uso da Revenda", escreva o endereço da página com os Termos dela, começando com https://. Com ele preenchido, ligue "Marca ligada" e clique em "Salvar marca". Sem ele a marca não liga.',
      'No cartão da Revenda, clique em "Domínios". Escreva o endereço, de preferência um subdomínio como app.suaempresa.com.br, e clique em "Adicionar". O sistema inclui o domínio no Vercel sozinho.',
      'O cartão do domínio mostra os registros que a Revenda cria no DNS dela: um CNAME (ou registro A, no domínio principal) e, quando o Vercel pede prova de dono, um TXT em _vercel. Cada nome e valor tem botão de copiar.',
      'Acompanhe a situação: Aguardando DNS, DNS ok, Certificado sendo emitido, Pronto ou Erro (com o motivo). A janela confere sozinha a cada 30 segundos enquanto está aberta, e o sistema confere a cada 10 minutos; o botão "Conferir" confere na hora.',
      'Só quando o domínio fica Pronto os clientes passam a ver a marca por ele. "Remover" tira o domínio da marca e do Vercel.',
      'No cartão da Revenda, o quadro "Pagamento" mostra se ela está em dia ou em atraso, há quantos dias, o dia em que os clientes travam e quantas Contas de cliente travam (as que a Revenda não suspendeu).',
      'Para testar ou corrigir: "Marcar em atraso" pede a data em que o atraso começou (hoje ou antes) e "Marcar como paga" libera os clientes na hora. Cada mudança entra no histórico do quadro, com a origem e a hora.',
      'Para dar acesso à Revenda, clique em "Logins da Revenda" no cartão dela e em "Convidar login". Escreva o email e o nome da pessoa e clique em "Enviar convite". Ela recebe o convite com a marca da Revenda, cria a senha e entra no painel da Revenda.',
      'Na mesma janela você suspende ou reativa qualquer login da Revenda. Depois do primeiro login, a própria Revenda convida os outros pelo painel dela.',
      'No topo da aba, o quadro "Preço padrão por Conta" mostra o preço por Conta de cliente que vale para toda Revenda sem preço próprio. Escreva o valor (de R$ 1,00 a R$ 1.000,00 por mês) e clique em "Salvar preço padrão".',
      'Para cobrar a Revenda, clique em "Cobrança" no cartão dela. Ela já segue o preço padrão. Para dar a ela um preço só dela, escreva o valor em "Preço só desta Revenda" e clique em "Salvar preço". Para voltar ao padrão, clique em "Voltar ao preço padrão".',
      'Na mesma janela, clique em "Preencher dados da nota fiscal" e salve os dados da Revenda. A própria Revenda também pode preencher pelo painel dela.',
      'Peça para a Revenda cadastrar o cartão no painel dela (aba Pagamento, "Cadastrar cartão"). Com o preço (o padrão ou o dela), os dados da nota e o cartão, clique em "Criar assinatura": a primeira fatura (o valor da marca, que aparece no topo da janela, mais as Contas ativas) é cobrada na hora. Se o cartão recusar, nada é criado.',
      'Depois, a janela mostra a situação da assinatura, as Contas ativas e as que estão na assinatura, a próxima fatura, o cartão, as faturas e o histórico do preço. "Conferir quantidade agora" acerta a quantidade no Stripe na hora.',
    ],
    example:
      'A Revenda Alfa usa app.alfaatende.com.br. Você cria a Revenda, envia o logo azul, escolhe o azul como cor principal e o âmbar como secundária. O aviso mostra que o âmbar fica mais escuro quando vira texto. Depois de salvar, quem entra por app.alfaatende.com.br vê "Alfa Atende" no login e no menu.',
    tips: [
      'Um domínio serve a uma marca só. Domínios do [[ConvoFlow]] são recusados.',
      'Subdomínio é o mais simples: o site da Revenda continua no endereço de sempre. O domínio principal também funciona, mas tira o site atual daquele endereço.',
      'Erro por CAA quer dizer que o DNS do domínio só deixa outra empresa emitir o certificado. Crie um registro CAA com 0 issue "letsencrypt.org" (ou apague os CAA) e clique em "Conferir".',
      'Mudança no DNS pode levar de alguns minutos a algumas horas. Se passar de 24 horas com o DNS certo e sem certificado, o domínio vira Erro e diz o motivo.',
      'Com o domínio Pronto, ainda falta um passo do responsável técnico: incluir o domínio na lista de endereços do login. O cartão avisa enquanto falta.',
      'Os emails de login (convite e nova senha) e os relatórios por email e por WhatsApp saem com a marca da Revenda da Conta de quem recebe: nome no remetente e na assinatura, logo, cores e o email de suporte da Revenda para a resposta. A marca vem da Conta da pessoa, não do endereço em que ela entrou.',
      'Os links desses emails abrem no domínio Pronto da Revenda. Enquanto nenhum domínio está Pronto, os emails já saem com o nome, o logo e as cores dela, mas os links abrem no endereço do [[ConvoFlow]]. O endereço de envio continua o do [[ConvoFlow]]; só o nome que aparece muda.',
      'No domínio da Revenda, o endereço inicial abre direto o login: a página de vendas é do [[ConvoFlow]].',
      '"Marca ligada" desligada faz os domínios da Revenda abrirem com a marca padrão, sem apagar nada. O selo "falta o link dos Termos" no cartão diz que a marca não pode ser ligada ainda.',
      'O cliente de uma Revenda aceita os Termos dela, não os do [[ConvoFlow]]: o link aparece no login e na tela de criar a senha, no domínio da marca. Sem marca ligada, a Revenda não cria Conta de cliente e a assinatura dela não é criada. Para tirar o link, desligue a marca antes.',
      'Os avisos de mudança dos Termos do [[ConvoFlow]] (email e faixa no topo) não vão para os clientes de Revenda.',
      'Página de vendas, cadastro pelo site, textos legais e a nota fiscal (quem emite é o [[ConvoFlow]]) continuam com o nome [[ConvoFlow]].',
      'A cor gravada é sempre a escolhida; o ajuste é feito na hora de mostrar. Para não ter ajuste, escolha uma cor mais escura ou mais clara.',
      'Tolerância de 7 dias, contados no horário de Fortaleza: o dia em que o atraso começa é o dia 0, os clientes funcionam até o dia 7 e travam no dia 8, no sistema e no servidor. Conta sem Revenda não muda nada.',
      'Durante a tolerância a Revenda recebe um email com a marca dela nos dias 1, 5 e 7, no email de suporte da marca. Os clientes dela não veem nada até o bloqueio.',
      'Cliente bloqueado vê a tela "Acesso suspenso" com o logo e o suporte da Revenda, sem preço nem cobrança do [[ConvoFlow]]. Uma Revenda atrasada nunca trava os clientes de outra.',
      'Conta criada pela Revenda não tem assinatura nem teste grátis: funciona enquanto a Revenda paga e não suspendeu a Conta. Ela já vem com 5 Lojas, os limites do plano padrão.',
      'A Revenda também edita a própria marca e vê os próprios domínios pelo painel dela. Só você liga e desliga a marca.',
      'Fatura paga marca a Revenda em dia e pagamento recusado marca em atraso, sozinho, com a mesma tolerância de 7 dias. "Marcar como paga" e "Marcar em atraso" ficam para corrigir à mão; o histórico mostra a origem (Stripe, Superadmin ou script de teste).',
      'Conta criada, suspensa ou reativada muda a quantidade da assinatura sozinha, sem proporcional: a Conta nova entra na fatura seguinte. As Contas dos clientes não têm assinatura própria e não pagam nada ao sistema.',
      'Trocar o preço padrão muda a cobrança de toda Revenda que segue o padrão, a partir da próxima fatura, sem proporcional. A Revenda com preço próprio não muda. O preço próprio de uma Revenda nunca vale para outra.',
      'Sem preço padrão e sem preço próprio, a assinatura da Revenda não é criada: a janela diz o que falta.',
      'A Revenda paga só com cartão. Boleto é só para as Contas que pagam o sistema direto.',
      'A nota fiscal da cobrança sai em nome da Revenda, com os dados fiscais dela, uma por fatura paga, pela mesma fila da nota das Contas. O texto diz a taxa da marca, o período e quantas Contas de cliente foram cobradas. As Contas dos clientes da Revenda nunca recebem nota do sistema.',
      'Na lista de faturas da Cobrança, cada fatura paga mostra a nota: esperando dados fiscais (com o que falta), aguardando emissão, emitida com o botão "PDF da nota" ou com erro e o motivo.',
      'Faltando dado fiscal da Revenda, a nota espera sem gastar número e sem falhar: você recebe um aviso no sino e a Revenda vê o que falta no painel. Preenchidos os dados, a nota sai no ciclo seguinte (a cada 5 minutos).',
      'Faturas pagas antes de a nota da Revenda ser ligada ficam como "Sem nota (antes de ligar a nota)": ligar a nota não emite notas antigas.',
    ],
    category: 'tela',
    area: 'Admin',
  },
  'page:admin-reports': {
    minRole: 'superadmin',
    title: 'Administração › Relatórios',
    whatItDoes:
      'É o tamanho da plataforma em números: quantas pessoas têm login, quantas estão ativas, quantos superadmins existem e quantas Contas e Lojas estão cadastradas. Serve para saber quanto o [[ConvoFlow]] cresceu, não para acompanhar um cliente.',
    howToConfigure: [
      'Leia os dois cartões do topo: Total de Usuários (todo mundo cadastrado) e Usuários Ativos (quem pode entrar hoje).',
      'Na tabela "Resumo do Sistema", cada linha é uma contagem com a explicação ao lado: Usuários Cadastrados, Superadmins, Contas e Lojas. "Contas" e "Lojas" contam as Contas e as Lojas cadastradas, não as pessoas: uma Loja ainda sem Gestor entra, e uma Loja com dois Gestores conta uma vez só.',
      'Para investigar uma Conta específica, saia daqui: a aba Usuários mostra a pessoa e o acesso; o seletor de Conta no topo mostra o Dashboard dela.',
    ],
    example:
      'Fim do mês: 14 Contas, 31 Lojas, 118 usuários, 97 ativos. A diferença entre cadastrados e ativos é quem ainda não aceitou convite ou foi suspenso. Vale uma olhada na aba Usuários.',
    tips: [
      'Não há exportação nem período: são contagens do momento. Para série histórica, anote mês a mês.',
      'Usuários Ativos conta quem está com a caixa "Usuário ativo" ligada; convite ainda não aceito e pessoa suspensa ficam fora. A diferença para o total é onde procurar quem travou no caminho.',
    ],
    category: 'tela',
    area: 'Admin',
  },
  'page:admin-settings': {
    minRole: 'superadmin',
    title: 'Administração › Configurações',
    whatItDoes:
      'Três ajustes que valem para a plataforma inteira, um cartão cada: o modo de manutenção (que tem a própria ajuda no cartão), quem recebe por email os relatos do botão "Relatar problema" e qual número de WhatsApp o sistema usa para enviar relatórios. Entre eles fica o cartão "Mensagens não gravadas", só de leitura.',
    howToConfigure: [
      'Manutenção vem primeiro de propósito: é a única coisa aqui que fecha o sistema para todos os clientes. O botão de ajuda dele está no próprio cartão.',
      'Em "Quem recebe os relatos de problema": escreva em "Emails (um por linha)" quem deve receber os relatos que qualquer usuário manda pelo botão "Relatar problema", e clique em "Salvar". O relato chega com print, tela e Conta de quem mandou.',
      'Leia o cartão "Mensagens não gravadas": ele conta, por motivo, as mensagens de WhatsApp dos últimos 30 dias que chegaram ao ConvoFlow e não entraram nas Conversas, de todas as Contas. Só números: nenhum texto, telefone ou nome é guardado.',
      'No cartão "Envio do sistema (WhatsApp)", em "Número de envio dos relatórios", escolha o número de WhatsApp que envia relatório quando alguém pede entrega por WhatsApp em Relatórios. Sem escolher, a entrega por WhatsApp falha e só o email sai. Só aparecem números de WhatsApp: a conta do Instagram não envia relatório. Número da API Oficial só manda texto para quem escreveu a ele nas últimas 24 horas; para relatório, prefira um número de QR Code.',
    ],
    example:
      'Você põe suporte@ e dev@ como destinatários. Um Gestor relata "o funil não abre" pelo botão: os dois recebem o email com o print e a Conta dele, sem ninguém precisar pedir detalhes.',
    tips: [
      'Se os números ou o valor atual não carregarem, a tela mostra só o aviso, sem o formulário: assim nada é gravado por cima.',
      'Com a lista vazia, os relatos vão para o endereço que envia os relatórios por email. Todo relato fica guardado no [[ConvoFlow]] de qualquer jeito.',
      'Se aparecer "Não foi possível carregar a lista de quem recebe os relatos", clique em "Tentar de novo". Enquanto a lista não carrega, o campo e o "Salvar" não aparecem: assim a lista salva nunca é trocada por um campo vazio sem querer.',
      'O número de envio é da plataforma, não do cliente: o relatório de qualquer Conta sai por ele. Use um número que não seja de atendimento.',
      'Em "Mensagens não gravadas", "tentando de novo" quer dizer que o ConvoFlow ainda procura o telefone de quem está no endereço novo do WhatsApp (LID) e grava a mensagem com a hora original quando achar, por até 7 dias; "gravada depois" já entrou na conversa; "sem solução" ficou só no celular. Grupo, status e reação aparecem aqui de propósito: o ConvoFlow não atende grupo.',
      'Quando chega pela API Oficial uma mensagem de pessoa que usa nome de usuário no lugar do telefone, você recebe no sino "Mensagem da Meta sem telefone", no máximo uma vez por dia. O ConvoFlow ainda não atende essas pessoas: a mensagem fica contada aqui.',
      'Tudo nesta aba é lido por funções de servidor no momento do uso. Salvar vale na hora, sem reiniciar nada.',
    ],
    category: 'tela',
    area: 'Admin',
  },
  // A aba Administração › Cadastros (src/components/admin/SignupLeadsTab.tsx).
  'page:admin-signups': {
    minRole: 'superadmin',
    title: 'Administração › Cadastros',
    whatItDoes:
      'É a lista de quem se cadastrou pelo site, com o contato e o que aconteceu com cada cadastro. É daqui que vendas liga para quem não conseguiu terminar.',
    howToConfigure: [
      'Leia a chave no topo. "desligado" quer dizer que os botões da página de vendas ainda levam ao login e ninguém se cadastra sozinho. O cartão "Cadastros (30 dias)" conta quantos chegaram no último mês.',
      'Comece pelo cartão "Para vendas ligar": são os cadastros em que o convite não saiu ou o processamento parou. A pessoa não recebeu nada; ligue ou escreva para ela.',
      'Na coluna Situação, "Convite enviado" é quem recebeu o email e ainda não criou a senha; "Em teste grátis" e "Assinante" já estão usando. Embaixo de "Convite não saiu" aparece o motivo.',
      'O cartão "Emails de login barrados" conta os emails de login que não saíram nos últimos 7 dias (convites, emails de nova senha e cadastros), por limite por hora ou por endereço recusado. Quando esse número passa de zero com frequência, é hora de trocar o envio de email: o passo a passo está em docs/RUNBOOK_trocar_envio_email.md.',
      'Clique no email ou no telefone para abrir o contato direto.',
    ],
    example:
      'Numa manhã de campanha, seis pessoas se cadastram em meia hora e o limite de emails por hora estoura. Duas aparecem como "Convite não saiu", com o motivo "o envio de email atingiu o limite por hora". Você liga para elas e, à tarde, cria o acesso em Usuários › "Novo Usuário", como Gerente de uma Conta nova.',
    tips: [
      'A limpeza é automática, de hora em hora: convite não aceito em 48 horas e Conta que confirmou mas não assinou em 30 dias são removidos. A ficha continua aqui, com a situação "Removido".',
      'A limpeza nunca remove Conta que já teve assinatura, cliente no Stripe ou liberação manual. Para segurar uma Conta de cadastro que ainda não pagou, libere-a manualmente na aba Usuários.',
      'Depois do envio, o formulário diz sempre a mesma coisa, até para email que já tem conta. É de propósito: ele não pode revelar quem é cliente. O que aconteceu de fato com cada cadastro só aparece aqui.',
      'O aceite dos Termos de Uso e da Política de Privacidade fica gravado com a versão e a hora. A coluna só aparece em telas largas.',
    ],
    category: 'tela',
    area: 'Admin',
  },
  // O formulário público /cadastro (src/pages/Cadastro.tsx). Quem lê o painel é
  // o visitante; na página de Ajuda, só o superadmin (é documentação da porta).
  'page:cadastro': {
    minRole: 'superadmin',
    title: 'Cadastro pelo site',
    whatItDoes: `É onde uma empresa cria a própria Conta no [[ConvoFlow]], sem convite, e começa o teste grátis de ${TRIAL_DAYS} dias. Você preenche seus dados aqui; a senha e o cartão vêm depois, em telas próprias.`,
    howToConfigure: [
      'Preencha nome, sobrenome, email, o nome da empresa e um telefone com DDD. O nome da empresa vira o nome da sua Conta.',
      'Marque a caixa dos Termos de Uso e da Política de Privacidade. Os links abrem numa aba nova; guardamos a data do seu aceite e a versão que você leu.',
      'Espere a verificação "não sou um robô" terminar e clique em "Criar minha conta".',
      'Abra o email do [[ConvoFlow]], clique no botão e depois em "Continuar" para criar sua senha. Você entra no sistema como Gerente da sua Conta. Se o botão não abrir, use o código de 6 dígitos do mesmo email: clique no link do fim do email, logo depois de Onde digitar, e digite o seu email e o código.',
      'Na tela seguinte, clique em "Começar teste grátis" e cadastre o cartão no Stripe. Nada é cobrado hoje: a cobrança só acontece no fim do teste.',
    ],
    example: `A Ana, dona de uma imobiliária, se cadastra às 10h com o email da empresa. Às 10h02 cria a senha pelo link, cadastra o cartão e entra. A primeira cobrança só acontece ${TRIAL_DAYS} dias depois, se ela não cancelar.`,
    tips: [
      'O email não chegou em alguns minutos? Confira o spam e a aba Promoções.',
      'Se o email não sair, a tela diz isso e mostra "Tentar de novo", em vez de pedir para conferir a caixa de entrada.',
      'Email de caixa temporária (daquelas que se apagam sozinhas) não é aceito: use o email da empresa ou o seu de sempre.',
      'O teste grátis vale uma vez por CNPJ ou CPF. Quem já testou com o mesmo documento consegue criar a Conta, mas assina sem teste: a cobrança começa no dia.',
      'Quando muitos cadastros chegam ao mesmo tempo, a tela pede para tentar mais tarde. Não é problema com os seus dados.',
      'Já tem conta? Não se cadastre de novo: entre pelo login ou use "Esqueci minha senha".',
      'O link do email vale por um acesso. Se ele não abrir, peça outro na própria tela de criar senha.',
      'Cada cadastro cria uma Conta nova. O teste grátis vale na primeira assinatura dela, se o CNPJ ou CPF dos dados para a nota fiscal ainda não teve teste.',
      'As regras do teste estão na cláusula 4.3 dos Termos de Uso: o cartão é cadastrado ao começar, nada é cobrado se você cancelar antes do fim, a mensalidade é cobrada no dia em que o teste termina, e é um teste por CNPJ ou CPF.',
      ...(PUBLIC_SIGNUP_ENABLED
        ? []
        : [
            'Hoje esta tela ainda não está no ar: os botões da página de vendas levam ao login e /cadastro redireciona para ele. A chave está descrita em docs/RUNBOOK_cadastro_publico.md.',
          ]),
    ],
    category: 'tela',
    area: 'Admin',
  },
};

/** Retorna o conteúdo de ajuda de uma chave, ou null se não houver. */
export function getFeatureHelp(key: string | null | undefined): FeatureHelpEntry | null {
  if (!key) return null;
  return FEATURE_HELP[key] ?? null;
}

/**
 * Achata o texto para busca: sem acento, sem caixa, sem espaço nas pontas.
 * O conteúdo é todo em pt-BR, então quem digita "automacao" tem de achar
 * "Automação".
 */
export function normalizeForSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Motor de busca da ajuda: os pedaços de texto casam com a consulta?
 *
 * Ignora acento e caixa, e exige TODOS os termos (busca por "campanha tag" acha
 * quem fala das duas coisas). Busca vazia casa com tudo. Valores vazios ou
 * ausentes são descartados.
 *
 * É o único lugar que implementa a busca — as entradas de ajuda e os tutoriais
 * (src/lib/help/tutorials.ts) passam por aqui, cada um informando os próprios
 * campos pesquisáveis.
 */
export function matchesSearchTerms(
  parts: Array<string | null | undefined>,
  query: string,
): boolean {
  const terms = normalizeForSearch(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = normalizeForSearch(parts.filter(Boolean).join(' '));
  return terms.every((term) => haystack.includes(term));
}

/** A entrada de ajuda casa com a busca? */
export function helpEntryMatches(entry: FeatureHelpEntry, query: string): boolean {
  return matchesSearchTerms(
    [
      entry.title,
      entry.whatItDoes,
      ...entry.howToConfigure,
      entry.example,
      ...(entry.tips ?? []),
    ],
    query,
  );
}

/** Uma entrada acompanhada da própria chave. */
export interface FeatureHelpItem extends FeatureHelpEntry {
  key: string;
}

/** Entradas de uma categoria agrupadas por `area`. */
export interface FeatureHelpGroup {
  /** `area` das entradas, ou null quando elas não têm área definida. */
  area: string | null;
  entries: FeatureHelpItem[];
}

/** Todas as entradas, na ordem de declaração, já com a chave embutida. */
export function getHelpEntries(): FeatureHelpItem[] {
  return Object.entries(FEATURE_HELP)
    .filter(([, entry]) => !entry.oculta)
    .map(([key, entry]) => ({ key, ...entry }));
}

/** Todas as chaves existentes. */
export function getAllHelpKeys(): string[] {
  return Object.keys(FEATURE_HELP);
}

/**
 * Entradas de uma categoria, agrupadas por `area` e prontas para renderizar.
 *
 * A ordem dos grupos e das entradas dentro de cada grupo segue a ordem de
 * declaração em FEATURE_HELP — para as telas isso significa a ordem do menu
 * lateral. Quem consome não precisa interpretar prefixo de chave.
 */
export function getHelpByCategory(category: HelpCategory): FeatureHelpGroup[] {
  const groups: FeatureHelpGroup[] = [];
  const byArea = new Map<string | null, FeatureHelpGroup>();

  for (const item of getHelpEntries()) {
    if (item.category !== category) continue;
    const area = item.area ?? null;
    let group = byArea.get(area);
    if (!group) {
      group = { area, entries: [] };
      byArea.set(area, group);
      groups.push(group);
    }
    group.entries.push(item);
  }

  return groups;
}
