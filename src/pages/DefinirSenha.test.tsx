/**
 * Tela de definir/redefinir senha, que é também o "Esqueci minha senha".
 *
 * Três jeitos de chegar (src/lib/auth/linkDoEmail.ts):
 *   - link NOVO do email (?token_hash=...): só o clique em "Continuar" usa o
 *     acesso, porque robô de email abre link mas não clica em botão;
 *   - link ANTIGO (#access_token=...): o Supabase já usou o acesso no caminho;
 *   - visita comum: email, código de 6 dígitos, senha nova.
 *
 * O alerta vermelho é só para quem chegou por um link que falhou. Até
 * 2026-10-11 ele aparecia em toda visita sem sessão e acusava um link "já
 * aberto" que ninguém tinha aberto.
 */

import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';

const { mockUpdateUser, mockResetPasswordForEmail, mockVerifyOtp, mockToast } = vi.hoisted(
  () => ({
    mockUpdateUser: vi.fn(),
    mockResetPasswordForEmail: vi.fn(),
    mockVerifyOtp: vi.fn(),
    mockToast: vi.fn(),
  }),
);

vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    auth: {
      updateUser: mockUpdateUser,
      resetPasswordForEmail: mockResetPasswordForEmail,
      verifyOtp: mockVerifyOtp,
    },
  },
}));

let session: { user: { id: string } } | null = null;
let authLoading = false;
let pendente = false;

vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => ({
    session,
    isLoading: authLoading,
    segundoPasso: { pendente, celulares: [] },
    confirmarCodigo: vi.fn(),
    logout: vi.fn(),
  }),
}));

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: mockToast }) }));
vi.mock('@/lib/logger', () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
vi.mock('@/lib/signup/authEmailFailure', async (orig) => ({
  ...(await orig<typeof import('@/lib/signup/authEmailFailure')>()),
  registrarEnvioBarradoNoNavegador: vi.fn(),
}));

import { DefinirSenha, TEXTO_MUITAS_TENTATIVAS } from './DefinirSenha';

/** `fim` é o que vem depois de /definir-senha: "?token_hash=..." ou "#...". */
function renderTela(fim = '') {
  window.history.replaceState(null, '', `/definir-senha${fim}`);
  return render(
    <MemoryRouter initialEntries={[`/definir-senha${fim}`]}>
      <Routes>
        <Route path="/definir-senha" element={<DefinirSenha />} />
      </Routes>
    </MemoryRouter>,
  );
}

const alerta = () => screen.queryByText('Não deu para usar este link');

async function irParaCodigo(email = 'alguem@exemplo.com') {
  fireEvent.change(screen.getByLabelText(/seu email/i), { target: { value: email } });
  fireEvent.click(screen.getByRole('button', { name: /já tenho um código/i }));
  await screen.findByLabelText(/código recebido/i);
}

beforeEach(() => {
  vi.clearAllMocks();
  session = null;
  authLoading = false;
  pendente = false;
  mockUpdateUser.mockResolvedValue({ data: {}, error: null });
  mockResetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
  mockVerifyOtp.mockResolvedValue({ data: {}, error: null });
});

describe('link "Onde digitar" dos emails (?digitar=codigo)', () => {
  it('abre direto no campo do código, com o email para preencher (achado 19)', () => {
    renderTela('?digitar=codigo');
    expect(screen.getByText('Digite o código')).toBeInTheDocument();
    expect(screen.getByLabelText(/código recebido/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/seu email/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enviar código' })).not.toBeInTheDocument();
  });
});

describe('visita comum ("Esqueci minha senha")', () => {
  it('não mostra alerta de link nenhum', () => {
    renderTela();
    expect(screen.getByText('Esqueci minha senha')).toBeInTheDocument();
    expect(alerta()).not.toBeInTheDocument();
    expect(screen.queryByText(/já foi aberto/i)).not.toBeInTheDocument();
  });

  it('começa pelo email, com "Enviar código" como botão principal', () => {
    renderTela();
    expect(screen.getByLabelText(/seu email/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar código' })).toBeInTheDocument();
    expect(screen.queryByLabelText(/código recebido/i)).not.toBeInTheDocument();
  });

  it('"Enviar código" manda o email de nova senha para /definir-senha e pede o código', async () => {
    renderTela();
    fireEvent.change(screen.getByLabelText(/seu email/i), { target: { value: 'alguem@exemplo.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }));

    await screen.findByLabelText(/código recebido/i);
    const [email, opcoes] = mockResetPasswordForEmail.mock.calls[0] ?? [];
    expect(email).toBe('alguem@exemplo.com');
    expect(opcoes?.redirectTo).toContain('/definir-senha');
    expect(screen.getByText(/Enviamos um código de 6 dígitos para alguem@exemplo.com/)).toBeInTheDocument();
    // A validade é a do Supabase Auth (mailer_otp_exp = 3600) e a dos emails (achado C28).
    expect(screen.getByText(/Ele vale por 1 hora./)).toBeInTheDocument();
  });

  it('não confirma se o email existe: com erro, a tela segue igual', async () => {
    mockResetPasswordForEmail.mockResolvedValue({ error: { message: 'User not found' } });
    renderTela();
    fireEvent.change(screen.getByLabelText(/seu email/i), { target: { value: 'naoexiste@exemplo.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }));

    await screen.findByText(/Enviamos um código de 6 dígitos para naoexiste@exemplo.com/);
  });

  it('barrado por excesso (429): avisa e NÃO diz que enviou (achado 17)', async () => {
    mockResetPasswordForEmail.mockResolvedValue({
      error: { status: 429, code: 'over_email_send_rate_limit', message: 'email rate limit exceeded' },
    });
    renderTela();
    fireEvent.change(screen.getByLabelText(/seu email/i), { target: { value: 'alguem@exemplo.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }));

    expect(await screen.findByText(TEXTO_MUITAS_TENTATIVAS)).toBeInTheDocument();
    expect(screen.queryByText(/Enviamos um código de 6 dígitos para alguem@exemplo.com/)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar código' })).toBeInTheDocument();
  });

  it('pedir de novo em menos de um minuto: mesma resposta para qualquer email, sem chamar o servidor', async () => {
    renderTela();
    fireEvent.change(screen.getByLabelText(/seu email/i), { target: { value: 'naoexiste@exemplo.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }));
    await screen.findByText(/Enviamos um código de 6 dígitos/);

    fireEvent.click(screen.getByRole('button', { name: /enviar de novo/i }));
    expect(await screen.findByText(TEXTO_MUITAS_TENTATIVAS)).toBeInTheDocument();
    expect(mockResetPasswordForEmail).toHaveBeenCalledTimes(1);
  });

  it('"Já tenho um código" abre o campo sem mandar email', async () => {
    renderTela();
    await irParaCodigo();
    expect(mockResetPasswordForEmail).not.toHaveBeenCalled();
  });

  it('enquanto a sessão carrega, não mostra alerta nem formulário', () => {
    authLoading = true;
    renderTela();
    expect(alerta()).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/seu email/i)).not.toBeInTheDocument();
  });
});

describe('código de 6 dígitos', () => {
  it('o mesmo pedido serve para o código de nova senha e o de convite (tipo "email")', async () => {
    renderTela();
    await irParaCodigo();
    fireEvent.change(screen.getByLabelText(/código recebido/i), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    await waitFor(() =>
      expect(mockVerifyOtp).toHaveBeenCalledWith({
        email: 'alguem@exemplo.com',
        token: '123456',
        type: 'email',
      }),
    );
    expect(mockVerifyOtp).toHaveBeenCalledTimes(1);
  });

  it('só aceita dígitos no campo', async () => {
    renderTela();
    await irParaCodigo();
    const campo = screen.getByLabelText(/código recebido/i) as HTMLInputElement;
    fireEvent.change(campo, { target: { value: '12a3b4' } });
    expect(campo.value).toBe('1234');
  });

  it('código curto não chega a chamar o servidor', async () => {
    renderTela();
    await irParaCodigo();
    fireEvent.change(screen.getByLabelText(/código recebido/i), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    await screen.findByText(/O código tem 6 dígitos/i);
    expect(mockVerifyOtp).not.toHaveBeenCalled();
  });

  it('código recusado vira frase que diz o que fazer', async () => {
    mockVerifyOtp.mockResolvedValue({ error: new Error('Token has expired or is invalid') });
    renderTela();
    await irParaCodigo();
    fireEvent.change(screen.getByLabelText(/código recebido/i), { target: { value: '999999' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    await screen.findByText(/Código inválido ou vencido/i);
  });

  it('outro erro do código vira frase fixa, sem o inglês do Supabase', async () => {
    mockVerifyOtp.mockResolvedValue({ error: new Error('Request rate limit reached') });
    renderTela();
    await irParaCodigo();
    fireEvent.change(screen.getByLabelText(/código recebido/i), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    await screen.findByText('Não deu certo agora. Tente de novo em alguns minutos.');
    expect(screen.queryByText(/rate limit/i)).not.toBeInTheDocument();
  });

  it('código aceito leva ao formulário de senha', async () => {
    mockVerifyOtp.mockImplementation(async () => {
      session = { user: { id: 'u1' } };
      return { data: {}, error: null };
    });
    const { rerender } = renderTela();
    await irParaCodigo();
    fireEvent.change(screen.getByLabelText(/código recebido/i), { target: { value: '123456' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await waitFor(() => expect(mockVerifyOtp).toHaveBeenCalled());

    // O AuthContext de verdade avisa a sessão nova; aqui, um novo render.
    rerender(
      <MemoryRouter initialEntries={['/definir-senha']}>
        <Routes>
          <Route path="/definir-senha" element={<DefinirSenha />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByLabelText(/nova senha/i)).toBeInTheDocument();
  });
});

describe('link NOVO do email (token_hash)', () => {
  it('abrir a página NÃO usa o acesso: nada de verifyOtp até o clique', () => {
    renderTela('?token_hash=hash-falso&type=recovery');
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeInTheDocument();
    expect(screen.getByText('Crie sua nova senha')).toBeInTheDocument();
    expect(mockVerifyOtp).not.toHaveBeenCalled();
    expect(alerta()).not.toBeInTheDocument();
  });

  it('convite tem título de convite', () => {
    renderTela('?token_hash=hash-falso&type=invite');
    expect(screen.getByText('Aceite seu convite')).toBeInTheDocument();
  });

  it('"Continuar" troca o token_hash por uma sessão, uma vez só', async () => {
    mockVerifyOtp.mockImplementation(async () => {
      session = { user: { id: 'u1' } };
      return { data: {}, error: null };
    });
    renderTela('?token_hash=hash-falso&type=invite');
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    await waitFor(() =>
      expect(mockVerifyOtp).toHaveBeenCalledWith({ token_hash: 'hash-falso', type: 'invite' }),
    );
    expect(await screen.findByLabelText(/nova senha/i)).toBeInTheDocument();
    expect(mockVerifyOtp).toHaveBeenCalledTimes(1);
    // Convite: a pessoa ainda não tem senha, então não é "nova".
    expect(screen.getByText('Escolha sua senha')).toBeInTheDocument();
  });

  it('quem já está logado com outra conta também precisa clicar', () => {
    session = { user: { id: 'outra-pessoa' } };
    renderTela('?token_hash=hash-falso&type=recovery');
    expect(screen.getByRole('button', { name: 'Continuar' })).toBeInTheDocument();
    expect(screen.queryByLabelText(/nova senha/i)).not.toBeInTheDocument();
  });

  it('link já usado: alerta em português e caminho para pedir código novo', async () => {
    mockVerifyOtp.mockResolvedValue({
      error: Object.assign(new Error('Email link is invalid or has expired'), { code: 'otp_expired' }),
    });
    renderTela('?token_hash=hash-falso&type=recovery');
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));

    expect(await screen.findByText(/expirou ou já foi usado/i)).toBeInTheDocument();
    expect(alerta()).toBeInTheDocument();
    expect(screen.getByText('Peça um código novo')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar código' })).toBeInTheDocument();
  });

  it('troca de email: "Continuar" confirma e vai direto ao painel, sem formulário de senha', async () => {
    mockVerifyOtp.mockImplementation(async () => {
      session = { user: { id: 'u1' } };
      return { data: {}, error: null };
    });
    window.history.replaceState(null, '', '/definir-senha?token_hash=hash-falso&type=email_change');
    render(
      <MemoryRouter initialEntries={['/definir-senha?token_hash=hash-falso&type=email_change']}>
        <Routes>
          <Route path="/definir-senha" element={<DefinirSenha />} />
          <Route path="/dashboard" element={<p>painel</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('Confirme a troca de email')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    await waitFor(() =>
      expect(mockVerifyOtp).toHaveBeenCalledWith({ token_hash: 'hash-falso', type: 'email_change' }),
    );
    expect(await screen.findByText('painel')).toBeInTheDocument();
    expect(mockToast).toHaveBeenCalledWith({ title: 'Email confirmado.' });
  });

  it('type estranho no link não é usado', () => {
    renderTela('?token_hash=hash-falso&type=phone_change');
    expect(alerta()).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Continuar' })).not.toBeInTheDocument();
    expect(mockVerifyOtp).not.toHaveBeenCalled();
  });
});

describe('link ANTIGO do email (sessão no fragmento)', () => {
  it('com a sessão criada, vai direto para a senha, sem alerta', () => {
    session = { user: { id: 'u1' } };
    renderTela('#access_token=x&refresh_token=y&type=recovery');
    expect(screen.getByText('Escolha sua nova senha')).toBeInTheDocument();
    expect(alerta()).not.toBeInTheDocument();
  });

  it('se a sessão não veio, aí sim avisa do link', () => {
    renderTela('#access_token=x&refresh_token=y&type=recovery');
    expect(alerta()).toBeInTheDocument();
    expect(screen.getByText(/não trouxe um acesso válido/i)).toBeInTheDocument();
  });

  it('erro do Supabase (otp_expired) vira frase em português, sem o inglês cru', () => {
    renderTela('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
    expect(screen.getByText(/expirou ou já foi usado/i)).toBeInTheDocument();
    expect(screen.queryByText(/Email link is invalid/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar código' })).toBeInTheDocument();
  });
});

describe('com sessão: formulário de senha', () => {
  beforeEach(() => {
    session = { user: { id: 'u1' } };
  });

  it('mostra os dois campos', () => {
    renderTela();
    expect(screen.getByLabelText(/nova senha/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/repita a senha/i)).toBeInTheDocument();
  });

  it('recusa senha curta antes de chamar o servidor', async () => {
    renderTela();
    fireEvent.change(screen.getByLabelText(/nova senha/i), { target: { value: '123' } });
    fireEvent.change(screen.getByLabelText(/repita a senha/i), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar e entrar/i }));

    await screen.findByText(/A senha precisa ter pelo menos 8/i);
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  it('recusa quando as duas senhas diferem', async () => {
    renderTela();
    fireEvent.change(screen.getByLabelText(/nova senha/i), { target: { value: 'senhaboa123' } });
    fireEvent.change(screen.getByLabelText(/repita a senha/i), { target: { value: 'outracoisa9' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar e entrar/i }));

    await screen.findByText(/não são iguais/i);
    expect(mockUpdateUser).not.toHaveBeenCalled();
  });

  it('salva a senha pelo updateUser', async () => {
    renderTela();
    fireEvent.change(screen.getByLabelText(/nova senha/i), { target: { value: 'senhaboa123' } });
    fireEvent.change(screen.getByLabelText(/repita a senha/i), { target: { value: 'senhaboa123' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar e entrar/i }));

    await waitFor(() => expect(mockUpdateUser).toHaveBeenCalledWith({ password: 'senhaboa123' }));
  });

  it('senha vazada recusada pelo servidor aparece em português, sem o texto cru', async () => {
    mockUpdateUser.mockResolvedValue({
      error: Object.assign(
        new Error('Password is known to be weak and easy to guess, please choose a different one.'),
        { code: 'weak_password' },
      ),
    });
    renderTela();
    fireEvent.change(screen.getByLabelText(/nova senha/i), { target: { value: 'senhaboa123' } });
    fireEvent.change(screen.getByLabelText(/repita a senha/i), { target: { value: 'senhaboa123' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar e entrar/i }));

    // Texto do Supabase para senha vazada (proteção ligada em 2026-11-11).
    await screen.findByText(/já apareceu em vazamentos/i);
    expect(screen.queryByText(/known to be weak/i)).not.toBeInTheDocument();
  });

  it('erro qualquer do servidor aparece como frase fixa em vez de sumir', async () => {
    mockUpdateUser.mockResolvedValue({ error: new Error('Database error updating user') });
    renderTela();
    fireEvent.change(screen.getByLabelText(/nova senha/i), { target: { value: 'senhaboa123' } });
    fireEvent.change(screen.getByLabelText(/repita a senha/i), { target: { value: 'senhaboa123' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar e entrar/i }));

    await screen.findByText(/Não foi possível salvar a senha agora/i);
    expect(screen.queryByText(/Database error/i)).not.toBeInTheDocument();
  });
});

describe('checkup 2026-12, item 3', () => {
  it('S04: "não sou um robô" recusado pelo servidor vira frase em português e fica no email', async () => {
    const { VERIFICACAO_RECUSADA } = await import('@/lib/auth/verificacaoHumana');
    mockResetPasswordForEmail.mockResolvedValue({
      data: null,
      error: Object.assign(new Error('captcha protection: request disallowed (no captcha response)'), { code: 'captcha_failed', status: 400 }),
    });
    renderTela();
    fireEvent.change(screen.getByLabelText(/seu email/i), { target: { value: 'alguem@exemplo.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }));
    expect(await screen.findByText(VERIFICACAO_RECUSADA)).toBeInTheDocument();
    // Não diz que enviou e pode tentar de novo na hora (não conta como envio).
    expect(screen.getByRole('button', { name: 'Enviar código' })).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/captcha/i);
    fireEvent.click(screen.getByRole('button', { name: 'Enviar código' }));
    await waitFor(() => expect(mockResetPasswordForEmail).toHaveBeenCalledTimes(2));
  });

  it('S02: link aceito de quem tem celular pede o código antes da senha nova', async () => {
    const { CODIGO_DO_CELULAR_TITULO } = await import('@/components/auth/CodigoDoCelular');
    pendente = true;
    renderTela();
    expect(screen.getByText(CODIGO_DO_CELULAR_TITULO)).toBeInTheDocument();
    expect(screen.queryByLabelText('Nova senha')).not.toBeInTheDocument();
    expect(screen.queryByText('Não deu para usar este link')).not.toBeInTheDocument();
  });
});
