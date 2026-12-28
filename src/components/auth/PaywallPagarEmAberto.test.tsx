/**
 * Tela de bloqueio do Gerente quando NÃO é para assinar de novo (item 6 e 8
 * do checkup de assinatura e boleto, 26/12/2026):
 *   - assinatura ainda viva (unpaid, incomplete): "Pagar o que está em aberto"
 *     e "Atualizar cartão", nunca "Assinar agora";
 *   - assinatura antiga cancelada: assinar é permitido, e a tela diz que a
 *     mensalidade antiga continua devida mas não é cobrada sozinha;
 *   - a leitura do boleto falhou: erro com "Tentar de novo", nunca "Assinar agora".
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const { mockInvoke } = vi.hoisted(() => ({ mockInvoke: vi.fn() }));

let statusDaConta: string | null = 'unpaid';
let boletoFalha = false;

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: { invoke: mockInvoke },
    rpc: async () => ({ data: 'conta_ja_assinou', error: null }),
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { subscription_status: statusDaConta }, error: null }),
        }),
      }),
    }),
  },
}));

vi.mock('@/lib/rewardful', () => ({ getRewardfulReferral: () => null }));

vi.mock('@/contexts/TenantContext', () => ({
  useRole: () => 'gerente',
  useTenant: () => ({
    tenant: { id: 'conta-1', kind: 'account', name: 'Conta Inventada' },
    profile: { tenant_id: 'conta-1' },
    refreshTenant: vi.fn().mockResolvedValue(undefined),
  }),
}));
vi.mock('@/contexts/AuthContext', () => ({ useAuth: () => ({ logout: vi.fn() }) }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/hooks/useDadosFiscais', () => ({
  useDadosFiscais: () => ({
    dados: {
      tenant_id: 'conta-1', person_type: 'cpf', tax_id: '11144477735', legal_name: 'Pessoa Inventada',
      cep: '60000000', street: 'Rua Exemplo', number: '1', complement: null, district: 'Centro',
      city: 'Fortaleza', city_ibge_code: '2304400', state: 'CE', invoice_email: 'nota@exemplo.com.br',
    },
    completos: true,
    carregando: false,
    erro: null,
  }),
  useSalvarDadosFiscais: () => ({ mutate: vi.fn(), isPending: false }),
}));

import { PaywallScreen } from './PaywallScreen';
import { TEXTO_ASSINATURA_CANCELADA, TEXTO_ASSINATURA_EM_ABERTO, TEXTO_ERRO_DO_BOLETO } from '@/components/billing/PagarEmAberto';

let hrefAtribuido = '';
const locationOriginal = window.location;

const renderPaywall = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <PaywallScreen />
    </QueryClientProvider>,
  );

const assinar = () => screen.queryByRole('button', { name: /assinar agora/i });

beforeEach(() => {
  vi.clearAllMocks();
  statusDaConta = 'unpaid';
  boletoFalha = false;
  hrefAtribuido = '';
  mockInvoke.mockImplementation(async (nome: string, opcoes: { body?: Record<string, unknown> }) => {
    if (nome === 'cobranca-boleto') {
      if (boletoFalha) return { data: null, error: new Error('rede fora') };
      return { data: { liberado: true, forma: null, boleto: null, ultimo: null, em_atraso: false, bloqueado: false }, error: null };
    }
    if (nome === 'manage-subscription' && opcoes.body?.action === 'open_invoice') {
      return { data: { ok: true, url: 'https://invoice.stripe.com/i/FAKE' }, error: null };
    }
    return { data: null, error: null };
  });
  Object.defineProperty(window, 'location', {
    configurable: true,
    writable: true,
    value: {
      ...locationOriginal,
      search: '',
      get href() {
        return hrefAtribuido;
      },
      set href(v: string) {
        hrefAtribuido = v;
      },
    },
  });
});

afterEach(() => {
  Object.defineProperty(window, 'location', { configurable: true, writable: true, value: locationOriginal });
});

describe('assinatura ainda viva: pagar, não assinar de novo', () => {
  it.each(['unpaid', 'past_due'])('%s: "Pagar o que está em aberto" e "Atualizar cartão", sem "Assinar agora"', async (s) => {
    statusDaConta = s;
    renderPaywall();
    expect(await screen.findByText(TEXTO_ASSINATURA_EM_ABERTO)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /pagar o que está em aberto/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /atualizar cartão/i })).toBeInTheDocument();
    expect(assinar()).toBeNull();
  });

  it('past_due: a descrição não diz que não há assinatura (o aviso diz que ela continua de pé)', async () => {
    statusDaConta = 'past_due';
    renderPaywall();
    expect(await screen.findByText(/A mensalidade da sua assinatura está em aberto\./)).toBeInTheDocument();
    expect(screen.queryByText(/ainda não tem uma assinatura ativa/)).toBeNull();
  });

  it('o botão abre a página do Stripe da mensalidade em aberto', async () => {
    renderPaywall();
    await userEvent.click(await screen.findByRole('button', { name: /pagar o que está em aberto/i }));
    await waitFor(() => expect(hrefAtribuido).toBe('https://invoice.stripe.com/i/FAKE'));
    expect(mockInvoke).toHaveBeenCalledWith('manage-subscription', { body: { action: 'open_invoice' } });
  });

  it('primeiro pagamento sem terminar: só pagar, sem trocar cartão', async () => {
    statusDaConta = 'incomplete';
    renderPaywall();
    expect(await screen.findByText(/O primeiro pagamento da assinatura ainda não terminou/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /atualizar cartão/i })).toBeNull();
    expect(assinar()).toBeNull();
  });
});

describe('assinatura antiga cancelada', () => {
  it('pode assinar, e a tela diz o que vale para a mensalidade antiga', async () => {
    statusDaConta = 'canceled';
    renderPaywall();
    expect(await screen.findByText(TEXTO_ASSINATURA_CANCELADA)).toBeInTheDocument();
    expect(assinar()).toBeInTheDocument();
  });
});

describe('a leitura do boleto falhou', () => {
  it('mostra o erro e "Tentar de novo", nunca "Assinar agora"', async () => {
    statusDaConta = 'canceled';
    boletoFalha = true;
    renderPaywall();
    expect(await screen.findByText(TEXTO_ERRO_DO_BOLETO)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /tentar de novo/i })).toBeInTheDocument();
    expect(assinar()).toBeNull();
  });
});
