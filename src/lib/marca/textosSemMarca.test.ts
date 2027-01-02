/**
 * Texto de tela com "ConvoFlow" (ou com o email do ConvoFlow) escrito fixo.
 *
 * No endereço de uma Revenda, toda frase tem de sair com a marca dela. Este
 * teste lê a árvore de sintaxe de todo o src/ e reprova o texto fixo que não
 * passa por um dos caminhos que trocam a marca:
 *   - comMarca / objetoComMarca, na hora de mostrar;
 *   - aviso no canto da tela (toast): o embrulho de lib/marca/avisos.ts e o
 *     ui/toaster.tsx trocam sozinhos;
 *   - <DicaDoCampo />, que troca dentro dela.
 * O que fica ConvoFlow de propósito está em FICA_CONVOFLOW, com o motivo.
 */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ALVO = /ConvoFlow|contato@convoflow\.com\.br/;
const FIXO_DE_PROPOSITO = /\[\[ConvoFlow\]\]/g;
const TROCAM_A_MARCA = new Set(['comMarca', 'objetoComMarca', 'toast']);
const COMPONENTES_QUE_TROCAM = new Set(['DicaDoCampo']);

/** Arquivo ou pasta (termina em /) → por que o texto fixo está certo ali. */
const FICA_CONVOFLOW: Record<string, string> = {
  'src/lib/marca/': 'a própria marca padrão',
  'src/components/landing/': 'página de vendas do ConvoFlow, que não abre no endereço de Revenda',
  'src/components/legal/': 'os Termos e a Política do ConvoFlow',
  'src/lib/legal/': 'os Termos e a Política do ConvoFlow',
  'src/pages/Index.tsx': 'página de vendas do ConvoFlow',
  'src/pages/TermsOfService.tsx': 'os Termos do ConvoFlow',
  'src/pages/PrivacyPolicy.tsx': 'a Política do ConvoFlow',
  'src/pages/DataDeletion.tsx': 'página legal do ConvoFlow',
  'src/pages/Cadastro.tsx': 'cadastro do ConvoFlow, fechado no endereço de Revenda',
  'src/components/signup/': 'cadastro do ConvoFlow, fechado no endereço de Revenda',
  'src/lib/signup/': 'cadastro do ConvoFlow, fechado no endereço de Revenda',
  'src/components/admin/': 'telas só do Superadmin',
  'src/pages/dashboard/admin/': 'telas só do Superadmin',
  'src/lib/landing/': 'página de vendas do ConvoFlow',
  'src/lib/nfse/fixturesNfse.ts': 'nota de exemplo dos testes',
  'src/test/': 'preparo dos testes',
  'src/pages/ApiDocs.tsx': 'documentação da API, que não é vendida por Revenda',
  'src/pages/Auth.tsx': 'convite para conhecer o ConvoFlow, só na marca padrão',
  'src/lib/users/trocaDeCargo.ts': 'igual ao do servidor; mostrado com comMarca no próprio arquivo',
  'src/components/settings/SystemSettings.tsx': 'aba só do Superadmin',
  'src/lib/help/': 'a Ajuda passa por objetoComMarca em useHelpVisibility e no painel lateral',
  'src/lib/env.ts': 'nome padrão do aplicativo',
  'src/lib/pagina/tituloDaAba.ts': 'valor inicial; lib/marca/carregar.ts troca pelo nome da marca',
  'src/lib/api/openapi.ts': 'documentação da API, que não é vendida por Revenda',
  'src/lib/api/release.ts': 'endereço da API',
  'src/lib/billing/checkout.ts': 'constante do email; quem mostra é tela de assinatura, que Conta de Revenda não tem',
  'src/components/billing/PagarEmAberto.tsx': 'pagamento da assinatura, que Conta de Revenda não tem',
  'src/components/auth/PaywallScreen.tsx': 'caminho de assinar, fechado para Conta de Revenda (daRevenda)',
  'src/components/settings/SubscriptionSettings.tsx': 'aba Assinatura, que Conta de Revenda não tem',
  'src/lib/roleDescriptions.ts': 'descrição do cargo Superadmin, que só o Superadmin lê',
  'src/lib/users/attendantSeats.ts': 'só no ramo da marca padrão (marcaAtual().padrao)',
  'src/lib/auth/sessaoTerminou.ts': 'mostrado com comMarca em AvisoDeSessaoTerminada',
  'src/components/auth/CodigoDoCelular.tsx': 'mostrado com comMarca no próprio componente',
  'src/components/settings/SegundoPassoSettings.tsx': 'mostrado com comMarca no próprio componente',
  'src/lib/agentesIa/passos.ts': 'mostrado com comMarca (fraseDoBloqueio e PassoTestar)',
  'src/lib/instagram/connection.ts': 'constante sem uso em tela',
  'src/components/whatsapp/DeleteInstanceModal.tsx': 'refusedBody é mostrado com comMarca',
};

function arquivos(dir: string, saida: string[] = []): string[] {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) arquivos(p, saida);
    else if (/\.tsx?$/.test(e.name) && !/\.(test|spec)\.tsx?$/.test(e.name) && !e.name.endsWith('.d.ts')) saida.push(p);
  }
  return saida;
}

const liberado = (arquivo: string) =>
  Object.keys(FICA_CONVOFLOW).some((k) => (k.endsWith('/') ? arquivo.startsWith(k) : arquivo === k));

/** Textos fixos com o nome, fora dos caminhos que trocam a marca. */
export function textosFixos(nome: string, codigo: string): string[] {
  const fonte = ts.createSourceFile(nome, codigo, ts.ScriptTarget.Latest, true, nome.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const achados: string[] = [];
  const troca = (no: ts.Node): boolean => {
    for (let p = no.parent; p; p = p.parent) {
      if (ts.isCallExpression(p)) {
        const raiz = ts.isPropertyAccessExpression(p.expression) ? p.expression.expression : p.expression;
        if (ts.isIdentifier(raiz) && TROCAM_A_MARCA.has(raiz.text)) return true;
      }
      if ((ts.isJsxSelfClosingElement(p) || ts.isJsxOpeningElement(p)) && COMPONENTES_QUE_TROCAM.has(p.tagName.getText(fonte))) return true;
    }
    return false;
  };
  const visitar = (no: ts.Node) => {
    const texto =
      ts.isStringLiteralLike(no) || ts.isJsxText(no) || no.kind === ts.SyntaxKind.TemplateHead ||
      no.kind === ts.SyntaxKind.TemplateMiddle || no.kind === ts.SyntaxKind.TemplateTail
        ? (no as ts.LiteralLikeNode).text
        : null;
    if (texto && ALVO.test(texto.replace(FIXO_DE_PROPOSITO, '')) && !ts.isImportDeclaration(no.parent) && !troca(no)) {
      const linha = fonte.getLineAndCharacterOfPosition(no.getStart(fonte)).line + 1;
      achados.push(`${nome}:${linha}: ${texto.trim().slice(0, 90)}`);
    }
    ts.forEachChild(no, visitar);
  };
  visitar(fonte);
  return achados;
}

describe('textos fixos com ConvoFlow', () => {
  it('o leitor acha o texto fixo e aceita os caminhos que trocam a marca', () => {
    expect(textosFixos('a.tsx', 'const A = () => <p>Fale com o ConvoFlow</p>;')).toHaveLength(1);
    expect(textosFixos('a.ts', 'const a = `até ${x} no ConvoFlow`;')).toHaveLength(1);
    expect(textosFixos('a.ts', "const a = comMarca('Fale com o ConvoFlow');")).toEqual([]);
    expect(textosFixos('a.ts', "toast.error('Fale com o ConvoFlow');")).toEqual([]);
    expect(textosFixos('a.tsx', 'const A = () => <DicaDoCampo rotulo="x" texto="O ConvoFlow lê" />;')).toEqual([]);
    expect(textosFixos('a.ts', "const a = 'Escolha o [[ConvoFlow]] na Meta';")).toEqual([]);
    expect(textosFixos('a.ts', '// ConvoFlow num comentário')).toEqual([]);
  });

  it('nenhuma tela que um cliente de Revenda abre tem ConvoFlow escrito fixo', () => {
    const achados = arquivos('src')
      .filter((a) => !liberado(a))
      .flatMap((a) => textosFixos(a, fs.readFileSync(a, 'utf8')));
    expect(achados).toEqual([]);
  }, 60_000);

  it('a lista do que fica não guarda arquivo que sumiu', () => {
    for (const k of Object.keys(FICA_CONVOFLOW)) expect(fs.existsSync(path.normalize(k)), k).toBe(true);
  });
});
