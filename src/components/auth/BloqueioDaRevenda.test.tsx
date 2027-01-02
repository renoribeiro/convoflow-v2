/**
 * Tela de bloqueio de Conta de cliente de Revenda (F5).
 *
 * O que estes testes travam:
 *   - cliente de Revenda (qualquer cargo) vê a marca e o suporte da Revenda;
 *   - nunca vê preço, plano, Stripe, nota fiscal nem o nome do ConvoFlow;
 *   - enquanto não se sabe se a Conta é de Revenda, o preço não pisca;
 *   - a resposta do banco é lida sem confiança (o que não tem forma some);
 *   - Conta sem Revenda continua com a tela de sempre.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const REV = 'aaaaaaaa-0000-4000-8000-0000000000c1';

const { estado } = vi.hoisted(() => ({
  estado: {
    marca: null as unknown,
    marcaErro: false,
    revendaDaLinha: null as string | null,
  },
}));

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: { invoke: vi.fn() },
    rpc: vi.fn(async (fn: string) => {
      if (fn === 'marca_da_minha_revenda') {
        return estado.marcaErro ? { data: null, error: { message: 'fora do ar' } } : { data: estado.marca, error: null };
      }
      return { data: 'disponivel', error: null };
    }),
    from: vi.fn(() => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { subscription_status: null, revenda_id: estado.revendaDaLinha }, error: null }),
        }),
      }),
    })),
    storage: {
      from: () => ({ getPublicUrl: (p: string) => ({ data: { publicUrl: `https://arquivos.example/marcas/${p}` } }) }),
    },
  },
}));

vi.mock('@/lib/rewardful', () => ({ getRewardfulReferral: () => null }));

let role: string | null = 'gerente';
let tenant: Record<string, unknown> | null = null;
let profile: Record<string, unknown> | null = null;

vi.mock('@/contexts/TenantContext', () => ({
  useRole: () => role,
  useTenant: () => ({ tenant, profile, refreshTenant: vi.fn().mockResolvedValue(undefined) }),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ logout: vi.fn() }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/hooks/useDadosFiscais', () => ({
  useDadosFiscais: () => ({ dados: null, completos: false, carregando: false, erro: null }),
  useSalvarDadosFiscais: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { PaywallScreen } from './PaywallScreen';
import { lerMarcaDaMinhaRevenda } from '@/lib/revenda/marcaDaMinhaRevenda';
import { PLAN_NAME, PLAN_PRICE_LABEL } from '@/lib/billing/checkout';

const ALFA = [{
  da_revenda: true,
  nome: 'Alfa Atende',
  logo_path: `${REV}/logo.png`,
  logo_escuro_path: null,
  email_suporte: 'suporte@alfa.revenda-teste.example',
  whatsapp_suporte: 'https://wa.me/5511999990001',
}];

const renderPaywall = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PaywallScreen />
    </QueryClientProvider>,
  );

/** Nada da cobrança do ConvoFlow na tela inteira. */
function semCobrancaDoConvoFlow(container: HTMLElement) {
  const texto = container.textContent ?? '';
  expect(texto).not.toContain(PLAN_PRICE_LABEL);
  expect(texto).not.toContain(PLAN_NAME);
  expect(texto).not.toMatch(/ConvoFlow|Stripe|assinar|assinatura|nota fiscal|teste grátis/i);
  expect(screen.queryByRole('button', { name: /assinar|teste grátis|já paguei/i })).toBeNull();
}

beforeEach(() => {
  estado.marca = ALFA;
  estado.marcaErro = false;
  estado.revendaDaLinha = REV;
  role = 'gerente';
  tenant = { id: 'conta-cliente', kind: 'account', name: 'Cliente Alfa Um' };
  profile = { user_id: 'bbbbbbbb-0000-4000-8000-000000000001', tenant_id: 'conta-cliente' };
});

describe('cliente de Revenda', () => {
  it('Gerente: marca, suporte e WhatsApp da Revenda, sem cobrança do ConvoFlow', async () => {
    const { container } = renderPaywall();
    expect(await screen.findByText('Acesso suspenso')).toBeInTheDocument();
    expect(screen.getByText(/fale com o suporte de Alfa Atende/)).toBeInTheDocument();
    expect(screen.getByText('suporte@alfa.revenda-teste.example').closest('a')).toHaveAttribute(
      'href', 'mailto:suporte@alfa.revenda-teste.example',
    );
    expect(screen.getByRole('link', { name: /whatsapp/i })).toHaveAttribute('href', 'https://wa.me/5511999990001');
    expect(screen.getAllByAltText('Alfa Atende')[0]).toHaveAttribute('src', `https://arquivos.example/marcas/${REV}/logo.png`);
    expect(screen.getByRole('button', { name: /reconferir acesso/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sair/i })).toBeInTheDocument();
    semCobrancaDoConvoFlow(container);
  });

  it.each(['gestor', 'atendente'])('%s: manda falar com o Gerente ou com o suporte da Revenda', async (cargo) => {
    role = cargo;
    tenant = { id: 'loja-cliente', kind: 'store', name: 'Alfa Um Centro' };
    profile = { user_id: 'bbbbbbbb-0000-4000-8000-000000000002', tenant_id: 'loja-cliente' };
    const { container } = renderPaywall();
    expect(await screen.findByText(/Fale com o Gerente da Conta ou com o suporte de Alfa Atende/)).toBeInTheDocument();
    semCobrancaDoConvoFlow(container);
  });

  it('enquanto decide, o preço não pisca', () => {
    const { container } = renderPaywall();
    expect(container.textContent).not.toContain(PLAN_PRICE_LABEL);
  });

  it('Revenda sem marca ligada: frase geral, sem cobrança', async () => {
    estado.marca = [{ da_revenda: true, nome: null, logo_path: null, logo_escuro_path: null, email_suporte: null, whatsapp_suporte: null }];
    const { container } = renderPaywall();
    expect(await screen.findByText(/fale com a empresa que contratou o sistema para você/)).toBeInTheDocument();
    semCobrancaDoConvoFlow(container);
  });

  it('pergunta da marca falhou: o Gerente cai na tela da Revenda pela linha da Conta', async () => {
    estado.marcaErro = true;
    const { container } = renderPaywall();
    expect(await screen.findByText('Acesso suspenso')).toBeInTheDocument();
    semCobrancaDoConvoFlow(container);
  });
});

describe('Conta suspensa pela própria Revenda (F6)', () => {
  it('Gerente: diz que a Revenda suspendeu, com o nome dela, sem cobrança', async () => {
    estado.marca = [{ ...ALFA[0], conta_suspensa: true }];
    const { container } = renderPaywall();
    expect(await screen.findByText('Conta suspensa')).toBeInTheDocument();
    const frase = screen.getByTestId('suspensa-pela-revenda');
    expect(frase).toHaveTextContent('Alfa Atende suspendeu o acesso da Conta Cliente Alfa Um.');
    expect(frase).toHaveTextContent('Para liberar, fale com o suporte de Alfa Atende.');
    expect(container.textContent).not.toMatch(/atraso/i);
    semCobrancaDoConvoFlow(container);
  });

  it('Atendente: a mesma suspensão, falando com o Gerente ou com a Revenda', async () => {
    estado.marca = [{ ...ALFA[0], conta_suspensa: true }];
    role = 'atendente';
    tenant = { id: 'loja-cliente', kind: 'store', name: 'Alfa Um Centro' };
    profile = { user_id: 'bbbbbbbb-0000-4000-8000-000000000002', tenant_id: 'loja-cliente' };
    const { container } = renderPaywall();
    expect(await screen.findByTestId('suspensa-pela-revenda')).toHaveTextContent(
      'Fale com o Gerente da Conta ou com o suporte de Alfa Atende.',
    );
    semCobrancaDoConvoFlow(container);
  });

  it('atraso da Revenda (não suspensa): continua só "Acesso suspenso"', async () => {
    estado.marca = [{ ...ALFA[0], conta_suspensa: false }];
    renderPaywall();
    expect(await screen.findByText('Acesso suspenso')).toBeInTheDocument();
    expect(screen.queryByTestId('suspensa-pela-revenda')).toBeNull();
  });

  it('leitura: conta_suspensa só vale true de verdade', () => {
    expect(lerMarcaDaMinhaRevenda([{ ...ALFA[0], conta_suspensa: 'sim' }]).contaSuspensa).toBe(false);
    expect(lerMarcaDaMinhaRevenda([{ ...ALFA[0], conta_suspensa: true }]).contaSuspensa).toBe(true);
  });
});

describe('Conta sem Revenda', () => {
  it('continua com a tela de sempre (preço e botão para o Gerente)', async () => {
    estado.marca = [{ da_revenda: false }];
    estado.revendaDaLinha = null;
    renderPaywall();
    // Acesso bloqueado ou a oferta do teste grátis: as duas mostram o preço ao Gerente.
    expect((await screen.findAllByText(new RegExp(PLAN_PRICE_LABEL.replace(/\$/g, '\\$')))).length).toBeGreaterThan(0);
    expect(screen.queryByText('Acesso suspenso')).toBeNull();
  });
});

describe('leitura da resposta do banco', () => {
  it('o que não tem a forma certa some', () => {
    expect(lerMarcaDaMinhaRevenda(null).daRevenda).toBe(false);
    expect(lerMarcaDaMinhaRevenda('disponivel').daRevenda).toBe(false);
    expect(lerMarcaDaMinhaRevenda([{ da_revenda: 'sim' }]).daRevenda).toBe(false);
    const m = lerMarcaDaMinhaRevenda([{
      da_revenda: true,
      nome: 'Alfa',
      logo_path: '../fora/da/pasta.png',
      email_suporte: 'sem arroba',
      whatsapp_suporte: 'javascript:alert(1)',
    }]);
    expect(m).toMatchObject({ daRevenda: true, nome: 'Alfa', logoPath: null, email: null, whatsapp: null });
  });
});
