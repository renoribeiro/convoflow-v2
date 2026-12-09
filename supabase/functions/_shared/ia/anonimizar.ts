// =============================================================================
// anonimizar: tira de um texto o que identifica uma pessoa, e os valores
// =============================================================================
// Usado pelo estudo das conversas (estudo.ts) ANTES de qualquer texto ir para a
// IA, e de novo no que a IA escreveu. Sai: nome, telefone, e-mail, CPF, CNPJ,
// endereço, valor em dinheiro, e mais o que pode levar a alguém (link, perfil,
// data completa, placa, código, qualquer número de 3 algarismos ou mais).
//
// NA DÚVIDA, TIRA. Apagar uma palavra a mais não atrapalha aprender um jeito de
// falar; deixar passar um nome é vazamento. Nome não tem formato, então são
// quatro caminhos juntos: os nomes que o banco conhece (contato e equipe), os
// nomes comuns no Brasil, as frases em que alguém diz o nome, e duas palavras
// seguidas com letra maiúscula.
//
// Puro, só do servidor. Testes: src/lib/agentesIa/anonimizar.test.ts.
// =============================================================================

import { semAcento } from '../agentes-ia.ts';

export const MARCADORES = ['NOME', 'TELEFONE', 'EMAIL', 'CPF', 'CNPJ', 'ENDEREÇO', 'VALOR', 'LINK', 'DATA', 'NÚMERO'] as const;
const MARCADOR = /\[(?:NOME|TELEFONE|EMAIL|CPF|CNPJ|ENDEREÇO|VALOR|LINK|DATA|NÚMERO)\]/;

export const temMarcador = (texto: string): boolean => MARCADOR.test(texto);

/** Nomes que não são outra palavra do dia a dia: saem com maiúscula ou minúscula. */
const NOMES = new Set(
  `abner adailton adao adelaide adelia ademar ademir adilson adriana adriano adrielly afonso agatha agnaldo aguinaldo ailton alan alana alberto alcides
  aldo alessandra alessandro alex alexandra alexandre alexsandro alice aline alisson allan almir altair alvaro amanda amelia ana anabela anderson andre andrea andreia andressa
  andreza angela angelica angelo anita anna antonia antonio aparecida ariana ariane arnaldo arthur artur augusto aurora beatriz benedita benedito benicio benjamin bernardo
  betania bia bianca brenda breno bruna bruno caio camila carina carla carlos carmem carolina caroline cassia cassiano cassio catarina cecilia celia celso cesar
  charles cibele cicero cintia claudemir claudete claudia claudio cleber cleide cleiton cleusa clovis cristiane cristiano cristina cynthia daiana daiane dalva
  daniel daniela daniele danielle danilo davi david debora deise denis denise diana diego diogo dirce douglas edgar edilene edilson edimar edmilson edna eduarda eduardo
  edson elaine eliana eliane elias eliete elisa elisangela elizabete elizabeth eloa elton emanuel emanuele emerson emilia emilly enzo erica erick erika
  ernesto estela esther evandro evelyn everton fabiana fabiano fabio fabiola fabricio fatima felipe fernanda fernando filipe flavia flavio francielle francisca francisco
  franciele gabriel gabriela gabrielle geovana geraldo gerson gilberto gilmar gilson giovana giovanna giovanni gisele giselle giulia glaucia gleice graziela graziele guilherme
  gustavo heitor helen helena helio heloisa henrique henry hugo iago ian iara igor ingrid iracema isaac isabel isabela isabella isabelle isadora ismael israel italo ivan
  ivana ivone jacqueline jaime jair jandira janaina jaqueline jean jeferson jefferson jennifer jeronimo jessica joana joao joaquim joel jonas jonatas jonathan jorge jose
  josefa joselito josiane josue joyce juan juca julia juliana juliano julio juraci jurandir jussara karen karina karine karla katia kauan kaua keila kelly kevin laercio lais
  lara larissa laura lauro leandra leandro leila leonardo leonor leticia lidia lilian liliane livia lorena lorenzo louise luan luana lucas lucia luciana luciano lucilene lucio
  ludmila luis luisa luiz luiza magali maicon mailson maiara maira manoel manuel manuela mara marcela marcelo marcia marcio marcos margarete margarida mariana mariane marilene marilia
  marina mario marisa marlene marli marta matheus mateus maura mauricio mauro mayara maysa melissa michel michele michelle miguel milena milton mirela miriam moacir monica monique murilo
  nadia nair natalia natasha nathalia neide nelson neusa nicolas nicole nilson nilton nivaldo noemi odair olga olivia orlando osmar osvaldo otavio pablo paloma pamela patricia patrick
  paula paulo pedro pietra pietro poliana priscila priscilla quiteria rafael rafaela raimunda raimundo raissa ramon raquel raul rebeca regiane regina reginaldo renan renata renato reinaldo
  ricardo rita roberta roberto robson rodolfo rodrigo rogerio romario romulo ronaldo rosana rosane rosangela roseli rosemary rosimeire rosineide rubens ruth sabrina samanta samara samuel
  sandra sandro sara sarah sebastiao selma sergio severino sheila shirley sidnei silmara silvana silvia silvio simone solange sonia soraia sophia sofia stefany stephanie suelen
  sueli suzana tainara talita tamires tania tatiana tatiane telma teresa tereza thais thaisa thaina thalita theo thiago tiago tomas ubirajara ulisses valdeci valdemar valdir valentina valeria
  valmir vanderlei vanda vanessa vicente vicentina victor victoria vinicius vitor viviane wagner wallace walter wanderson wellington wesley weslley willian william wilson yago yasmin yuri zelia zilda
  silva souza sousa santos oliveira pereira ferreira rodrigues alves lima gomes ribeiro martins carvalho almeida lopes soares fernandes vieira barbosa dias moraes morais nunes mendes
  freitas cardoso teixeira cavalcante cavalcanti moreira correia correa araujo azevedo moura pinheiro guimaraes siqueira nogueira batista bezerra macedo marques medeiros monteiro tavares xavier
  saldanha vasconcelos queiroz sampaio brandao andrade duarte farias fonseca figueiredo bittencourt peixoto machado
  maria cida rafa dani gabi carol duda mari fabi tati vivi nanda nando beto junior chico cris nati paty pati aninha micaela yasmim pamella stella luna maya ravi noah gael levi ryan kaique caua bryan
  antonella mirella rayssa thayna tayna nayara naiara rayane raiane lindalva marinalva josenildo josivaldo genivaldo edvaldo valdenice francineide conceicao lourdes evangelista magalhaes assis bastos braga
  brito bueno camargo castro costa cunha dantas diniz dutra esteves furtado galvao garcia goncalves gonzaga guedes holanda lacerda maia marinho matos mattos melo mello miranda mota motta muniz neves novaes
  pacheco padilha paiva patricio pimentel pires pontes rangel rezende resende rocha santana santiago teles toledo torres valente vargas vaz viana vidal vilela bessa abreu aguiar amaral amorim antunes aragao
  arruda barros barroso benevides bonfim borges cabral caldas`
    .split(/\s+/)
    .filter(Boolean),
);
// Também são palavras comuns: só saem com maiúscula e junto de outro nome.
for (const p of ['dias', 'lima', 'machado', 'estela', 'olga', 'theo', 'mara', 'elisa']) NOMES.delete(p);

/** Palavras que começam frase ou mensagem com maiúscula e não são nome. */
const NAO_E_NOME = new Set(
  `a agora ai aguarde ainda alo amanha amei amem amiga amigo amor ansiosa ansioso aqui as ate atenciosamente bem boa bom bjs beijo beijos blz certo claro com combinado como consigo cliente clientes da das de deus demais dia dias
  disponha disse do dos e ela ele em entao entendi equipe esse essa este esta estou estamos eu fechado ficamos fico fim flor foi gente gostaria graca gracas hoje ja la linda lindo loja maravilha mas
  me meu minha moca moco muito muita na nada nao nas no noite nos nossa nosso o obrigada obrigado oi oie ok ola opa os ou para perfeito pessoal pode podemos por porque pra prontinho
  pronto qual qualquer quando quanto que quer queria querida querido quero que rs sabe se segue segunda semana senhor senhora ser serio show sim so sobre sua seu sou tambem tarde tchau tem
  tenho ter tem temos tudo um uma vai vamos vc voce voces vou whatsapp viu valeu feliz natal ano novo`
    .split(/\s+/)
    .filter(Boolean),
);

const PALAVRA = /\p{L}[\p{L}'’]*/gu;

/** As palavras dos nomes que o banco conhece. "Ana da Silva 🌸" vira ana e silva. */
function palavrasDosNomes(nomes: ReadonlyArray<string | null | undefined>): Set<string> {
  const saida = new Set<string>();
  for (const nome of nomes) {
    for (const p of (nome ?? '').match(PALAVRA) ?? []) {
      const limpa = semAcento(p);
      if (limpa.length >= 3 && !NAO_E_NOME.has(limpa)) saida.add(limpa);
    }
  }
  return saida;
}

const NUM = 'zero|um|uma|dois|duas|tr[eê]s|quatro|cinco|seis|meia|sete|oito|nove';
const EXTENSO =
  'cem|cento|mil|milh[aã]o|milh[oõ]es|duzent[oa]s|trezent[oa]s|quatrocent[oa]s|quinhent[oa]s|seiscent[oa]s|setecent[oa]s|oitocent[oa]s|novecent[oa]s|dez|onze|doze|treze|quatorze|catorze|quinze|dezesseis|dezessete|dezoito|dezenove|vinte|trinta|quarenta|cinquenta|sessenta|setenta|oitenta|noventa';
const POR_EXTENSO = `(?:${EXTENSO}|${NUM})(?:\\s+e\\s+(?:${EXTENSO}|${NUM})|\\s+(?:${EXTENSO}))*`;
const N = '\\d+(?:[.,]\\d+)*';
const DINHEIRO = '(?:reais|real|centavos|contos?|pilas?|paus?|mil\\s+reais|mil|k)';
// Até onde vai um endereço: o fim da frase ou da linha.
const RESTO = '[^.!?;\\n]{1,80}(?:\\.\\s?\\d[^.!?;\\n]{0,40})?';

/** A ordem importa: o mais específico primeiro. Letra acentuada não é \w, por isso (?<!\p{L}) no lugar de \b. */
const TROCAS: ReadonlyArray<[RegExp, string]> = [
  // Link, e-mail e perfil.
  [/\b[\w.+-]+\s?@\s?[\w-]+(?:\.[\w-]+)+/gi, '[EMAIL]'],
  [/\bhttps?:\/\/\S+|\bwww\.\S+|(?<![@\w.-])[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|br|net|org|me|io|app|link|site|shop|store|ly)\b\S*/gi, '[LINK]'],
  [/(?<![\w])@[\w.]{2,}/g, '[NOME]'],
  // Código PIX e chave aleatória.
  [/\b000201\S{10,}/g, '[NÚMERO]'],
  [/\b[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\b/gi, '[NÚMERO]'],
  // Endereço.
  [new RegExp(`(?<!\\p{L})(?:rua|avenida|av\\.?|travessa|trav\\.?|alameda|rodovia|rod\\.|estrada|pra[çc]a|largo d[aeo]|viela|beco)\\s+${RESTO}`, 'giu'), '[ENDEREÇO]'],
  [new RegExp(`(?<!\\p{L})(?:[Rr]\\.|[Tt]v\\.|[Jj]d\\.?|[Ee]d\\.|[Pp]ç?a\\.)\\s+\\p{Lu}${RESTO}`, 'gu'), '[ENDEREÇO]'],
  [new RegExp(`(?<!\\p{L})(?:[Bb]airro|[Vv]ila|[Jj]ardim|[Cc]ondom[ií]nio|[Rr]esidencial|[Ee]dif[ií]cio|[Cc]onjunto|[Ll]oteamento|[Pp]arque)\\s+(?:d[aeo]s?\\s+)?\\p{Lu}${RESTO}`, 'gu'), '[ENDEREÇO]'],
  [new RegExp(`(?<!\\p{L})(?:ap(?:to|t|artamento)?\\.?|bl(?:oco)?\\.?|quadra|qd\\.?|lote|lt\\.?|casa|n[º°]|n[uú]mero)\\s*:?\\s*\\d+\\s?\\p{L}?(?!\\p{L})`, 'giu'), '[ENDEREÇO]'],
  [new RegExp(`(?<!\\p{L})((?:moro|mora|moramos|resido|estou morando)\\s+(?:n[ao]s?|em|perto|ao lado|pr[oó]xim[oa])\\s+)${RESTO}`, 'giu'), '$1[ENDEREÇO]'],
  [new RegExp(`(?<!\\p{L})((?:meu|o|seu)?\\s*endere[çc]o\\s*(?:[eé]|:|fica)\\s*)${RESTO}`, 'giu'), '$1[ENDEREÇO]'],
  [/\bcep\s*:?\s*[\d.\-\s]{5,10}/gi, '[ENDEREÇO] '],
  [/(?<!\d)\d{2}\.?\d{3}-\d{3}(?!\d)/g, '[ENDEREÇO]'],
  // Documentos. O formato com pontos e traço antes do telefone.
  [/(?<!\d)\d{2}[.\s]?\d{3}[.\s]?\d{3}\s?\/\s?\d{4}\s?-?\s?\d{2}(?!\d)/g, '[CNPJ]'],
  [/\bcnpj\s*:?\s*[\d.\-/\s]{14,20}\d/gi, '[CNPJ]'],
  [/(?<!\d)\d{14}(?!\d)/g, '[CNPJ]'],
  [/(?<!\d)\d{3}\.\d{3}\.\d{3}\s?-?\s?\d{2}(?!\d)|(?<!\d)\d{9}-\d{2}(?!\d)|(?<!\d)\d{3} \d{3} \d{3}[ -]\d{2}(?!\d)/g, '[CPF]'],
  [/\bcpf\s*:?\s*[\d.\-\s]{9,16}\d/gi, '[CPF]'],
  // Telefone, com ou sem 55 e DDD.
  [/(?<!\d)(?:\+?\s?55[\s.-]*)?\(?\s?0?[1-9]\d\s?\)?[\s.-]*9?[\s.-]?\d{4}[\s.-]*\d{4}(?!\d)/g, '[TELEFONE]'],
  [/(?<!\d)9?\d{4}[\s.-]\d{4}(?!\d)/g, '[TELEFONE]'],
  [/(?<!\d)9\d{8}(?!\d)/g, '[TELEFONE]'],
  // Data completa e placa de carro.
  [/(?<!\d)\d{1,2}[/.-]\d{1,2}[/.-](?:\d{4}|\d{2})(?!\d)/g, '[DATA]'],
  [/\b[a-z]{3}-?\d[a-z0-9]\d{2}\b/gi, '[NÚMERO]'],
  // Dinheiro, porcentagem e parcela.
  [new RegExp(`(?:r|rs|u)\\s?\\$\\s*${N}(?:\\s*(?:mil|milh[oõ]es|k)(?!\\p{L}))?`, 'giu'), '[VALOR]'],
  [new RegExp(`(?<!\\p{L})${POR_EXTENSO}\\s+${DINHEIRO}(?!\\p{L})`, 'giu'), '[VALOR]'],
  [new RegExp(`(?<![\\p{L}\\d])${N}\\s*(?:${DINHEIRO}(?!\\p{L})|%|por\\s+cento)`, 'giu'), '[VALOR]'],
  [new RegExp(`(?<!\\p{L})${POR_EXTENSO}\\s+por\\s+cento`, 'giu'), '[VALOR]'],
  [new RegExp(`(?<!\\d)\\d{1,2}\\s?x(?!\\p{L})(?:\\s*(?:de\\s*)?(?:${N}|\\[VALOR\\]))?`, 'giu'), '[VALOR]'],
  [
    new RegExp(
      `(?<!\\p{L})((?:custa|custam|custando|cobro|cobramos|cobra|sai|saem|fica|ficam|ficou|valor|valores|pre[çc]o|pre[çc]os|total|entrada|sinal|taxa|frete|parcelas?|desconto|or[çc]amento|apenas|paguei|pago)\\s*(?:(?:[eé]|de|por|em|a|no|partir|s[oó]|:)\\s*){0,3})(?:${N}(?![\\d:]|\\s*(?:h(?!\\p{L})|hs|horas?|min|dias?|semanas?|m[eê]s|meses|anos?))|${POR_EXTENSO}(?!\\p{L}))`,
      'giu',
    ),
    '$1[VALOR]',
  ],
  [/(?<!\d)\d+,\d{2}(?!\d)/g, '[VALOR]'],
  // O resto dos números: pedido, matrícula, conta, cartão, número ditado.
  [/(?<!\d)\d[\d.\-/]{5,}\d(?!\d)/g, '[NÚMERO]'],
  [/(?<!\d)\d{1,3}(?:\.\d{3})+(?!\d)/g, '[VALOR]'],
  [/\d{3,}/g, '[NÚMERO]'],
  [new RegExp(`(?<!\\p{L})(?:${NUM})(?:[\\s,.-]+(?:${NUM})){3,}(?!\\p{L})`, 'giu'), '[NÚMERO]'],
];

const CAPITAL = "\\p{Lu}[\\p{L}'’]+";
const NOME_COMPLETO = `${CAPITAL}(?:\\s+(?:d[aeo]s?\\s+)?${CAPITAL}){0,3}`;
/** A pessoa diz o nome: aqui vale até em minúscula. */
const DIZ_O_NOME = /(?<!\p{L})(me chamo|meu nome (?:é|e|eh)|nome completo\s*:?|nome\s*:|pode me chamar de|em nome d[eao])\s+((?:(?:o|a)\s+)?\p{L}{2,}(?:\s+(?:d[aeo]s?\s+)?\p{L}{2,}){0,3})/giu;
const TRATAMENTO = new RegExp(`(?<!\\p{L})((?:[Ss]r|[Ss]ra|[Ss]rta|[Dd]r|[Dd]ra|[Dd]ona|[Ss]eu|[Ss]enhor|[Ss]enhora|[Dd]outor|[Dd]outora|[Ii]rm[ãa]o?|[Pp]rofessora?)\\.?)\\s+${NOME_COMPLETO}`, 'gu');
const APRESENTA = new RegExp(`(?<!\\p{L})((?:[Aa]qui|[Qq]uem fala|[Ff]ala)\\s+(?:é|e|eh)(?:\\s+[oa])?|[Ss]ou\\s+[oa]|[Cc]om\\s+[oa]|[Aa]ss(?:inado)?:?)\\s+${NOME_COMPLETO}`, 'gu');
/** "Oi, fulana!", "bom dia fulano". */
const CHAMA = /(?<!\p{L})((?:oi+e?|ol[aá]|opa|bom dia|boa tarde|boa noite|obrigad[oa]|tchau|valeu|prontinho|certo|perfeito)\s*,?\s+)(\p{L}{3,})(?=\s*(?:[,!?.\n😀-🙏]|$))/giu;
/** Duas palavras seguidas com maiúscula: nome e sobrenome. */
const NOME_E_SOBRENOME = new RegExp(`(?<![\\p{L}\\[])${CAPITAL}(?:\\s+(?:d[aeo]s?\\s+|e\\s+)?${CAPITAL})+`, 'gu');

const ehNome = (palavra: string, conhecidos: ReadonlySet<string>): boolean => {
  const p = semAcento(palavra);
  return conhecidos.has(p) || NOMES.has(p);
};

/** O texto sem nada que identifique alguém, e sem valores. */
export function anonimizar(texto: string, nomesConhecidos: ReadonlyArray<string | null | undefined> = []): string {
  let t = (texto ?? '').normalize('NFC').replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/\u00a0/g, ' ');
  if (!t.trim()) return '';
  const conhecidos = palavrasDosNomes(nomesConhecidos);
  // Os marcadores não podem ser lidos como nome pelas regras seguintes.
  const trocar = (padrao: RegExp, por: (achado: string, ...grupos: string[]) => string) => {
    t = t.replace(padrao, (...args) => por(args[0] as string, ...(args.slice(1) as string[])));
  };

  for (const [padrao, marcador] of TROCAS) t = t.replace(padrao, marcador);
  // A mensagem inteira é um número: é um valor ("Quanto é?" "90").
  t = t.replace(/^\s*\d{1,2}(?:[.,]\d{1,2})?\s*[!.]?\s*$/, '[VALOR]');

  trocar(DIZ_O_NOME, (_, antes) => `${antes} [NOME]`);
  trocar(TRATAMENTO, (_, antes) => `${antes} [NOME]`);
  trocar(APRESENTA, (achado, antes) => (NAO_E_NOME.has(semAcento(achado.split(/\s+/).pop() ?? '')) ? achado : `${antes} [NOME]`));
  trocar(CHAMA, (achado, antes, quem) => (NAO_E_NOME.has(semAcento(quem)) ? achado : `${antes}[NOME]`));
  // Mensagem toda em maiúscula não diz onde está o nome: ali valem as listas.
  if (t !== t.toUpperCase()) {
    trocar(NOME_E_SOBRENOME, (achado) => {
      const palavras = achado.match(PALAVRA) ?? [];
      return palavras.some((p) => NAO_E_NOME.has(semAcento(p)) && !/^(?:d[aeo]s?|e)$/i.test(p)) ? achado : '[NOME]';
    });
  }
  trocar(/\[[^\]\n]{2,12}\]|\p{L}[\p{L}'’]*/gu, (achado) => (achado.startsWith('[') || !ehNome(achado, conhecidos) ? achado : '[NOME]'));

  return t
    .replace(/\[NOME\](?:\s+(?:d[aeo]s?\s+|e\s+)?(?:\[NOME\]))+/g, '[NOME]')
    .replace(/(\[[A-ZÇÚ]+\])(?:\s+\1)+/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}
