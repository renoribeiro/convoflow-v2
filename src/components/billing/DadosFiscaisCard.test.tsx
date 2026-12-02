/**
 * O quadro "Dados para a nota fiscal" com os avisos da cidade (E0244 e E0245):
 * CNPJ em outra cidade na Receita com o botão "Usar o endereço da Receita",
 * CPF sem a cidade confirmada e a nota que parou pela cidade. Dados inventados.
 */
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { DadosFiscais } from '@/lib/billing/dadosFiscais';

const estado = vi.hoisted(() => ({ dados: null as unknown, completos: true }));
vi.mock('@/hooks/useDadosFiscais', () => ({
  useDadosFiscais: () => ({ dados: estado.dados, completos: estado.completos, carregando: false, erro: null }),
  useSalvarDadosFiscais: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

import { DadosFiscaisCard } from './DadosFiscaisCard';

const RECEITA = { cep: '61600000', street: 'Rua Inventada', number: 'S/N', complement: null, district: 'Centro', city: 'Caucaia', state: 'CE', city_ibge_code: '2303709' };
const CNPJ: DadosFiscais = {
  tenant_id: 'aaaaaaaa-0000-4000-8000-000000000001',
  person_type: 'cnpj',
  tax_id: '11222333000181',
  legal_name: 'Empresa Inventada Ltda',
  cep: '60000000',
  street: 'Rua Exemplo',
  number: '1',
  complement: null,
  district: 'Centro',
  city: 'Fortaleza',
  city_ibge_code: '2304400',
  state: 'CE',
  invoice_email: 'nota@exemplo.com.br',
  receita_city_ibge_code: '2303709',
  receita_endereco: RECEITA,
};

beforeEach(() => {
  estado.dados = CNPJ;
  estado.completos = true;
});

describe('DadosFiscaisCard: avisos da cidade', () => {
  it('CNPJ em outra cidade: a frase e o botão, que abre o formulário com o endereço da Receita', async () => {
    const user = userEvent.setup();
    render(<DadosFiscaisCard contaId="aaaaaaaa-0000-4000-8000-000000000001" podeEditar />);
    expect(screen.getByText('Na Receita, este CNPJ está em Caucaia/CE. A nota fiscal precisa sair com essa cidade.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Usar o endereço da Receita' }));
    expect(screen.getByLabelText('Cidade')).toHaveValue('Caucaia');
    expect(screen.getByLabelText('CEP')).toHaveValue('61600-000');
    expect(screen.getByLabelText('Rua, avenida ou logradouro')).toHaveValue('Rua Inventada');
    expect(screen.getByLabelText('Razão social')).toHaveValue('Empresa Inventada Ltda');
  });

  it('quem só lê (superadmin) vê a frase, sem o botão', () => {
    render(<DadosFiscaisCard contaId="aaaaaaaa-0000-4000-8000-000000000001" podeEditar={false} />);
    expect(screen.getByTestId('aviso-cidade-da-receita')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Usar o endereço da Receita' })).toBeNull();
  });

  it('mesma cidade: nenhum aviso', () => {
    estado.dados = { ...CNPJ, receita_city_ibge_code: '2304400', receita_endereco: { ...RECEITA, city: 'Fortaleza', city_ibge_code: '2304400' } };
    render(<DadosFiscaisCard contaId="aaaaaaaa-0000-4000-8000-000000000001" podeEditar />);
    expect(screen.queryByTestId('aviso-cidade-da-receita')).toBeNull();
  });

  it('CPF sem a cidade confirmada: o aviso e o formulário com a caixa', () => {
    estado.dados = { ...CNPJ, person_type: 'cpf', tax_id: '11144477735', legal_name: 'Pessoa Inventada', receita_city_ibge_code: null, receita_endereco: null, cpf_cidade_confirmada_em: null };
    estado.completos = false;
    render(<DadosFiscaisCard contaId="aaaaaaaa-0000-4000-8000-000000000001" podeEditar />);
    expect(screen.getByTestId('aviso-cidade-do-cpf')).toHaveTextContent('marque a caixa no fim do formulário');
    expect(screen.getByLabelText('Confirmo que esta é a cidade do meu CPF na Receita Federal')).not.toBeChecked();
  });

  it('nota parada pela cidade: o mesmo texto do sino', () => {
    estado.dados = { ...CNPJ, nota_parada_pela_cidade: { codigo: 'E0244', pagamento: '2026-12-08' } };
    render(<DadosFiscaisCard contaId="aaaaaaaa-0000-4000-8000-000000000001" podeEditar />);
    expect(screen.getByTestId('nota-parada-pela-cidade')).toHaveTextContent(
      'A nota fiscal do pagamento de 08/12/2026 não saiu: a cidade do endereço não é a mesma do cadastro do seu CNPJ na Receita. Corrija em Dados para a nota fiscal e ela sai sozinha.',
    );
  });
});
