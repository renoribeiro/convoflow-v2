/**
 * /api/manifesto: o manifesto do app instalado com a marca do DOMÍNIO pedido
 * (Revenda, F7, 30/11/2026). A regra mora em src/lib/marca/manifesto.ts.
 *
 * A marca vem do cabeçalho Host (o domínio que o navegador abriu), nunca de
 * parâmetro. Lê só a função pública `marca_do_dominio`, com a chave pública
 * do site (as mesmas variáveis VITE_SUPABASE_* do build).
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { responderManifesto, type MarcaDoManifesto } from '../src/lib/marca/manifesto.ts';

const ESPERA_MS = 3000;

async function comPrazo(url: string, init: RequestInit): Promise<Response> {
  const controle = new AbortController();
  const relogio = setTimeout(() => controle.abort(), ESPERA_MS);
  try {
    return await fetch(url, { ...init, signal: controle.signal });
  } finally {
    clearTimeout(relogio);
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const supabaseUrl = (process.env.VITE_SUPABASE_URL ?? '').replace(/\/+$/, '');
  const chave = process.env.VITE_SUPABASE_ANON_KEY ?? '';

  const resposta = await responderManifesto(req.headers.host, {
    supabaseUrl,
    async buscarMarca(dominio: string): Promise<MarcaDoManifesto | null> {
      if (!supabaseUrl || !chave) throw new Error('sem configuração');
      const r = await comPrazo(`${supabaseUrl}/rest/v1/rpc/marca_do_dominio`, {
        method: 'POST',
        headers: { apikey: chave, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_dominio: dominio }),
      });
      if (!r.ok) throw new Error(`marca_do_dominio ${r.status}`);
      const linhas = (await r.json()) as MarcaDoManifesto[];
      return Array.isArray(linhas) && linhas[0] ? linhas[0] : null;
    },
    async baixarIcone(url: string): Promise<Uint8Array | null> {
      const r = await comPrazo(url, { headers: { Range: 'bytes=0-65535' } });
      if (!r.ok) return null;
      return new Uint8Array(await r.arrayBuffer());
    },
  });

  res.statusCode = resposta.status;
  for (const [k, v] of Object.entries(resposta.cabecalhos)) res.setHeader(k, v);
  res.end(resposta.corpo);
}
