// Os Agentes de IA moram em src/lib/agentesIa/ (a tela lê de lá): o limite de
// páginas, a leitura de arquivos e as regras fixas de segurança. As edge
// functions importam por aqui. Arquivos puros dos dois lados: o Deno resolve o
// caminho relativo e o `supabase functions deploy` leva os arquivos junto.
export {
  LETRAS_POR_PAGINA,
  PAGINAS_POR_AGENTE,
  LIMITE_DE_LETRAS,
  LETRAS_PARA_BUSCAR,
  TAMANHO_MAXIMO_DO_ARQUIVO,
  paginasDe,
  cabeNoAgente,
} from '../../../src/lib/agentesIa/limites.ts';
export {
  MIME_DO_TIPO,
  MENSAGENS as MENSAGENS_DA_EXTRACAO,
  PAGINAS_MAXIMAS_DO_PDF,
  ERRO_MUITAS_PAGINAS,
  extrairTexto,
  type TipoDeArquivo,
  type ResultadoDaExtracao,
} from '../../../src/lib/agentesIa/extracao.ts';
export {
  REGRAS_FIXAS,
  TETO_PADRAO_CENTAVOS,
  MENSAGEM_AO_SEGURAR,
  instrucoesDeSeguranca,
} from '../../../src/lib/agentesIa/regrasDeSeguranca.ts';
export {
  conferirResposta,
  dominioDe,
  semAcento,
  type BaseDaConferencia,
  type ResultadoDaConferencia,
} from '../../../src/lib/agentesIa/conferencia.ts';
export {
  MODELOS,
  MODELO_PADRAO_DA_CONVERSA,
  MODELO_PADRAO_DE_APOIO,
  MODELO_DA_BUSCA,
  TAMANHO_DO_VETOR,
  custoDaBusca,
  custoEmDolar,
  modeloPorId,
  modelosPara,
  type UsoDoModelo,
} from '../../../src/lib/agentesIa/modelos.ts';
export { MOTIVOS_DA_PASSAGEM, fraseDoMotivo, type MotivoDaPassagem } from '../../../src/lib/agentesIa/motivos.ts';
export {
  AVISO_AO_ATENDENTE,
  MINIMO_DE_CONVERSAS,
  MINIMO_DE_MENSAGENS,
  MINIMO_DE_PARES,
  ehPeriodo,
  lerAprendizado,
  temMaterial,
  textoDoJeito,
  type Aprendizado,
  type PessoaDaEquipe,
} from '../../../src/lib/agentesIa/aprender.ts';
