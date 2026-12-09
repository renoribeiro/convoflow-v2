// Os Agentes de IA moram em src/lib/agentesIa/ (a tela lê de lá): o limite de
// páginas, a leitura de arquivos e as regras fixas de segurança. As edge
// functions importam por aqui. Arquivos puros dos dois lados: o Deno resolve o
// caminho relativo e o `supabase functions deploy` leva os arquivos junto.
export {
  LETRAS_POR_PAGINA,
  PAGINAS_POR_AGENTE,
  LIMITE_DE_LETRAS,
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
  conferirResposta,
} from '../../../src/lib/agentesIa/regrasDeSeguranca.ts';
