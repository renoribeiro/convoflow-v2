import { describe, it, expect } from 'vitest';
import { useState } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

/**
 * Janela fechou: o foco volta para onde estava (checkup 2026-12, item 8).
 * Antes, janela aberta por estado (sem Trigger) jogava o foco no começo da
 * página.
 */

function Janela({ aberta, onFechar, titulo, children }: { aberta: boolean; onFechar: () => void; titulo: string; children?: React.ReactNode }) {
  return (
    <Dialog open={aberta} onOpenChange={(v) => !v && onFechar()}>
      <DialogContent>
        <DialogTitle>{titulo}</DialogTitle>
        <DialogDescription>Janela de teste</DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  );
}

async function fecharComEsc() {
  await userEvent.keyboard('{Escape}');
}

describe('volta do foco ao fechar janela', () => {
  it('aberta por um botão comum (sem Trigger): volta ao botão', async () => {
    function Tela() {
      const [aberta, setAberta] = useState(false);
      return (
        <>
          <button>Antes</button>
          <button onClick={() => setAberta(true)}>Novo contato</button>
          <Janela aberta={aberta} onFechar={() => setAberta(false)} titulo="Novo contato" />
        </>
      );
    }
    render(<Tela />);
    await userEvent.click(screen.getByRole('button', { name: 'Novo contato' }));
    await screen.findByRole('dialog');
    await fecharComEsc();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'Novo contato' })).toHaveFocus();
  });

  it('aberta por um item de menu: volta ao botão que abriu o menu', async () => {
    function Tela() {
      const [aberta, setAberta] = useState(false);
      return (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger>Ações</DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => setAberta(true)}>Editar</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Janela aberta={aberta} onFechar={() => setAberta(false)} titulo="Editar" />
        </>
      );
    }
    render(<Tela />);
    await userEvent.click(screen.getByRole('button', { name: 'Ações' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Editar' }));
    await screen.findByRole('dialog');
    await fecharComEsc();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ações' })).toHaveFocus());
  });

  it('janela que abre outra dentro dela: fechar a de dentro volta ao botão da de fora', async () => {
    function Tela() {
      const [a, setA] = useState(false);
      const [b, setB] = useState(false);
      return (
        <>
          <button onClick={() => setA(true)}>Abrir A</button>
          <Janela aberta={a} onFechar={() => setA(false)} titulo="Janela A">
            <button onClick={() => setB(true)}>Abrir B</button>
          </Janela>
          <Janela aberta={b} onFechar={() => setB(false)} titulo="Janela B" />
        </>
      );
    }
    render(<Tela />);
    await userEvent.click(screen.getByRole('button', { name: 'Abrir A' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Abrir B' }));
    await screen.findByRole('dialog', { name: 'Janela B' });
    await fecharComEsc();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Janela B' })).toBeNull());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Abrir B' })).toHaveFocus());
  });

  it('janela que troca por outra: fechar a segunda volta ao botão da página', async () => {
    function Tela() {
      const [a, setA] = useState(false);
      const [b, setB] = useState(false);
      return (
        <>
          <button onClick={() => setA(true)}>Conectar número</button>
          <Janela aberta={a} onFechar={() => setA(false)} titulo="Escolha o tipo">
            <button
              onClick={() => {
                setA(false);
                setB(true);
              }}
            >
              Continuar
            </button>
          </Janela>
          <Janela aberta={b} onFechar={() => setB(false)} titulo="Dados do número" />
        </>
      );
    }
    render(<Tela />);
    await userEvent.click(screen.getByRole('button', { name: 'Conectar número' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Continuar' }));
    await screen.findByRole('dialog', { name: 'Dados do número' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Escolha o tipo' })).toBeNull());
    await fecharComEsc();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(screen.getByRole('button', { name: 'Conectar número' })).toHaveFocus());
  });

  it('confirmação (AlertDialog) e gaveta (Sheet) fazem o mesmo', async () => {
    function Tela() {
      const [conf, setConf] = useState(false);
      const [gaveta, setGaveta] = useState(false);
      return (
        <>
          <button onClick={() => setConf(true)}>Excluir</button>
          <button onClick={() => setGaveta(true)}>Filtros</button>
          <AlertDialog open={conf} onOpenChange={setConf}>
            <AlertDialogContent>
              <AlertDialogTitle>Excluir?</AlertDialogTitle>
              <AlertDialogDescription>Teste</AlertDialogDescription>
              <AlertDialogAction>Ok</AlertDialogAction>
            </AlertDialogContent>
          </AlertDialog>
          <Sheet open={gaveta} onOpenChange={setGaveta}>
            <SheetContent>
              <SheetTitle>Filtros</SheetTitle>
              <SheetDescription>Teste</SheetDescription>
            </SheetContent>
          </Sheet>
        </>
      );
    }
    render(<Tela />);
    await userEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    await screen.findByRole('alertdialog');
    await fecharComEsc();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'Excluir' })).toHaveFocus();

    await userEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    await screen.findByRole('dialog');
    await fecharComEsc();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'Filtros' })).toHaveFocus();
  });

  it('a coluna da janela nunca passa da largura dela (T07)', async () => {
    render(<Janela aberta onFechar={() => {}} titulo="Detalhes" />);
    expect((await screen.findByRole('dialog')).className).toContain('grid-cols-[minmax(0,1fr)]');
  });
});
