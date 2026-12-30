import type { ComponentType } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MessageSquare } from 'lucide-react';
import { motion } from 'framer-motion';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { VoltarParaOndeEstava } from '@/components/shared/VoltarParaOndeEstava';
import { VersaoEscolhida } from '@/components/legal/versaoEscolhida';
import {
  type VersaoDoTexto,
  dataNumerica,
  dataPorExtenso,
  diaAnterior,
  diaEmBrasilia,
  situacaoDaVersao,
  versaoEmVigor,
  versaoSeguinte,
  versoesFuturas,
} from '@/lib/legal/versions';

interface PaginaLegalProps {
  titulo: string;
  /** O que vem depois da data, na mesma linha (a Política diz "• Conforme LGPD"). */
  sufixoDaData?: string;
  /** "/terms-of-service" ou "/privacy-policy". */
  caminho: string;
  versoes: readonly VersaoDoTexto[];
  textos: Readonly<Record<string, ComponentType>>;
  /** Para os testes: o dia "agora" em Brasília. */
  hoje?: string;
}

/**
 * A moldura das páginas dos Termos e da Política (desde 2026-12-22, achado C09).
 *
 * Sem escolha, abre a versão EM VIGOR no dia de Brasília: é a que o cadastro
 * aceita. Com ?versao=aaaa-mm-dd abre outra versão da lista (a anunciada, ou uma
 * antiga), sempre dizendo a situação dela e com o link para a em vigor. Versão
 * desconhecida no endereço cai na em vigor. Os links de um texto para o outro
 * (LinkEntreTextos, a partir da versão de 2026-12-29) levam a versão escolhida;
 * sem escolha, abrem a em vigor.
 */
export function PaginaLegal({ titulo, sufixoDaData, caminho, versoes, textos, hoje }: PaginaLegalProps) {
  const [params] = useSearchParams();
  const dia = hoje ?? diaEmBrasilia(new Date());
  const emVigor = versaoEmVigor(versoes, dia);
  const pedida = params.get('versao');
  const escolhida = pedida && textos[pedida] && versoes.some((v) => v.versao === pedida) ? pedida : null;
  const versao = escolhida ?? emVigor.versao;
  const Texto = textos[versao];
  if (!Texto) throw new Error(`Sem texto para a versão ${versao}`);

  return (
    <div className="min-h-screen bg-gradient-background p-4">
      <div className="container mx-auto max-w-4xl">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
          <div className="text-center mb-8">
            <VoltarParaOndeEstava />

            <div className="flex items-center justify-center mb-4">
              <MessageSquare className="w-8 h-8 text-brand-primary mr-3" />
              <span className="text-2xl font-bold text-foreground">ConvoFlow</span>
            </div>
          </div>

          <Card className="border-border/50 shadow-lg">
            <CardHeader>
              <CardTitle as="h1" className="text-3xl text-center">{titulo}</CardTitle>
              <p className="text-center text-muted-foreground">
                Última atualização: {dataPorExtenso(versao)}
                {sufixoDaData ? ` ${sufixoDaData}` : ''}
              </p>
              <SituacaoDaVersao caminho={caminho} versoes={versoes} versao={versao} dia={dia} />
            </CardHeader>
            <CardContent className="prose prose-slate dark:prose-invert max-w-none break-words">
              <div className="space-y-8">
                {/* Os links entre Termos e Política mantêm a versão escolhida (LinkEntreTextos). */}
                <VersaoEscolhida.Provider value={escolhida}>
                  <Texto />
                </VersaoEscolhida.Provider>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}

const LINK = 'font-medium text-primary underline underline-offset-2';

function SituacaoDaVersao({
  caminho,
  versoes,
  versao,
  dia,
}: {
  caminho: string;
  versoes: readonly VersaoDoTexto[];
  versao: string;
  dia: string;
}) {
  const situacao = situacaoDaVersao(versoes, versao, dia);
  const emVigor = versaoEmVigor(versoes, dia);
  const seguinte = versaoSeguinte(versoes, versao);
  const ate = seguinte?.valeDesde ? dataNumerica(diaAnterior(seguinte.valeDesde)) : null;
  const linkDa = (v: string) => `${caminho}?versao=${v}`;

  if (situacao === 'em_vigor') {
    const futuras = versoesFuturas(versoes, dia);
    return (
      <div className="text-center text-muted-foreground space-y-2" data-situacao-da-versao="em_vigor">
        <p>{ate ? `Versão em vigor até ${ate}.` : 'Versão em vigor.'}</p>
        {futuras.map((f) => (
          <p key={f.versao} className="rounded-md border border-info/30 bg-info/10 px-3 py-2 text-info">
            Nova versão, de {dataPorExtenso(f.versao)}: passa a valer em {dataNumerica(f.valeDesde as string)}.{' '}
            <Link to={linkDa(f.versao)} className={LINK}>
              Ler a versão de {dataNumerica(f.versao)}
            </Link>
          </p>
        ))}
      </div>
    );
  }

  const linkDaEmVigor = (
    <Link to={caminho} className={LINK}>
      Ler a versão em vigor, de {dataNumerica(emVigor.versao)}
    </Link>
  );

  if (situacao === 'futura') {
    const desde = versoes.find((v) => v.versao === versao)?.valeDesde as string;
    // Entre hoje e o dia desta, pode valer mais de uma versão (duas anunciadas).
    const entre = versoes.slice(
      versoes.findIndex((v) => v.versao === emVigor.versao),
      versoes.findIndex((v) => v.versao === versao),
    );
    const ateLa = entre
      .map((v, i) => (i === 0 ? `a versão de ${dataPorExtenso(v.versao)}` : `a partir de ${dataNumerica(v.valeDesde as string)}, a de ${dataPorExtenso(v.versao)}`))
      .join(' e, ');
    return (
      <div
        className="text-center rounded-md border border-info/30 bg-info/10 px-3 py-2 text-info space-y-1"
        data-situacao-da-versao="futura"
      >
        <p>
          Esta versão passa a valer em {dataNumerica(desde)}
          {ate ? ` e vale até ${ate}` : ''}. Até lá, vale {ateLa}.
        </p>
        <p>{linkDaEmVigor}</p>
      </div>
    );
  }

  return (
    <div className="text-center text-muted-foreground space-y-1" data-situacao-da-versao="anterior">
      <p>{ate ? `Esta versão valeu até ${ate}. Ela não vale mais.` : 'Esta versão não vale mais.'}</p>
      <p>{linkDaEmVigor}</p>
    </div>
  );
}
