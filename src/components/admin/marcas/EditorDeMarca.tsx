/**
 * Janela de edição da marca de uma Revenda (Administração › Marcas e, desde
 * a F6, o painel da própria Revenda, aba Marca). O banco confere quem pode
 * (salvar_marca: Superadmin ou a própria Revenda com login ativo; arquivos só
 * na pasta dela). Só o Superadmin liga e desliga a marca: na Revenda o
 * interruptor nem aparece (`podeDesligar` falso), e o banco ignora o campo.
 */
import { useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ImageUp, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { DicaDoCampo } from '@/components/shared/DicaDoCampo';
import { supabase } from '@/integrations/supabase/client';
import { logger } from '@/lib/logger';
import { calcularCoresDaMarca, EXEMPLO_COR_PRIMARIA, EXEMPLO_COR_SECUNDARIA } from '@/lib/marca/cores';
import {
  caminhoDaImagem,
  mensagemDoErroDaMarca,
  normalizarSite,
  problemaDaImagem,
  TIPOS_DE_IMAGEM,
  validarMarca,
  type DadosDaMarca,
} from '@/lib/marca/formulario';
import { PreviaDaMarca } from './PreviaDaMarca';

export interface MarcaGravada extends DadosDaMarca {
  id: string;
  /** Só para o cartão; os domínios têm janela própria (DominiosDaMarca). */
  dominios: Array<{ dominio: string; situacao: string }>;
}

interface Props {
  revenda: { id: string; nome: string };
  marca: MarcaGravada | null;
  aberta: boolean;
  aoFechar: () => void;
  /** Superadmin: true (padrão). Painel da Revenda: false. */
  podeDesligar?: boolean;
}

const BALDE = 'marcas';
const urlDoArquivo = (caminho: string | null) =>
  caminho ? supabase.storage.from(BALDE).getPublicUrl(caminho).data.publicUrl : null;

const VAZIA = (nome: string): DadosDaMarca => ({
  nome,
  cor_primaria: EXEMPLO_COR_PRIMARIA,
  cor_secundaria: EXEMPLO_COR_SECUNDARIA,
  email_suporte: '',
  whatsapp_suporte: '',
  logo_path: null,
  logo_escuro_path: null,
  icone_path: null,
  site_url: '',
  termos_url: '',
  // Nasce desligada: sem o endereço dos Termos da Revenda a marca não liga.
  ativa: false,
});

type CampoDeImagem = 'logo_path' | 'logo_escuro_path' | 'icone_path';
const IMAGENS: Array<{ campo: CampoDeImagem; tipo: 'logo-claro' | 'logo-escuro' | 'icone'; rotulo: string; dica: ReactNode }> = [
  {
    campo: 'logo_path', tipo: 'logo-claro', rotulo: 'Logo (tema claro)',
    dica: <DicaDoCampo rotulo="Logo (tema claro)" texto="Aparece no menu, no login e na tela de senha. PNG com fundo transparente fica melhor. Até 1 MB." />,
  },
  {
    campo: 'logo_escuro_path', tipo: 'logo-escuro', rotulo: 'Logo (tema escuro)',
    dica: <DicaDoCampo rotulo="Logo (tema escuro)" texto="Opcional. Sem ele, o tema escuro usa o logo do tema claro." />,
  },
  {
    campo: 'icone_path', tipo: 'icone', rotulo: 'Ícone (quadrado)',
    dica: <DicaDoCampo rotulo="Ícone (quadrado)" texto="Vira o ícone da aba do navegador, do app instalado e do menu recolhido. Quadrado, 512 por 512 de preferência." />,
  },
];

function CampoDeCor(props: {
  id: string;
  rotulo: string;
  dica: ReactNode;
  valor: string;
  exemplo: string;
  erro?: string;
  aoMudar: (v: string) => void;
}) {
  const { id, rotulo, dica, valor, exemplo, erro, aoMudar } = props;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5">
        <Label htmlFor={id}>{rotulo}</Label>
        {dica}
      </div>
      <div className="flex gap-2">
        <input
          type="color"
          aria-label={`Escolher a ${rotulo.toLowerCase()}`}
          className="h-10 w-12 shrink-0 cursor-pointer rounded-md border border-input bg-background p-1"
          value={/^#[0-9a-f]{6}$/i.test(valor) ? valor : exemplo}
          onChange={(e) => aoMudar(e.target.value)}
        />
        <Input id={id} value={valor} placeholder={exemplo} onChange={(e) => aoMudar(e.target.value.trim().toLowerCase())} />
      </div>
      {erro && <p className="text-xs text-destructive">{erro}</p>}
    </div>
  );
}

export function EditorDeMarca({ revenda, marca, aberta, aoFechar, podeDesligar = true }: Props) {
  const qc = useQueryClient();
  const [dados, setDados] = useState<DadosDaMarca>(() => {
    if (!marca) return VAZIA(revenda.nome);
    const { id: _id, dominios: _dominios, ...resto } = marca;
    return { ...resto, site_url: resto.site_url ?? '', termos_url: resto.termos_url ?? '' };
  });
  const [enviando, setEnviando] = useState<CampoDeImagem | null>(null);
  const [tentouSalvar, setTentouSalvar] = useState(false);

  const erros = validarMarca(dados);
  const cores = useMemo(
    () => calcularCoresDaMarca(dados.cor_primaria.trim(), dados.cor_secundaria.trim()),
    [dados.cor_primaria, dados.cor_secundaria],
  );

  const mudar = <K extends keyof DadosDaMarca>(campo: K, valor: DadosDaMarca[K]) =>
    setDados((d) => ({ ...d, [campo]: valor }));

  async function enviarImagem(campo: CampoDeImagem, tipo: 'logo-claro' | 'logo-escuro' | 'icone', arquivo: File | undefined) {
    if (!arquivo) return;
    const problema = problemaDaImagem(arquivo);
    if (problema) {
      toast.error(problema);
      return;
    }
    setEnviando(campo);
    try {
      const caminho = caminhoDaImagem(revenda.id, tipo, arquivo);
      const { error } = await supabase.storage.from(BALDE).upload(caminho, arquivo, { contentType: arquivo.type, upsert: false });
      if (error) throw error;
      mudar(campo, caminho);
    } catch (erro) {
      logger.error('Envio de imagem da marca falhou', { erro: String(erro) });
      toast.error('Não foi possível enviar a imagem. Tente de novo.');
    } finally {
      setEnviando(null);
    }
  }

  const salvar = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('salvar_marca' as never, {
        p_revenda_id: revenda.id,
        p_dados: {
          ...dados,
          nome: dados.nome.trim(),
          email_suporte: dados.email_suporte.trim(),
          whatsapp_suporte: dados.whatsapp_suporte.trim(),
          site_url: normalizarSite(dados.site_url),
          termos_url: normalizarSite(dados.termos_url),
        },
      } as never);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Marca salva', { description: 'Quem abrir o sistema por um domínio pronto desta marca já vê a marca nova (recarregando a página).' });
      qc.invalidateQueries({ queryKey: ['revendas'] });
      aoFechar();
    },
    onError: (erro: { code?: string; message?: string }) => {
      logger.error('Salvar marca falhou', { code: erro?.code });
      toast.error(mensagemDoErroDaMarca(erro));
    },
  });

  const podeSalvar = Object.keys(erros).length === 0 && !enviando && !salvar.isPending;
  const erroVisivel = (campo: keyof typeof erros) => (tentouSalvar ? erros[campo] : undefined);
  const avisosDeFundo = cores?.avisos.filter((a) => a.fundo) ?? [];
  const avisosDeTexto = cores?.avisos.filter((a) => !a.fundo) ?? [];

  return (
    <Dialog open={aberta} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Marca de {revenda.nome}</DialogTitle>
          <DialogDescription>
            O que os clientes desta Revenda veem quando abrem o sistema por um dos domínios dela: nome, logo, ícone e cores.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <Label htmlFor="marca-nome">Nome da marca</Label>
                <DicaDoCampo rotulo="Nome da marca" texto="Substitui o nome do sistema nas telas, na ajuda, no título da aba e no app instalado. Até 40 letras." />
              </div>
              <Input id="marca-nome" value={dados.nome} maxLength={40} onChange={(e) => mudar('nome', e.target.value)} />
              {erroVisivel('nome') && <p className="text-xs text-destructive">{erroVisivel('nome')}</p>}
            </div>
            {podeDesligar && (
              <div className="flex items-end gap-3 pb-1">
                <Switch
                  id="marca-ativa"
                  checked={dados.ativa}
                  disabled={!dados.ativa && !dados.termos_url.trim()}
                  onCheckedChange={(v) => mudar('ativa', v)}
                />
                <div className="flex items-center gap-1.5">
                  <Label htmlFor="marca-ativa">Marca ligada</Label>
                  <DicaDoCampo rotulo="Marca ligada" texto="Desligada, os domínios desta Revenda abrem com a marca padrão. Só liga com o endereço dos Termos de Uso da Revenda preenchido." />
                  {!dados.ativa && !dados.termos_url.trim() && (
                    <span className="text-xs text-warning">Desligada: falta o link dos Termos.</span>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <CampoDeCor
              id="marca-cor_primaria"
              rotulo="Cor principal"
              dica={<DicaDoCampo rotulo="Cor principal" texto="Botões, item ativo do menu e destaques. Se não der leitura, o sistema ajusta sozinho e avisa abaixo." />}
              valor={dados.cor_primaria}
              exemplo={EXEMPLO_COR_PRIMARIA}
              erro={erroVisivel('cor_primaria')}
              aoMudar={(v) => mudar('cor_primaria', v)}
            />
            <CampoDeCor
              id="marca-cor_secundaria"
              rotulo="Cor secundária"
              dica={<DicaDoCampo rotulo="Cor secundária" texto="Links e destaques secundários. Se não der leitura, o sistema ajusta sozinho e avisa abaixo." />}
              valor={dados.cor_secundaria}
              exemplo={EXEMPLO_COR_SECUNDARIA}
              erro={erroVisivel('cor_secundaria')}
              aoMudar={(v) => mudar('cor_secundaria', v)}
            />
          </div>

          {cores && (avisosDeFundo.length > 0 || avisosDeTexto.length > 0) && (
            <div
              role="status"
              className="space-y-2 rounded-md border border-warning/30 bg-warning/10 p-3 text-sm"
              data-testid="avisos-de-contraste"
            >
              <p className="flex items-center gap-2 font-medium text-warning">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                {avisosDeFundo.length > 0
                  ? 'Uma das cores não dá leitura como fundo de botão: o sistema ajustou.'
                  : 'As cores foram ajustadas onde viram texto, para dar leitura.'}
              </p>
              <ul className="space-y-1 text-xs text-foreground">
                {cores.avisos.map((a) => (
                  <li key={`${a.cor}-${a.onde}`} className="flex flex-wrap items-center gap-2">
                    <span
                      className="inline-block h-3.5 w-3.5 rounded-sm border border-border"
                      style={{ backgroundColor: a.escolhida } as CSSProperties}
                    />
                    <span aria-hidden>→</span>
                    <span
                      className="inline-block h-3.5 w-3.5 rounded-sm border border-border"
                      style={{ backgroundColor: a.usada } as CSSProperties}
                    />
                    <span>
                      {a.onde}: {a.escolhida} vira {a.usada}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                A cor gravada continua a escolhida. Para não ter ajuste, escolha uma cor mais escura ou mais clara.
              </p>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-3">
            {IMAGENS.map(({ campo, tipo, rotulo, dica }) => {
              const url = urlDoArquivo(dados[campo]);
              return (
                <div key={campo} className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <Label htmlFor={`marca-${campo}`}>{rotulo}</Label>
                    {dica}
                  </div>
                  <div className="flex h-16 items-center justify-center rounded-md border border-dashed border-border bg-muted/40 p-2">
                    {url ? <img src={url} alt={rotulo} className="max-h-full max-w-full object-contain" /> : <span className="text-xs text-muted-foreground">Sem imagem</span>}
                  </div>
                  <div className="flex gap-2">
                    <Button asChild variant="outline" size="sm" className="flex-1">
                      <label htmlFor={`marca-${campo}`} className="cursor-pointer">
                        {enviando === campo ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageUp className="h-4 w-4" />}
                        Enviar
                      </label>
                    </Button>
                    {dados[campo] && (
                      <Button variant="ghost" size="sm" type="button" onClick={() => mudar(campo, null)}>
                        Tirar
                      </Button>
                    )}
                  </div>
                  <input
                    id={`marca-${campo}`}
                    type="file"
                    accept={TIPOS_DE_IMAGEM.join(',')}
                    className="sr-only"
                    onChange={(e) => {
                      void enviarImagem(campo, tipo, e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </div>
              );
            })}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <Label htmlFor="marca-email">Email de suporte</Label>
                <DicaDoCampo rotulo="Email de suporte" texto="Os clientes da Revenda falam com ela. Este email aparece no lugar do email do suporte nas telas e na ajuda." />
              </div>
              <Input id="marca-email" type="email" value={dados.email_suporte} onChange={(e) => mudar('email_suporte', e.target.value)} />
              {erroVisivel('email_suporte') && <p className="text-xs text-destructive">{erroVisivel('email_suporte')}</p>}
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <Label htmlFor="marca-whatsapp">Link do WhatsApp de suporte</Label>
                <DicaDoCampo rotulo="Link do WhatsApp de suporte" texto="Opcional. Link wa.me da Revenda. Só quem está logado lê este link." />
              </div>
              <Input id="marca-whatsapp" value={dados.whatsapp_suporte} placeholder="https://wa.me/..." onChange={(e) => mudar('whatsapp_suporte', e.target.value)} />
              {erroVisivel('whatsapp_suporte') && <p className="text-xs text-destructive">{erroVisivel('whatsapp_suporte')}</p>}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Label htmlFor="marca-site">Site da Revenda</Label>
              <DicaDoCampo
                rotulo="Site da Revenda"
                texto="Opcional. O link Voltar ao início da tela de login leva para cá. Sem ele, o link não aparece no domínio da Revenda."
              />
            </div>
            <Input
              id="marca-site"
              value={dados.site_url}
              placeholder="https://www.suaempresa.com.br"
              onChange={(e) => mudar('site_url', e.target.value)}
            />
            {erroVisivel('site_url') && <p className="text-xs text-destructive">{erroVisivel('site_url')}</p>}
            <p className="text-xs text-muted-foreground">Os domínios ficam no botão Domínios, no cartão da Revenda.</p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <Label htmlFor="marca-termos">Termos de Uso da Revenda</Label>
              <DicaDoCampo
                rotulo="Termos de Uso da Revenda"
                texto="O cliente da Revenda aceita os Termos dela. Este endereço aparece na tela de login da marca. Sem ele a marca não pode ser ligada."
              />
            </div>
            <Input
              id="marca-termos"
              value={dados.termos_url}
              placeholder="https://www.suaempresa.com.br/termos"
              onChange={(e) => mudar('termos_url', e.target.value)}
            />
            {erroVisivel('termos_url') && <p className="text-xs text-destructive">{erroVisivel('termos_url')}</p>}
          </div>

          {cores && (
            <div className="space-y-2">
              <p className="text-sm font-medium">Prévia</p>
              <PreviaDaMarca
                nome={dados.nome.trim() || revenda.nome}
                cores={cores}
                logoClaro={urlDoArquivo(dados.logo_path)}
                logoEscuro={urlDoArquivo(dados.logo_escuro_path)}
                icone={urlDoArquivo(dados.icone_path)}
              />
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" type="button" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={salvar.isPending || !!enviando}
            onClick={() => {
              setTentouSalvar(true);
              if (podeSalvar) salvar.mutate();
            }}
          >
            {salvar.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Salvar marca
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
