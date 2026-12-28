import { EmailQuebravel } from '@/components/shared/EmailQuebravel';
import { useState } from 'react';
import { AlertTriangle, CheckCircle2, FileText, Loader2, MapPin, Pencil } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { useDadosFiscais, useSalvarDadosFiscais } from '@/hooks/useDadosFiscais';
import {
  avisoDaCidade,
  documentoMascarado,
  enderecoResumido,
  formularioComEnderecoDaReceita,
  formularioDaLinha,
  fraseDoCnpjEmOutraCidade,
  textoDaNotaParada,
  type FormularioDadosFiscais,
} from '@/lib/billing/dadosFiscais';
import { DadosFiscaisForm } from '@/components/billing/DadosFiscaisForm';

/**
 * "Dados para a nota fiscal" da Conta: resumo (com o documento mascarado) e
 * "Alterar", ou o formulário quando ainda não há dados.
 *
 *   podeEditar   só o Gerente da Conta grava (o RLS confere de novo). O
 *                superadmin vê o resumo, sem botão.
 *   obrigatorio  mostra o selo "Obrigatório para assinar". Conta com acesso
 *                manual não paga, então não precisa (o selo some), mas o
 *                checkout continua exigindo os dados se ela decidir assinar.
 *   semCartao    o conteúdo sem a moldura do Card (na tela de bloqueio, que já
 *                é um cartão).
 *
 * Avisos da cidade (E0244 e E0245): CNPJ em outra cidade na Receita, com o
 * botão "Usar o endereço da Receita" (abre o formulário já preenchido, para
 * conferir e salvar); CPF sem a cidade confirmada (o formulário abre com a
 * caixa); e a nota que parou pela cidade, com o mesmo texto do sino.
 */
interface Props {
  contaId: string | null;
  podeEditar: boolean;
  obrigatorio?: boolean;
  emailPadrao?: string;
  semCartao?: boolean;
}

export function DadosFiscaisCard({ contaId, podeEditar, obrigatorio = false, emailPadrao = '', semCartao = false }: Props) {
  const { dados, completos, carregando, erro } = useDadosFiscais(contaId);
  const salvar = useSalvarDadosFiscais(contaId);
  const { toast } = useToast();
  const [editando, setEditando] = useState(false);
  const [erroAoSalvar, setErroAoSalvar] = useState<string | null>(null);
  // "Usar o endereço da Receita": o formulário abre com ele (e remonta pela chave).
  const [inicialDaReceita, setInicialDaReceita] = useState<FormularioDadosFiscais | null>(null);

  const mostrarFormulario = podeEditar && (editando || !completos);
  const aviso = avisoDaCidade(dados);
  const parada = textoDaNotaParada(dados);

  const usarEnderecoDaReceita = () => {
    if (aviso?.tipo !== 'cnpj_em_outra_cidade') return;
    setInicialDaReceita(formularioComEnderecoDaReceita(formularioDaLinha(dados, emailPadrao), aviso.endereco));
    setErroAoSalvar(null);
    setEditando(true);
  };

  const avisos = (
    <>
      {parada ? (
        <p className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive" role="alert" data-testid="nota-parada-pela-cidade">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" /> {parada}
        </p>
      ) : null}
      {aviso?.tipo === 'cnpj_em_outra_cidade' ? (
        <div className="space-y-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-sm" data-testid="aviso-cidade-da-receita">
          <p className="flex items-start gap-2 text-warning">
            <MapPin className="mt-0.5 h-4 w-4 flex-shrink-0" /> {fraseDoCnpjEmOutraCidade(aviso.cidade, aviso.uf)}
          </p>
          {podeEditar ? (
            <Button type="button" variant="outline" size="sm" onClick={usarEnderecoDaReceita}>
              Usar o endereço da Receita
            </Button>
          ) : null}
        </div>
      ) : null}
      {aviso?.tipo === 'cpf_sem_confirmacao' ? (
        <p className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-sm text-warning" data-testid="aviso-cidade-do-cpf">
          <MapPin className="mt-0.5 h-4 w-4 flex-shrink-0" />
          {podeEditar
            ? 'Confirme que a cidade do endereço é a do cadastro do seu CPF na Receita Federal: marque a caixa no fim do formulário e salve. Sem isso a nota fiscal não sai.'
            : 'O Gerente ainda não confirmou que a cidade é a do cadastro do CPF na Receita. Sem isso a nota fiscal não sai.'}
        </p>
      ) : null}
    </>
  );

  const titulo = (
    <span className="flex flex-wrap items-center gap-2">
      <FileText className="h-5 w-5" /> Dados para a nota fiscal
      {completos ? (
        <Badge className="bg-success/10 text-success hover:bg-success/10">
          <CheckCircle2 className="mr-1 h-3 w-3" /> Preenchidos
        </Badge>
      ) : obrigatorio ? (
        <Badge className="bg-warning/10 text-warning hover:bg-warning/10">Obrigatório para assinar</Badge>
      ) : null}
    </span>
  );
  const descricao = podeEditar
    ? 'A nota fiscal de cada cobrança sai com estes dados e chega neste email. Só o Gerente da Conta vê e altera.'
    : 'Os dados que a Conta informou para a nota fiscal. Só o Gerente da Conta altera.';

  const corpo = carregando ? (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" /> Carregando…
    </p>
  ) : erro ? (
    <p className="flex items-center gap-2 text-sm text-destructive">
      <AlertTriangle className="h-4 w-4" /> {erro.message}
    </p>
  ) : mostrarFormulario ? (
    <DadosFiscaisForm
      key={inicialDaReceita ? 'receita' : 'linha'}
      inicial={inicialDaReceita ?? formularioDaLinha(dados, emailPadrao)}
      salvando={salvar.isPending}
      erroDoServidor={erroAoSalvar}
      rotuloSalvar={dados ? 'Salvar alterações' : 'Salvar dados'}
      onCancelar={dados && completos ? () => { setEditando(false); setInicialDaReceita(null); setErroAoSalvar(null); } : undefined}
      onSalvar={(form) => {
        setErroAoSalvar(null);
        salvar.mutate(form, {
          onSuccess: (salvo) => {
            setEditando(false);
            setInicialDaReceita(null);
            const depois = avisoDaCidade(salvo);
            toast(
              depois?.tipo === 'cnpj_em_outra_cidade'
                ? { title: 'Dados salvos. Confira a cidade', description: fraseDoCnpjEmOutraCidade(depois.cidade, depois.uf) }
                : { title: 'Dados salvos', description: 'A nota fiscal das próximas cobranças sai com estes dados.' },
            );
          },
          onError: (e) => setErroAoSalvar(e instanceof Error ? e.message : 'Não foi possível salvar os dados.'),
        });
      }}
    />
  ) : dados ? (
    <div className="space-y-3 text-sm" data-testid="dados-fiscais-resumo">
      <dl className="grid gap-3 sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">{dados.person_type === 'cpf' ? 'Nome' : 'Razão social'}</dt>
          <dd className="font-medium break-words">{dados.legal_name}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Documento</dt>
          <dd className="font-mono text-xs">{documentoMascarado(dados.person_type, dados.tax_id)}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-muted-foreground">Endereço</dt>
          <dd className="break-words">{enderecoResumido(dados)}</dd>
        </div>
        <div className="sm:col-span-2">
          <dt className="text-muted-foreground">Email da nota</dt>
          <dd><EmailQuebravel email={dados.invoice_email} /></dd>
        </div>
      </dl>
      {podeEditar ? (
        <Button variant="outline" size="sm" className="gap-2" onClick={() => setEditando(true)}>
          <Pencil className="h-4 w-4" /> Alterar
        </Button>
      ) : null}
    </div>
  ) : (
    <p className="text-sm text-muted-foreground">A Conta ainda não informou os dados para a nota fiscal.</p>
  );

  const conteudo =
    carregando || erro ? (
      corpo
    ) : (
      <div className="space-y-3">
        {avisos}
        {corpo}
      </div>
    );

  if (semCartao) {
    return (
      <section className="space-y-3 rounded-md border p-4 text-left" aria-label="Dados para a nota fiscal">
        <div className="space-y-1">
          <h3 className="text-base font-semibold">{titulo}</h3>
          <p className="text-xs text-muted-foreground">{descricao}</p>
        </div>
        {conteudo}
      </section>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{titulo}</CardTitle>
        <CardDescription>{descricao}</CardDescription>
      </CardHeader>
      <CardContent>{conteudo}</CardContent>
    </Card>
  );
}
