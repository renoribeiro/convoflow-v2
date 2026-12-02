/**
 * Cidade do tomador (NT 009, E0244 e E0245): a consulta do CNPJ na Receita
 * (supabase/functions/_shared/nfse/cidade-da-receita.ts) e a conferência no
 * worker da nota (worker-core, regra 8), com banco e Sefin simulados.
 *
 * Prova: cidade diferente para antes do governo; mesma cidade segue; consulta
 * sem resposta segue; consulta velha (mais de 30 dias) consulta de novo; CPF
 * sem confirmação para; recusa E0244/E0245 para sem tentar de novo; o Gerente
 * corrigir devolve a nota à fila e ela sai; os avisos ao Gerente e ao
 * superadmin, uma vez por nota. Dados inventados.
 */
import { describe, expect, it } from 'vitest';
import { processarCobranca, rodarCiclo, type DadosFiscais } from '../../../supabase/functions/_shared/nfse/worker-core.ts';
import {
  avisoAoGerente,
  conferirCidade,
  consultaValida,
  consultarCnpjNaReceita,
  enderecoDaResposta,
  recusaPelaCidade,
  type ResultadoDaReceita,
} from '../../../supabase/functions/_shared/nfse/cidade-da-receita.ts';
import { CERTIFICADO_OK, DADOS, EMITIDA, montar } from '@/test/nfseHarness';
import type { RespostaNfse } from '../../../supabase/functions/_shared/nfse/cliente-vercel.ts';

const CNPJ: DadosFiscais = {
  ...DADOS,
  person_type: 'cnpj',
  tax_id: '11222333000181',
  legal_name: 'Empresa Inventada Ltda',
  cpf_cidade_confirmada_em: null,
};

function receita(ibge: string, cidade: string): Extract<ResultadoDaReceita, { ok: true }> {
  return {
    ok: true,
    fonte: 'brasilapi',
    cidadeIbge: ibge,
    endereco: { cep: '61600000', street: 'Rua Inventada', number: '5', complement: null, district: 'Centro', city: cidade, state: 'CE', city_ibge_code: ibge },
  };
}
const FORTALEZA = receita('2304400', 'Fortaleza');
const CAUCAIA = receita('2303709', 'Caucaia');
const SEM_RESPOSTA: ResultadoDaReceita = { ok: false, motivo: 'sem_resposta' };

/** O que a checagem diária pergunta quando o relógio passa de um dia. */
const DIARIO = {
  certificado: [CERTIFICADO_OK],
  parametros: [{ resultado: 'ok', aderenteEmissorNacional: true } as RespostaNfse],
  parametros_producao: [{ resultado: 'ok', aderenteEmissorNacional: true } as RespostaNfse],
};

const recusa = (codigo: string): RespostaNfse => ({ resultado: 'rejeitada', idDps: EMITIDA.idDps, erros: [{ codigo, descricao: 'O código do município informado na DPS para o endereço do tomador do serviço não corresponde ao município registrado em seus cadastros.' }] });

describe('a conferência antes de mandar a nota', () => {
  it('CNPJ em outra cidade na Receita: para ANTES do governo, sem tentar de novo, e avisa o Gerente e o superadmin', async () => {
    const t = montar({ dados: CNPJ, consultarCnpj: async () => CAUCAIA, respostas: { ...DIARIO, emitir: [EMITIDA] } });
    expect(await processarCobranca(t.portas, 'c1')).toBe('erro');
    expect(t.chamadas.filter((c) => c.acao === 'emitir')).toHaveLength(0);
    const nota = [...t.notas.values()][0]!;
    expect(nota).toMatchObject({ status: 'erro', ultimo_erro_codigo: 'CIDADE_DIFERENTE', verificar_antes_de_reenviar: false, travada_ate: null });
    expect(nota.ultimo_erro_mensagem).toContain('(Caucaia/CE)');
    expect(new Date(nota.proxima_tentativa_em!).getTime()).toBeGreaterThan(new Date('2036-01-01').getTime());
    expect(t.cobrancas.get('c1')!.nota_status).toBe('erro');
    // A consulta fica guardada e a tela do Gerente recebe a nota parada.
    expect(t.dados).toMatchObject({ receita_city_ibge_code: '2303709', receita_fonte: 'brasilapi' });
    expect(t.dados.nota_parada_pela_cidade).toMatchObject({ codigo: 'CIDADE_DIFERENTE', pagamento: '2026-10-16' });
    expect(t.avisosGerente).toEqual([
      {
        tenantId: CNPJ.tenant_id,
        chave: 'cidade:gerente:n1:CIDADE_DIFERENTE',
        titulo: 'Nota fiscal não saiu',
        mensagem: 'A nota fiscal do pagamento de 16/10/2026 não saiu: a cidade do endereço não é a mesma do cadastro do seu CNPJ na Receita. Corrija em Dados para a nota fiscal e ela sai sozinha.',
      },
    ]);
    expect(t.avisos).toEqual(['cidade:n1:CIDADE_DIFERENTE']);
    expect(t.avisosDetalhe[0]!.mensagem).toContain('na Receita: Caucaia/CE');
    expect(t.avisosDetalhe[0]!.mensagem).toContain('Emitir de novo');

    // Um mês depois o ciclo continua sem tentar: a nota espera a correção.
    t.andar(60 * 24 * 30);
    await rodarCiclo(t.portas);
    expect(t.chamadas.filter((c) => c.acao === 'emitir')).toHaveLength(0);
  });

  it('CNPJ na mesma cidade: segue, emite e guarda a consulta', async () => {
    const t = montar({ dados: CNPJ, consultarCnpj: async () => FORTALEZA, respostas: { emitir: [EMITIDA] } });
    expect(await processarCobranca(t.portas, 'c1')).toBe('emitida');
    expect(t.consultas).toEqual(['11222333000181']);
    expect(t.dados).toMatchObject({ receita_city_ibge_code: '2304400', receita_consultada_em: '2026-10-16T16:00:00.000Z' });
    expect(t.avisosGerente).toHaveLength(0);
    expect(t.avisos).toHaveLength(0);
  });

  it('Receita sem resposta (BrasilAPI e Minha Receita): a nota segue e o governo decide', async () => {
    const logs: string[] = [];
    const t = montar({ dados: CNPJ, consultarCnpj: async () => SEM_RESPOSTA, respostas: { emitir: [EMITIDA] } });
    t.portas.log = (m) => logs.push(m);
    expect(await processarCobranca(t.portas, 'c1')).toBe('emitida');
    expect(logs).toContain('nfse: Receita sem resposta, a nota segue sem conferir a cidade');
    expect(t.dados.receita_city_ibge_code).toBeUndefined();
  });

  it('consulta de até 30 dias vale: não consulta de novo (e decide por ela)', async () => {
    const guardada = { ...CNPJ, receita_city_ibge_code: '2303709', receita_consultada_em: '2026-09-20T12:00:00Z', receita_endereco: CAUCAIA.endereco };
    const t = montar({ dados: guardada, consultarCnpj: async () => FORTALEZA, respostas: { emitir: [EMITIDA] } });
    expect(await processarCobranca(t.portas, 'c1')).toBe('erro');
    expect(t.consultas).toHaveLength(0);
    expect([...t.notas.values()][0]!.ultimo_erro_codigo).toBe('CIDADE_DIFERENTE');
  });

  it('consulta velha (mais de 30 dias): consulta de novo; a Receita agora diz a mesma cidade e a nota sai', async () => {
    const velha = { ...CNPJ, receita_city_ibge_code: '2303709', receita_consultada_em: '2026-09-01T12:00:00Z', receita_endereco: CAUCAIA.endereco };
    const t = montar({ dados: velha, consultarCnpj: async () => FORTALEZA, respostas: { emitir: [EMITIDA] } });
    expect(await processarCobranca(t.portas, 'c1')).toBe('emitida');
    expect(t.consultas).toHaveLength(1);
    expect(t.dados).toMatchObject({ receita_city_ibge_code: '2304400', receita_consultada_em: '2026-10-16T16:00:00.000Z' });
  });

  it('CPF sem a cidade confirmada: para antes do governo e pede a confirmação', async () => {
    const t = montar({ dados: { ...DADOS, cpf_cidade_confirmada_em: null }, respostas: { emitir: [EMITIDA] } });
    expect(await processarCobranca(t.portas, 'c1')).toBe('erro');
    expect(t.chamadas.filter((c) => c.acao === 'emitir')).toHaveLength(0);
    expect(t.consultas).toHaveLength(0); // o CPF nunca sai daqui
    expect([...t.notas.values()][0]!).toMatchObject({ status: 'erro', ultimo_erro_codigo: 'CIDADE_DIFERENTE' });
    expect(t.dados.nota_parada_pela_cidade).toMatchObject({ codigo: 'CIDADE_DIFERENTE', motivo: 'cpf_sem_confirmacao' });
    expect(t.avisosGerente[0]!.mensagem).toBe(
      'A nota fiscal do pagamento de 16/10/2026 não saiu: falta confirmar que a cidade do endereço é a do cadastro do seu CPF na Receita. Confirme em Dados para a nota fiscal e ela sai sozinha.',
    );
    expect(t.avisosDetalhe[0]!.mensagem).toContain('ainda não confirmou');
  });

  it('CPF com a cidade confirmada: segue sem consultar nada', async () => {
    const t = montar({ respostas: { emitir: [EMITIDA] } });
    expect(await processarCobranca(t.portas, 'c1')).toBe('emitida');
    expect(t.consultas).toHaveLength(0);
  });
});

describe('a recusa do governo pela cidade (E0244 e E0245)', () => {
  it('E0244: para sem tentar de novo; avisa o Gerente e o superadmin com o texto combinado', async () => {
    const t = montar({ dados: CNPJ, consultarCnpj: async () => FORTALEZA, respostas: { ...DIARIO, emitir: [recusa('E0244'), EMITIDA] } });
    expect(await processarCobranca(t.portas, 'c1')).toBe('erro');
    const nota = [...t.notas.values()][0]!;
    expect(nota).toMatchObject({ status: 'erro', ultimo_erro_codigo: 'E0244', tentativas: 1, verificar_antes_de_reenviar: false });
    expect(t.avisosGerente[0]!.mensagem).toBe(
      'A nota fiscal do pagamento de 16/10/2026 não saiu: a cidade do endereço não é a mesma do cadastro do seu CNPJ na Receita. Corrija em Dados para a nota fiscal e ela sai sozinha.',
    );
    expect(t.avisosDetalhe).toEqual([
      expect.objectContaining({
        chave: 'cidade:n1:E0244',
        titulo: 'Nota fiscal recusada pela cidade',
        mensagem: 'Nota recusada (E0244): cidade diferente do cadastro na Receita. O cliente foi avisado; a nota sai sozinha depois da correção. Cobrança de 16/10/2026.',
      }),
    ]);
    // Antes: tentava de 1 em 1 min, 5, 15... para sempre. Agora não.
    for (let i = 0; i < 5; i++) {
      t.andar(60 * 24 * 7);
      await rodarCiclo(t.portas);
    }
    expect(t.chamadas.filter((c) => c.acao === 'emitir')).toHaveLength(1);
  });

  it('E0245 (CPF): para do mesmo jeito, e o aviso fala do CPF', async () => {
    const t = montar({ respostas: { emitir: [recusa('E0245')] } });
    expect(await processarCobranca(t.portas, 'c1')).toBe('erro');
    expect([...t.notas.values()][0]!.ultimo_erro_codigo).toBe('E0245');
    expect(t.avisosGerente[0]!.mensagem).toContain('cadastro do seu CPF na Receita');
    expect(t.avisos).toEqual(['cidade:n1:E0245']);
  });

  it('o Gerente corrige: a nota volta para a fila, sai, e o aviso da tela some', async () => {
    const t = montar({ dados: CNPJ, consultarCnpj: async () => FORTALEZA, respostas: { emitir: [recusa('E0244'), EMITIDA] } });
    await processarCobranca(t.portas, 'c1');
    expect(t.dados.nota_parada_pela_cidade).toMatchObject({ codigo: 'E0244' });
    t.andar(60);
    t.salvarDados({ city: 'Fortaleza', city_ibge_code: '2304400', street: 'Rua do Cadastro' });
    const r = await rodarCiclo(t.portas);
    expect(r.emissao).toEqual({ emitida: 1 });
    expect([...t.notas.values()][0]!).toMatchObject({ status: 'emitida', numero_dps: 1 });
    expect(t.dados.nota_parada_pela_cidade).toBeNull();
  });

  it('parar de novo pelo mesmo motivo não repete os avisos', async () => {
    const t = montar({ dados: CNPJ, consultarCnpj: async () => FORTALEZA, respostas: { emitir: [recusa('E0244')] } });
    await processarCobranca(t.portas, 'c1');
    t.salvarDados({});
    await rodarCiclo(t.portas);
    expect(t.chamadas.filter((c) => c.acao === 'emitir')).toHaveLength(2);
    expect(t.avisosGerente).toHaveLength(1);
    expect(t.avisos).toEqual(['cidade:n1:E0244']);
    expect(t.dados.nota_parada_pela_cidade).toMatchObject({ codigo: 'E0244' }); // a tela volta a avisar
  });

  it('outra recusa (E0240) continua com as tentativas de sempre', async () => {
    const t = montar({ dados: CNPJ, consultarCnpj: async () => FORTALEZA, respostas: { emitir: [recusa('E0240')] } });
    await processarCobranca(t.portas, 'c1');
    expect(t.avisosGerente).toHaveLength(0);
    expect(t.dados.nota_parada_pela_cidade).toBeUndefined();
    t.andar(2);
    await rodarCiclo(t.portas);
    expect(t.chamadas.filter((c) => c.acao === 'emitir')).toHaveLength(2);
  });

  it('"Emitir de novo" do superadmin manda sem a nossa conferência', async () => {
    const t = montar({ dados: CNPJ, consultarCnpj: async () => CAUCAIA, respostas: { emitir: [EMITIDA] } });
    expect(await processarCobranca(t.portas, 'c1', { semConferirCidade: true })).toBe('emitida');
    expect(t.consultas).toHaveLength(0);
  });
});

// -----------------------------------------------------------------------------
// A consulta (BrasilAPI, Minha Receita, IBGE)
// -----------------------------------------------------------------------------

/** Resposta inventada no formato da BrasilAPI e da Minha Receita. */
const RESPOSTA = {
  cnpj: '11222333000181',
  descricao_tipo_de_logradouro: 'RUA',
  logradouro: 'DAS FLORES INVENTADAS',
  numero: 'SN',
  complemento: 'SALA 2',
  bairro: 'CENTRO',
  cep: '61600000',
  uf: 'CE',
  municipio: 'CAUCAIA',
  codigo_municipio: 1379,
  codigo_municipio_ibge: 2303709,
};

type Resp = { status: number; corpo?: unknown };
function fetchFalso(rotas: Record<string, Resp | 'falha'>) {
  const pedidos: string[] = [];
  const f = async (url: string) => {
    pedidos.push(url);
    const chave = Object.keys(rotas).find((k) => url.startsWith(k));
    const r = chave ? rotas[chave] : { status: 404 };
    if (r === 'falha') throw new Error('rede');
    return { ok: r!.status >= 200 && r!.status < 300, status: r!.status, json: async () => r!.corpo };
  };
  return { f, pedidos };
}

describe('consultarCnpjNaReceita', () => {
  it('BrasilAPI responde: cidade com o nome do IBGE (com acento) e o endereço no formato do formulário', async () => {
    const { f, pedidos } = fetchFalso({
      'https://brasilapi.com.br/api/cnpj/v1/': { status: 200, corpo: RESPOSTA },
      'https://servicodados.ibge.gov.br/api/v1/localidades/municipios/2303709': { status: 200, corpo: { id: 2303709, nome: 'Caucaia' } },
    });
    const r = await consultarCnpjNaReceita('11.222.333/0001-81', f);
    expect(r).toEqual({
      ok: true,
      fonte: 'brasilapi',
      cidadeIbge: '2303709',
      endereco: { cep: '61600000', street: 'Rua Das Flores Inventadas', number: 'S/N', complement: 'Sala 2', district: 'Centro', city: 'Caucaia', state: 'CE', city_ibge_code: '2303709' },
    });
    expect(pedidos[0]).toBe('https://brasilapi.com.br/api/cnpj/v1/11222333000181');
  });

  it('BrasilAPI fora: usa a Minha Receita', async () => {
    const { f, pedidos } = fetchFalso({
      'https://brasilapi.com.br/': { status: 503 },
      'https://minhareceita.org/': { status: 200, corpo: RESPOSTA },
      'https://servicodados.ibge.gov.br/': 'falha',
    });
    const r = await consultarCnpjNaReceita('11222333000181', f);
    expect(r).toMatchObject({ ok: true, fonte: 'minhareceita', cidadeIbge: '2303709' });
    // IBGE sem resposta: o nome sai da Receita, só com as maiúsculas arrumadas.
    expect(r.ok && r.endereco.city).toBe('Caucaia');
    expect(pedidos).toContain('https://minhareceita.org/11222333000181');
  });

  it('as duas fora (ou sem código IBGE): sem_resposta', async () => {
    expect(await consultarCnpjNaReceita('11222333000181', fetchFalso({ 'https://': 'falha' }).f)).toEqual({ ok: false, motivo: 'sem_resposta' });
    const semIbge = fetchFalso({ 'https://brasilapi.com.br/': { status: 200, corpo: { ...RESPOSTA, codigo_municipio_ibge: null } }, 'https://minhareceita.org/': { status: 404 } });
    expect(await consultarCnpjNaReceita('11222333000181', semIbge.f)).toEqual({ ok: false, motivo: 'sem_resposta' });
  });

  it('documento que não é CNPJ: nem consulta', async () => {
    const { f, pedidos } = fetchFalso({});
    expect(await consultarCnpjNaReceita('111.444.777-35', f)).toEqual({ ok: false, motivo: 'cnpj_invalido' });
    expect(pedidos).toHaveLength(0);
  });

  it('o endereço respeita os limites do banco', () => {
    const e = enderecoDaResposta({ ...RESPOSTA, logradouro: 'X'.repeat(300), numero: '1'.repeat(40) }, 'Caucaia')!;
    expect(e.street.length).toBe(150);
    expect(e.number.length).toBe(20);
    expect(enderecoDaResposta({ ...RESPOSTA, uf: '' })).toBeNull();
  });
});

describe('regras soltas', () => {
  it('a consulta vale 30 dias', () => {
    const agora = new Date('2026-12-02T12:00:00Z');
    expect(consultaValida('2026-11-02T12:00:00Z', agora)).toBe(true);
    expect(consultaValida('2026-11-02T11:59:00Z', agora)).toBe(false);
    expect(consultaValida(null, agora)).toBe(false);
  });

  it('recusaPelaCidade acha E0244 ou E0245 no meio de outros erros', () => {
    expect(recusaPelaCidade([{ codigo: 'E0653' }, { codigo: 'E0245' }])).toBe('E0245');
    expect(recusaPelaCidade([{ codigo: 'E0240' }])).toBeNull();
    expect(recusaPelaCidade(undefined)).toBeNull();
  });

  it('conferirCidade: CPF nunca consulta', async () => {
    let chamou = false;
    const consultar = async () => {
      chamou = true;
      return FORTALEZA;
    };
    expect(await conferirCidade({ person_type: 'cpf', tax_id: '11144477735', cpf_cidade_confirmada_em: '2026-12-01T00:00:00Z' }, '2304400', new Date(), consultar)).toEqual({ seguir: true });
    expect(await conferirCidade({ person_type: 'cpf', tax_id: '11144477735' }, '2304400', new Date(), consultar)).toEqual({ seguir: false, motivo: 'cpf_sem_confirmacao' });
    expect(chamou).toBe(false);
  });

  it('o texto ao Gerente não tem hífen nem travessão', () => {
    for (const tipo of ['cpf', 'cnpj'] as const) {
      for (const cpfSemConfirmacao of [false, true]) {
        const a = avisoAoGerente({ tipo, dataPagamento: '08/12/2026', cpfSemConfirmacao });
        expect(a.mensagem).not.toMatch(/[-–—]/);
      }
    }
  });
});
