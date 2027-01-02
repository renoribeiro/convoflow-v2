/**
 * Configurações › Segurança › "Código do celular na entrada" (S02, checkup
 * 2026-12, item 3).
 *
 * Cadastra o aplicativo autenticador do celular (Google Authenticator,
 * Microsoft Authenticator, 1Password, Authy...) como segundo passo da entrada.
 * Dá para cadastrar mais de um (o do celular e o de um aparelho reserva): o
 * código de qualquer um deles serve. Com pelo menos um, a entrada pede senha
 * e código (src/lib/auth/segundoPasso.ts).
 *
 * Quem decide é o Supabase Auth (MFA TOTP): cadastrar é `mfa.enroll` e
 * confirmar com o primeiro código (`challengeAndVerify`); remover é
 * `mfa.unenroll`, que o Supabase só aceita com a sessão no nível 2, ou seja,
 * depois do código. O segredo do QR Code nunca vai para o log.
 *
 * Para o Superadmin, o servidor ainda NÃO exige o código: a exigência fica
 * pronta e desligada até todos cadastrarem
 * (docs/RUNBOOK_segundo_passo_superadmin.md).
 */
import { comMarca, nomeDaMarca } from '@/lib/marca/atual';
import { useCallback, useEffect, useState } from 'react';
import type { Factor } from '@supabase/supabase-js';
import { AlertTriangle, Check, Copy, Loader2, Plus, Smartphone, Trash2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { supabase } from '@/integrations/supabase/client';
import { useRole } from '@/contexts/TenantContext';
import { logger } from '@/lib/logger';
import { conferirEmAlgumCelular, limparCodigo } from '@/lib/auth/segundoPasso';

export const CELULAR_ERRO_GENERICO = 'Não deu certo agora. Tente de novo em alguns minutos.';
export const CELULAR_NOME_REPETIDO = 'Você já tem um celular com esse nome. Escolha outro nome.';
export const CELULAR_CADASTRADO =
  'Celular cadastrado. Da próxima vez que entrar, o ConvoFlow vai pedir a senha e o código dele.';
export const CELULAR_REMOVIDO = 'Celular removido. O código dele não serve mais para entrar.';
export const CELULAR_RECOMENDA_RESERVA =
  'Cadastre também um segundo aparelho (um celular reserva ou um tablet). Se perder um, entra com o outro.';
export const CELULAR_AVISO_SUPERADMIN =
  'Superadmin: em breve o código do celular vai ser obrigatório para o seu cargo. Cadastre pelo menos um, de preferência dois.';
export const CELULAR_ULTIMO =
  'É o seu único celular cadastrado: sem ele, a entrada volta a pedir só a senha.';

interface Novo {
  id: string;
  qr: string;
  segredo: string;
}

const enderecoDoQr = (qr: string) => (qr.startsWith('data:') ? qr : `data:image/svg+xml;utf-8,${qr}`);

export function SegundoPassoSettings() {
  const papel = useRole();
  const [lista, setLista] = useState<Factor[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [sucesso, setSucesso] = useState<string | null>(null);
  const [nome, setNome] = useState('');
  const [novo, setNovo] = useState<Novo | null>(null);
  const [codigo, setCodigo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [removendo, setRemovendo] = useState<string | null>(null);
  const [segredoCopiado, setSegredoCopiado] = useState(false);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.auth.mfa.listFactors();
    if (error) {
      logger.warn('[SegundoPasso] listFactors falhou', { code: error.code, message: error.message });
      setErro(CELULAR_ERRO_GENERICO);
      setLista([]);
      return;
    }
    setLista(data.all.filter((f) => f.factor_type === 'totp'));
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const confirmados = (lista ?? []).filter((f) => f.status === 'verified');

  const comecar = async () => {
    setErro(null);
    setSucesso(null);
    const nomeEscolhido = nome.trim() || `Celular ${confirmados.length + 1}`;
    if (confirmados.some((f) => (f.friendly_name ?? '') === nomeEscolhido)) {
      setErro(CELULAR_NOME_REPETIDO);
      return;
    }
    setOcupado(true);
    try {
      // Cadastro pela metade (QR lido e nunca confirmado) não vale para nada
      // e prende o nome: sai antes de começar outro.
      for (const f of (lista ?? []).filter((x) => x.status !== 'verified')) {
        await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: nomeEscolhido,
        issuer: nomeDaMarca(),
      });
      if (error) {
        logger.warn('[SegundoPasso] enroll falhou', { code: error.code });
        setErro(CELULAR_ERRO_GENERICO);
        return;
      }
      setNovo({ id: data.id, qr: data.totp.qr_code, segredo: data.totp.secret });
      setCodigo('');
      setSegredoCopiado(false);
    } finally {
      setOcupado(false);
    }
  };

  const confirmar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novo) return;
    setErro(null);
    setOcupado(true);
    try {
      const falha = await conferirEmAlgumCelular(supabase.auth.mfa, [{ id: novo.id }], codigo);
      if (falha) {
        setErro(falha);
        setCodigo('');
        return;
      }
      setNovo(null);
      setNome('');
      setSucesso(comMarca(CELULAR_CADASTRADO));
      await carregar();
    } finally {
      setOcupado(false);
    }
  };

  const cancelar = async () => {
    if (!novo) return;
    setOcupado(true);
    try {
      await supabase.auth.mfa.unenroll({ factorId: novo.id });
    } finally {
      setNovo(null);
      setCodigo('');
      setErro(null);
      setOcupado(false);
      await carregar();
    }
  };

  const remover = async (fator: Factor) => {
    setErro(null);
    setSucesso(null);
    setOcupado(true);
    try {
      const { error } = await supabase.auth.mfa.unenroll({ factorId: fator.id });
      if (error) {
        logger.warn('[SegundoPasso] unenroll falhou', { code: error.code });
        setErro(CELULAR_ERRO_GENERICO);
        return;
      }
      // A sessão guarda a lista de celulares: pede a atualizada.
      await supabase.auth.refreshSession();
      setSucesso(CELULAR_REMOVIDO);
      setRemovendo(null);
      await carregar();
    } finally {
      setOcupado(false);
    }
  };

  const copiarSegredo = async () => {
    if (!novo) return;
    try {
      await navigator.clipboard.writeText(novo.segredo);
      setSegredoCopiado(true);
    } catch {
      setSegredoCopiado(false);
    }
  };

  return (
    <Card data-testid="segundo-passo">
      <CardHeader>
        <CardTitle>Código do celular na entrada</CardTitle>
        <CardDescription>
          Além da senha, a entrada pede um código de 6 dígitos que muda a cada 30 segundos no aplicativo do seu
          celular. Quem descobrir a sua senha não entra sem o seu celular.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {papel === 'superadmin' && confirmados.length < 2 ? (
          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>{CELULAR_AVISO_SUPERADMIN}</AlertDescription>
          </Alert>
        ) : null}

        {lista === null ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Carregando...
          </p>
        ) : confirmados.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum celular cadastrado. Hoje você entra só com a senha.
          </p>
        ) : (
          <ul className="space-y-2" aria-label="Celulares cadastrados">
            {confirmados.map((f) => (
              <li key={f.id} className="space-y-2 rounded-md border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <Smartphone className="h-4 w-4" aria-hidden="true" />
                    {f.friendly_name || 'Celular'}
                  </span>
                  {removendo === f.id ? (
                    <span className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" variant="destructive" disabled={ocupado} onClick={() => void remover(f)}>
                        Remover este celular
                      </Button>
                      <Button type="button" size="sm" variant="ghost" disabled={ocupado} onClick={() => setRemovendo(null)}>
                        Manter
                      </Button>
                    </span>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={ocupado || !!novo}
                      onClick={() => setRemovendo(f.id)}
                    >
                      <Trash2 className="mr-1 h-4 w-4" aria-hidden="true" />
                      Remover
                    </Button>
                  )}
                </div>
                {removendo === f.id && confirmados.length === 1 ? (
                  <p className="text-xs text-muted-foreground">{CELULAR_ULTIMO}</p>
                ) : null}
              </li>
            ))}
          </ul>
        )}

        {confirmados.length === 1 && !novo ? (
          <p className="text-xs text-muted-foreground">{CELULAR_RECOMENDA_RESERVA}</p>
        ) : null}

        {novo ? (
          <form onSubmit={confirmar} className="space-y-4 rounded-md border border-border p-4" data-nao-guardar="">
            <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
              <li>No celular, abra o aplicativo autenticador e toque em adicionar (o sinal de mais).</li>
              <li>Escolha ler o QR Code e aponte a câmera para o quadrado abaixo.</li>
              <li>Digite aqui o código de 6 dígitos que apareceu no aplicativo.</li>
            </ol>
            <div className="flex justify-center">
              <img
                src={enderecoDoQr(novo.qr)}
                alt="QR Code para cadastrar o celular no aplicativo autenticador"
                className="h-44 w-44 rounded bg-papel p-2"
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="segredo-do-celular">Não consegue ler o QR Code? Digite esta chave no aplicativo</Label>
              <div className="flex gap-2">
                <Input id="segredo-do-celular" value={novo.segredo} readOnly className="font-mono text-xs" />
                <Button type="button" variant="outline" onClick={() => void copiarSegredo()} aria-label="Copiar a chave">
                  {segredoCopiado ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="codigo-novo-celular">Código que apareceu no aplicativo</Label>
              <Input
                id="codigo-novo-celular"
                inputMode="numeric"
                autoComplete="one-time-code"
                // Sem maxLength: colado com espaço ("123 456") o navegador cortaria o último
                // dígito. limparCodigo já deixa só 6 algarismos.
                placeholder="000000"
                value={codigo}
                onChange={(e) => setCodigo(limparCodigo(e.target.value))}
                className="max-w-[12rem] tracking-[0.3em]"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={ocupado}>
                {ocupado ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Confirmar celular
              </Button>
              <Button type="button" variant="ghost" disabled={ocupado} onClick={() => void cancelar()}>
                Cancelar
              </Button>
            </div>
          </form>
        ) : lista !== null ? (
          <div className="space-y-2">
            <Label htmlFor="nome-do-celular">Nome do aparelho (para você reconhecer depois)</Label>
            <div className="flex flex-wrap gap-2">
              <Input
                id="nome-do-celular"
                value={nome}
                onChange={(e) => setNome(e.target.value.slice(0, 40))}
                placeholder={`Celular ${confirmados.length + 1}`}
                className="max-w-xs"
              />
              <Button type="button" disabled={ocupado} onClick={() => void comecar()}>
                {ocupado ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />}
                {confirmados.length === 0 ? 'Cadastrar celular' : 'Cadastrar outro celular'}
              </Button>
            </div>
          </div>
        ) : null}

        {erro ? (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>{erro}</AlertDescription>
          </Alert>
        ) : null}
        {sucesso ? (
          <Alert role="status">
            <Check className="h-4 w-4" />
            <AlertDescription>{sucesso}</AlertDescription>
          </Alert>
        ) : null}
      </CardContent>
    </Card>
  );
}
