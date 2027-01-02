/**
 * "Dados para a nota fiscal" da Revenda (F4): a nota da cobrança da Revenda
 * sai com estes dados. O Superadmin preenche por qualquer Revenda; a própria
 * Revenda preenche os dela (o banco confere: revenda_salvar_dados_fiscais).
 * Mesmo formulário e mesma validação dos dados da Conta.
 *
 * Cidade da Receita (E0244 e E0245): com CNPJ, depois de salvar a cidade é
 * consultada na Receita; se for outra, a janela fica aberta com o aviso e o
 * botão "Usar o endereço da Receita". Com CPF, a caixa da cidade é obrigatória.
 * A nota de fatura parada pela cidade aparece aqui com o mesmo texto do painel.
 */
import { useState } from 'react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { DadosFiscaisForm } from '@/components/billing/DadosFiscaisForm';
import { MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  avisoDaCidade,
  formularioComEnderecoDaReceita,
  fraseDoCnpjEmOutraCidade,
  mensagemDoErroAoSalvar,
  textoDaNotaParada,
  type FormularioDadosFiscais,
} from '@/lib/billing/dadosFiscais';
import { logger } from '@/lib/logger';
import { useDadosFiscaisDaRevenda, useSalvarDadosFiscaisDaRevenda } from '@/lib/revenda/cobranca';

export function DadosFiscaisDaRevenda(props: { revendaId?: string | null; nome: string; aberta: boolean; aoFechar: () => void }) {
  const { revendaId, nome, aberta, aoFechar } = props;
  const dados = useDadosFiscaisDaRevenda(revendaId, aberta);
  const salvar = useSalvarDadosFiscaisDaRevenda(revendaId);
  const [erro, setErro] = useState<string | null>(null);
  const [inicialDaReceita, setInicialDaReceita] = useState<FormularioDadosFiscais | null>(null);
  const linha = dados.data?.linha ?? null;
  const aviso = avisoDaCidade(linha);
  const parada = textoDaNotaParada(linha);
  return (
    <Dialog open={aberta} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Dados para a nota fiscal</DialogTitle>
          <DialogDescription>A nota fiscal da cobrança de {nome} sai com estes dados, uma por fatura paga.</DialogDescription>
        </DialogHeader>
        {dados.isLoading && <Skeleton className="h-64 w-full" />}
        {dados.isError && <p className="text-sm text-destructive">Não foi possível carregar os dados. Tente de novo.</p>}
        {parada && (
          <p className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive" role="alert">
            {parada}
          </p>
        )}
        {aviso?.tipo === 'cnpj_em_outra_cidade' && dados.data && (
          <div className="space-y-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-sm" data-testid="aviso-cidade-da-receita">
            <p className="flex items-start gap-2 text-warning">
              <MapPin className="mt-0.5 h-4 w-4 flex-shrink-0" /> {fraseDoCnpjEmOutraCidade(aviso.cidade, aviso.uf)}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setInicialDaReceita(formularioComEnderecoDaReceita(dados.data!.form, aviso.endereco))}
            >
              Usar o endereço da Receita
            </Button>
          </div>
        )}
        {dados.data && (
          <DadosFiscaisForm
            key={inicialDaReceita ? 'receita' : 'linha'}
            inicial={inicialDaReceita ?? dados.data.form}
            salvando={salvar.isPending}
            erroDoServidor={erro}
            rotuloSalvar="Salvar dados"
            onCancelar={aoFechar}
            onSalvar={(form) => {
              setErro(null);
              salvar.mutate(form, {
                onSuccess: (salvo) => {
                  setInicialDaReceita(null);
                  const depois = avisoDaCidade(salvo);
                  if (depois?.tipo === 'cnpj_em_outra_cidade') {
                    // Fica aberta: o aviso e o botão aparecem em cima do formulário.
                    toast.warning(`Dados salvos. ${fraseDoCnpjEmOutraCidade(depois.cidade, depois.uf)}`);
                    return;
                  }
                  toast.success('Dados da nota fiscal salvos');
                  aoFechar();
                },
                onError: (e: { code?: string; message?: string }) => {
                  logger.error('Salvar dados fiscais da Revenda falhou', { code: e?.code });
                  setErro(mensagemDoErroAoSalvar(e));
                },
              });
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
