import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Input } from './input';
import { Textarea } from './textarea';
import { Label } from './label';
import { Select, SelectTrigger, SelectValue } from './select';
import { ErroDoCampo, comDescricaoDoErro } from './erro-do-campo';

/**
 * Item 8 do checkup 2026-12: a mensagem de erro aparecia embaixo do campo,
 * mas o leitor de tela não a ligava a ele. Basta dar id e aria-invalid ao
 * campo e usar ErroDoCampo: o elo é do componente compartilhado.
 */
describe('erro ligado ao campo', () => {
  it('Input inválido é lido com a mensagem', () => {
    render(
      <>
        <Label htmlFor="telefone">Telefone</Label>
        <Input id="telefone" aria-invalid />
        <ErroDoCampo campoId="telefone">Digite o DDD e o número.</ErroDoCampo>
      </>,
    );
    const campo = screen.getByLabelText('Telefone');
    expect(campo).toHaveAccessibleDescription('Digite o DDD e o número.');
    expect(screen.getByRole('alert')).toHaveTextContent('Digite o DDD e o número.');
  });

  it('campo certo não aponta para mensagem nenhuma', () => {
    render(<Input id="nome" aria-invalid={false} aria-label="Nome" />);
    expect(screen.getByLabelText('Nome')).not.toHaveAttribute('aria-describedby');
  });

  it('mantém a descrição que a tela já tinha', () => {
    render(
      <>
        <p id="dica">Só números.</p>
        <Textarea id="obs" aria-label="Observações" aria-invalid aria-describedby="dica" />
        <ErroDoCampo campoId="obs">Muito longo.</ErroDoCampo>
      </>,
    );
    expect(screen.getByLabelText('Observações')).toHaveAccessibleDescription('Só números. Muito longo.');
  });

  it('a caixa de seleção também', () => {
    render(
      <>
        <Select>
          <SelectTrigger id="etapa" aria-label="Etapa" aria-invalid>
            <SelectValue placeholder="Escolha" />
          </SelectTrigger>
        </Select>
        <ErroDoCampo campoId="etapa">Escolha a etapa.</ErroDoCampo>
      </>,
    );
    expect(screen.getByRole('combobox', { name: 'Etapa' })).toHaveAccessibleDescription('Escolha a etapa.');
  });

  it('sem mensagem, não desenha nada', () => {
    const { container } = render(<ErroDoCampo campoId="x">{undefined}</ErroDoCampo>);
    expect(container.innerHTML).toBe('');
  });

  it('não repete o id', () => {
    expect(comDescricaoDoErro({ id: 'a', 'aria-invalid': true, 'aria-describedby': 'a-erro' })).toBe('a-erro');
  });
});
