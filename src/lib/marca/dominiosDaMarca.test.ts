/**
 * Domínios das marcas (Revenda F2): a lógica do servidor em
 * supabase/functions/_shared/dominios-marca.ts. Tudo com Vercel, DNS e banco
 * de mentira; o lado do banco de verdade está em docs/teste_marcas.sql (M9).
 */
import { describe, expect, it } from 'vitest';
import {
  ErroDoVercel,
  RecusaDoDominio,
  SITUACOES,
  adicionarDominio,
  caaBloqueiaLetsEncrypt,
  conferirDominio,
  criarClienteVercel,
  decidirSituacao,
  lerCaa,
  lerRegistroCaa,
  nomeRelativo,
  registrosDoDns,
  removerDominio,
  sondarCertificado,
  type BancoDosDominios,
  type ClienteVercel,
  type DependenciasDaConferencia,
  type DnsNoVercel,
  type DominioNoVercel,
  type EntradaDaSituacao,
  type LinhaDoDominio,
  type ResultadoDaConferencia,
} from '../../../supabase/functions/_shared/dominios-marca.ts';
import { ROTULO_DA_SITUACAO, SITUACOES_DO_DOMINIO, situacaoSegura } from './situacaoDoDominio';

const MARCA_A = 'aaaaaaaa-0000-4000-8000-0000000000a1';
const MARCA_B = 'aaaaaaaa-0000-4000-8000-0000000000b1';
const AGORA = new Date('2026-11-27T12:00:00Z');

const subdominio = (extra: Partial<DominioNoVercel> = {}): DominioNoVercel => ({
  name: 'app.alfa.example',
  apexName: 'alfa.example',
  verified: true,
  verification: [],
  ...extra,
});
const dnsCerto: DnsNoVercel = {
  misconfigured: false,
  recommendedCNAME: [
    { rank: 2, value: 'cname.vercel-dns.com.' },
    { rank: 1, value: '380b647f661a7dac.vercel-dns-016.com.' },
  ],
  recommendedIPv4: [{ rank: 1, value: ['192.0.2.10', '192.0.2.20'] }],
  conflicts: [],
};
const dnsErrado: DnsNoVercel = { ...dnsCerto, misconfigured: true };

const entrada = (e: Partial<EntradaDaSituacao>): EntradaDaSituacao => ({
  dominio: subdominio(),
  dns: dnsCerto,
  caa: { bloqueia: false, onde: null, registros: [] },
  certificado: 'ok',
  situacaoAnterior: null,
  dnsOkEm: null,
  agora: AGORA,
  ...e,
});

describe('situação do domínio (o que a tela mostra)', () => {
  it('a tela e o servidor têm as mesmas cinco situações, cada uma com rótulo', () => {
    expect([...SITUACOES]).toEqual([...SITUACOES_DO_DOMINIO]);
    expect(Object.values(ROTULO_DA_SITUACAO)).toEqual([
      'Aguardando DNS',
      'DNS ok',
      'Certificado sendo emitido',
      'Pronto',
      'Erro',
    ]);
    expect(situacaoSegura('pronto')).toBe('pronto');
    expect(situacaoSegura('inventada')).toBe('aguardando_dns');
  });

  it('CNAME ainda não aponta: aguardando DNS, com o que falta', () => {
    const s = decidirSituacao(entrada({ dns: dnsErrado, certificado: 'nao_testado' }));
    expect(s.situacao).toBe('aguardando_dns');
    expect(s.motivo).toMatch(/CNAME ainda não aponta/);
    expect(s.dnsOkEm).toBeNull();
  });

  it('domínio raiz sem o registro A: fala do registro A', () => {
    const s = decidirSituacao(entrada({ dominio: subdominio({ name: 'alfa.example' }), dns: dnsErrado }));
    expect(s.motivo).toMatch(/registro A/);
  });

  it('falta a prova de dono: aguardando DNS, pede o TXT', () => {
    const s = decidirSituacao(entrada({ dominio: subdominio({ verified: false }) }));
    expect(s.situacao).toBe('aguardando_dns');
    expect(s.motivo).toMatch(/TXT/);
  });

  it('registro antigo no mesmo nome atrapalhando: diz para apagar', () => {
    const s = decidirSituacao(entrada({ dns: { ...dnsErrado, conflicts: [{ name: 'app', type: 'A' }] } }));
    expect(s.motivo).toMatch(/apague/);
  });

  it('DNS certo e certificado inválido: sendo emitido', () => {
    const s = decidirSituacao(entrada({ certificado: 'invalido' }));
    expect(s.situacao).toBe('emitindo_certificado');
    expect(s.dnsOkEm).toEqual(AGORA);
  });

  it('DNS certo e o site ainda não respondeu: DNS ok', () => {
    expect(decidirSituacao(entrada({ certificado: 'sem_resposta' })).situacao).toBe('dns_ok');
  });

  it('DNS certo e cadeado válido pelo Vercel: pronto', () => {
    const s = decidirSituacao(entrada({ certificado: 'ok' }));
    expect(s).toEqual({ situacao: 'pronto', motivo: null, dnsOkEm: AGORA });
  });

  it('CAA que não deixa a Let\'s Encrypt: erro com o motivo e o conserto', () => {
    const s = decidirSituacao(
      entrada({ caa: { bloqueia: true, onde: 'alfa.example', registros: ['0 issue "digicert.com"'] } }),
    );
    expect(s.situacao).toBe('erro');
    expect(s.motivo).toMatch(/CAA em alfa\.example/);
    expect(s.motivo).toMatch(/letsencrypt\.org/);
  });

  it('certificado que não sai em 24 horas vira erro', () => {
    const ontem = new Date(AGORA.getTime() - 25 * 60 * 60 * 1000);
    const s = decidirSituacao(entrada({ certificado: 'invalido', dnsOkEm: ontem }));
    expect(s.situacao).toBe('erro');
    expect(s.motivo).toMatch(/24 horas/);
  });

  it('responde, mas não pelo Vercel (proxy na frente): erro', () => {
    const s = decidirSituacao(entrada({ certificado: 'nao_e_vercel' }));
    expect(s.situacao).toBe('erro');
    expect(s.motivo).toMatch(/proxy/);
  });

  it('domínio que saiu do projeto do Vercel: erro', () => {
    expect(decidirSituacao(entrada({ dominio: null })).situacao).toBe('erro');
  });

  it('pronto que não respondeu uma vez continua pronto (queda de rede não tira a marca)', () => {
    const s = decidirSituacao(entrada({ certificado: 'sem_resposta', situacaoAnterior: 'pronto', dnsOkEm: AGORA }));
    expect(s.situacao).toBe('pronto');
  });

  it('pronto cujo DNS deixou de apontar volta a aguardar (e para de servir a marca)', () => {
    const s = decidirSituacao(entrada({ dns: dnsErrado, situacaoAnterior: 'pronto' }));
    expect(s.situacao).toBe('aguardando_dns');
  });
});

describe('registros de DNS que a Revenda cria', () => {
  it('subdomínio: CNAME com o alvo de rank 1, sem o ponto final', () => {
    expect(registrosDoDns(subdominio(), dnsCerto)).toEqual([
      expect.objectContaining({ tipo: 'CNAME', nome: 'app', nome_completo: 'app.alfa.example', valor: '380b647f661a7dac.vercel-dns-016.com' }),
    ]);
  });

  it('domínio raiz: um registro A por endereço', () => {
    const r = registrosDoDns(subdominio({ name: 'alfa.example' }), dnsCerto);
    expect(r.map((x) => `${x.tipo} ${x.nome} ${x.valor}`)).toEqual(['A @ 192.0.2.10', 'A @ 192.0.2.20']);
  });

  it('prova de dono: TXT em _vercel com o valor do Vercel', () => {
    const r = registrosDoDns(
      subdominio({
        verified: false,
        verification: [{ type: 'TXT', domain: '_vercel.alfa.example', value: 'vc-domain-verify=app.alfa.example,abc123' }],
      }),
      dnsCerto,
    );
    expect(r[1]).toEqual(expect.objectContaining({ tipo: 'TXT', nome: '_vercel', valor: 'vc-domain-verify=app.alfa.example,abc123' }));
  });

  it('sem resposta do DNS do Vercel: alvo padrão', () => {
    expect(registrosDoDns(subdominio(), null)[0]?.valor).toBe('cname.vercel-dns.com');
  });

  it('nome relativo', () => {
    expect(nomeRelativo('app.alfa.com.br', 'alfa.com.br')).toBe('app');
    expect(nomeRelativo('alfa.com.br', 'alfa.com.br')).toBe('@');
    expect(nomeRelativo('_vercel.alfa.com.br', 'alfa.com.br')).toBe('_vercel');
  });
});

describe('CAA', () => {
  it('lê o formato normal e o genérico', () => {
    expect(lerRegistroCaa('0 issue "letsencrypt.org"')).toEqual({ tag: 'issue', valor: 'letsencrypt.org' });
    // 0 issue "letsencrypt.org" no formato genérico: flags 00, tamanho 05, "issue", valor.
    const hex = ['00', '05', ...[...'issue'].map((c) => c.charCodeAt(0).toString(16)), ...[...'letsencrypt.org'].map((c) => c.charCodeAt(0).toString(16))];
    expect(lerRegistroCaa(`\\# ${hex.length} ${hex.join(' ')}`)).toEqual({ tag: 'issue', valor: 'letsencrypt.org' });
  });

  it('bloqueia só quando há "issue" e nenhum é da Let\'s Encrypt', () => {
    expect(caaBloqueiaLetsEncrypt([])).toBe(false);
    expect(caaBloqueiaLetsEncrypt(['0 iodef "mailto:ti@alfa.example"'])).toBe(false);
    expect(caaBloqueiaLetsEncrypt(['0 issue "digicert.com"'])).toBe(true);
    expect(caaBloqueiaLetsEncrypt(['0 issue "digicert.com"', '0 issue "letsencrypt.org"'])).toBe(false);
    expect(caaBloqueiaLetsEncrypt(['0 issue "letsencrypt.org; validationmethods=dns-01"'])).toBe(false);
    expect(caaBloqueiaLetsEncrypt(['0 issue ";"'])).toBe(true);
  });

  it('sobe até achar CAA, como a emissora faz', async () => {
    const perguntas: string[] = [];
    const caa = await lerCaa('app.alfa.example', async (nome) => {
      perguntas.push(nome);
      return nome === 'alfa.example' ? ['0 issue "digicert.com"'] : [];
    });
    expect(perguntas).toEqual(['app.alfa.example', 'alfa.example']);
    expect(caa).toEqual({ bloqueia: true, onde: 'alfa.example', registros: ['0 issue "digicert.com"'] });
  });

  it('DNS fora do ar: não decide nada', async () => {
    expect(await lerCaa('app.alfa.example', async () => Promise.reject(new Error('fora')))).toBeNull();
  });
});

describe('certificado', () => {
  const publico = async () => undefined;
  const resposta = (headers: Record<string, string>) =>
    (async () => new Response(null, { status: 401, headers })) as unknown as typeof fetch;

  it('resposta do Vercel com cadeado (até 401 da proteção): ok', async () => {
    expect(await sondarCertificado('app.alfa.example', { conferirEndereco: publico, fetchImpl: resposta({ 'x-vercel-id': 'gru1::abc' }) })).toBe('ok');
  });

  it('resposta de outro servidor: não é o Vercel', async () => {
    expect(await sondarCertificado('app.alfa.example', { conferirEndereco: publico, fetchImpl: resposta({ server: 'cloudflare' }) })).toBe('nao_e_vercel');
  });

  it('erro de certificado: inválido', async () => {
    const falha = (async () => {
      throw new TypeError('client error (Connect): invalid peer certificate: NotValidForName');
    }) as unknown as typeof fetch;
    expect(await sondarCertificado('app.alfa.example', { conferirEndereco: publico, fetchImpl: falha })).toBe('invalido');
  });

  it('endereço interno nunca é chamado', async () => {
    let chamou = false;
    const r = await sondarCertificado('app.alfa.example', {
      conferirEndereco: async () => {
        throw new Error('endereço interno');
      },
      fetchImpl: (async () => {
        chamou = true;
        return new Response(null);
      }) as unknown as typeof fetch,
    });
    expect(r).toBe('sem_resposta');
    expect(chamou).toBe(false);
  });
});

describe('cliente do Vercel', () => {
  type Pedido = { metodo: string; url: string; corpo: unknown; auth: string | null };
  function vercelDeMentira(respostas: Record<string, { status: number; json?: unknown }>) {
    const pedidos: Pedido[] = [];
    const fetchImpl = (async (url: string, init: RequestInit) => {
      const u = new URL(url);
      const chave = `${init.method} ${u.pathname}`;
      pedidos.push({
        metodo: String(init.method),
        url,
        corpo: init.body ? JSON.parse(String(init.body)) : undefined,
        auth: new Headers(init.headers).get('Authorization'),
      });
      const r = respostas[chave] ?? { status: 500 };
      return new Response(r.json === undefined ? '' : JSON.stringify(r.json), { status: r.status });
    }) as unknown as typeof fetch;
    return { pedidos, cliente: criarClienteVercel({ token: 'tok-FAKE', projeto: 'prj_FAKE', time: 'team_FAKE' }, fetchImpl) };
  }

  it('adiciona no projeto certo, com o time e a chave', async () => {
    const { pedidos, cliente } = vercelDeMentira({
      'POST /v10/projects/prj_FAKE/domains': { status: 200, json: { name: 'app.alfa.example', apexName: 'alfa.example', verified: true } },
    });
    const d = await cliente.adicionar('app.alfa.example');
    expect(d.verified).toBe(true);
    expect(pedidos[0]?.corpo).toEqual({ name: 'app.alfa.example' });
    expect(pedidos[0]?.url).toContain('teamId=team_FAKE');
    expect(pedidos[0]?.auth).toBe('Bearer tok-FAKE');
  });

  it('domínio em outro projeto do Vercel: recusa com frase', async () => {
    const { cliente } = vercelDeMentira({
      'POST /v10/projects/prj_FAKE/domains': { status: 409, json: { error: { code: 'domain_already_in_use' } } },
      'GET /v9/projects/prj_FAKE/domains/app.alfa.example': { status: 404 },
    });
    await expect(cliente.adicionar('app.alfa.example')).rejects.toThrow(/outro projeto no Vercel/);
  });

  it('já estava neste projeto (tentativa que caiu no meio): segue', async () => {
    const { cliente } = vercelDeMentira({
      'POST /v10/projects/prj_FAKE/domains': { status: 409, json: { error: { code: 'domain_already_in_use' } } },
      'GET /v9/projects/prj_FAKE/domains/app.alfa.example': { status: 200, json: { name: 'app.alfa.example', apexName: 'alfa.example', verified: true } },
    });
    expect((await cliente.adicionar('app.alfa.example')).name).toBe('app.alfa.example');
  });

  it('chave sem acesso: frase para o responsável técnico', async () => {
    const { cliente } = vercelDeMentira({ 'GET /v9/projects/prj_FAKE/domains/app.alfa.example': { status: 403 } });
    await expect(cliente.ler('app.alfa.example')).rejects.toThrow(/responsável técnico/);
  });

  it('tirar domínio que já não estava conta como tirado', async () => {
    const { cliente } = vercelDeMentira({ 'DELETE /v9/projects/prj_FAKE/domains/app.alfa.example': { status: 404 } });
    await expect(cliente.tirar('app.alfa.example')).resolves.toBeUndefined();
  });

  it('prova do TXT que ainda não passou não é erro', async () => {
    const { cliente } = vercelDeMentira({ 'POST /v9/projects/prj_FAKE/domains/app.alfa.example/verify': { status: 400 } });
    await expect(cliente.provar('app.alfa.example')).resolves.toBeUndefined();
  });
});

// -----------------------------------------------------------------------------
// Incluir, conferir e remover, com banco e Vercel de mentira
// -----------------------------------------------------------------------------

function bancoDeMentira(marcas: string[]) {
  const linhas = new Map<string, LinhaDoDominio & { no_vercel: boolean; resultado?: ResultadoDaConferencia }>();
  const banco: BancoDosDominios = {
    async marcaExiste(id) {
      return marcas.includes(id);
    },
    async reservar(dominio, marcaId) {
      if (linhas.has(dominio)) return 'repetido';
      linhas.set(dominio, { dominio, marca_id: marcaId, situacao: 'aguardando_dns', dns_ok_em: null, no_vercel: false });
      return 'ok';
    },
    async ler(dominio) {
      return linhas.get(dominio) ?? null;
    },
    async marcarNoVercel(dominio) {
      linhas.get(dominio)!.no_vercel = true;
    },
    async apagar(dominio) {
      linhas.delete(dominio);
    },
    async gravar(dominio, r) {
      const l = linhas.get(dominio)!;
      l.situacao = r.situacao;
      l.dns_ok_em = r.dnsOkEm?.toISOString() ?? null;
      l.resultado = r;
      return { dominio, situacao: r.situacao, registros: r.registros };
    },
  };
  return { banco, linhas };
}

function vercelEmMemoria(opcoes: { verificado?: boolean; recusar?: ErroDoVercel; falharAoTirar?: boolean } = {}) {
  const projeto = new Set<string>();
  const tirados: string[] = [];
  const cliente: ClienteVercel = {
    async adicionar(d) {
      if (opcoes.recusar) throw opcoes.recusar;
      projeto.add(d);
      return { name: d, apexName: d.split('.').slice(-2).join('.'), verified: opcoes.verificado ?? true, verification: [] };
    },
    async ler(d) {
      return projeto.has(d) ? { name: d, apexName: d.split('.').slice(-2).join('.'), verified: opcoes.verificado ?? true, verification: [] } : null;
    },
    async provar() {},
    async dns() {
      return dnsErrado;
    },
    async tirar(d) {
      if (opcoes.falharAoTirar) throw new ErroDoVercel(500, null, 'O Vercel não respondeu como esperado.');
      tirados.push(d);
      projeto.delete(d);
    },
  };
  return { cliente, projeto, tirados };
}

const deps = (vercel: ClienteVercel): DependenciasDaConferencia => ({
  vercel,
  consultarDns: async () => [],
  sondar: async () => 'ok',
  agora: () => AGORA,
});

describe('incluir domínio', () => {
  it('inclui no banco e no Vercel e já mostra o que criar no DNS', async () => {
    const { banco, linhas } = bancoDeMentira([MARCA_A]);
    const v = vercelEmMemoria();
    const r = (await adicionarDominio(banco, deps(v.cliente), MARCA_A, ' https://App.Alfa.example/ ')) as { situacao: string; registros: unknown[] };
    expect(r.situacao).toBe('aguardando_dns');
    expect(r.registros).toEqual([expect.objectContaining({ tipo: 'CNAME', nome: 'app' })]);
    expect(linhas.get('app.alfa.example')?.no_vercel).toBe(true);
    expect(v.projeto.has('app.alfa.example')).toBe(true);
  });

  it('domínio do ConvoFlow é recusado antes de chegar ao Vercel', async () => {
    const { banco, linhas } = bancoDeMentira([MARCA_A]);
    const v = vercelEmMemoria();
    for (const d of ['app.convoflow.com.br', 'convoflow.com.br', 'convoflow-revenda-teste.vercel.app', 'convoflow.vercel.app']) {
      await expect(adicionarDominio(banco, deps(v.cliente), MARCA_A, d)).rejects.toMatchObject({ status: 400, message: expect.stringMatching(/ConvoFlow/) });
    }
    expect(linhas.size).toBe(0);
    expect(v.projeto.size).toBe(0);
  });

  it('domínio de outra marca é recusado: um domínio, uma marca', async () => {
    const { banco } = bancoDeMentira([MARCA_A, MARCA_B]);
    const v = vercelEmMemoria();
    await adicionarDominio(banco, deps(v.cliente), MARCA_A, 'app.alfa.example');
    await expect(adicionarDominio(banco, deps(v.cliente), MARCA_B, 'app.alfa.example')).rejects.toMatchObject({
      status: 409,
      message: 'Este domínio já é de outra marca. Um domínio serve a uma marca só.',
    });
    await expect(adicionarDominio(banco, deps(v.cliente), MARCA_A, 'APP.alfa.example')).rejects.toMatchObject({
      message: 'Este domínio já está nesta marca.',
    });
  });

  it('o Vercel recusou: a linha sai do banco (nada pela metade)', async () => {
    const { banco, linhas } = bancoDeMentira([MARCA_A]);
    const v = vercelEmMemoria({ recusar: new ErroDoVercel(409, 'domain_already_in_use', 'outro projeto') });
    await expect(adicionarDominio(banco, deps(v.cliente), MARCA_A, 'app.alfa.example')).rejects.toBeInstanceOf(ErroDoVercel);
    expect(linhas.size).toBe(0);
  });

  it('marca que não existe ou id torto: recusa', async () => {
    const { banco } = bancoDeMentira([MARCA_A]);
    const v = vercelEmMemoria();
    await expect(adicionarDominio(banco, deps(v.cliente), MARCA_B, 'app.alfa.example')).rejects.toMatchObject({ status: 404 });
    await expect(adicionarDominio(banco, deps(v.cliente), 'x', 'app.alfa.example')).rejects.toBeInstanceOf(RecusaDoDominio);
  });
});

describe('remover domínio', () => {
  it('tira do Vercel e depois do banco', async () => {
    const { banco, linhas } = bancoDeMentira([MARCA_A]);
    const v = vercelEmMemoria();
    await adicionarDominio(banco, deps(v.cliente), MARCA_A, 'app.alfa.example');
    expect(await removerDominio(banco, v.cliente, 'app.alfa.example')).toEqual({ dominio: 'app.alfa.example', removido: true });
    expect(v.tirados).toEqual(['app.alfa.example']);
    expect(linhas.size).toBe(0);
  });

  it('o Vercel falhou: nada é apagado do banco', async () => {
    const { banco, linhas } = bancoDeMentira([MARCA_A]);
    const v = vercelEmMemoria({ falharAoTirar: true });
    await adicionarDominio(banco, deps(v.cliente), MARCA_A, 'app.alfa.example');
    await expect(removerDominio(banco, v.cliente, 'app.alfa.example')).rejects.toBeInstanceOf(ErroDoVercel);
    expect(linhas.has('app.alfa.example')).toBe(true);
  });

  it('nunca tira do Vercel o que não é de uma marca (nem domínio do ConvoFlow)', async () => {
    const { banco } = bancoDeMentira([MARCA_A]);
    const v = vercelEmMemoria();
    await expect(removerDominio(banco, v.cliente, 'outro.alfa.example')).rejects.toMatchObject({ status: 404 });
    await expect(removerDominio(banco, v.cliente, 'convoflow-revenda-teste.vercel.app')).rejects.toMatchObject({ status: 400 });
    expect(v.tirados).toEqual([]);
  });
});

describe('conferência completa', () => {
  it('pede a prova do TXT quando falta e só testa o certificado com o DNS certo', async () => {
    const chamadas: string[] = [];
    let sondou = false;
    const vercel: ClienteVercel = {
      async adicionar() {
        throw new Error('não usado');
      },
      async ler(d) {
        chamadas.push('ler');
        return { name: d, apexName: 'alfa.example', verified: chamadas.includes('provar'), verification: [] };
      },
      async provar() {
        chamadas.push('provar');
      },
      async dns() {
        chamadas.push('dns');
        return dnsCerto;
      },
      async tirar() {},
    };
    const r = await conferirDominio('app.alfa.example', { situacao: 'aguardando_dns', dnsOkEm: null }, {
      vercel,
      consultarDns: async () => [],
      sondar: async () => {
        sondou = true;
        return 'invalido';
      },
      agora: () => AGORA,
    });
    expect(chamadas).toEqual(['ler', 'provar', 'ler', 'dns']);
    expect(sondou).toBe(true);
    expect(r.situacao).toBe('emitindo_certificado');
  });

  it('erro da API do Vercel sobe: a situação gravada não muda por causa dele', async () => {
    const vercel = { ...vercelEmMemoria().cliente, ler: async () => Promise.reject(new ErroDoVercel(502, null, 'fora')) };
    await expect(
      conferirDominio('app.alfa.example', { situacao: 'pronto', dnsOkEm: AGORA }, { ...deps(vercel), vercel }),
    ).rejects.toBeInstanceOf(ErroDoVercel);
  });
});
