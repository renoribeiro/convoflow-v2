import { afterEach, describe, expect, it } from 'vitest';
import {
  descartarAvisoDeSessao,
  haviaSessaoGuardada,
  lerAvisoDeSessao,
  registrarSessaoTerminada,
  textosDaTela,
} from './sessaoTerminou';

afterEach(() => {
  document.body.innerHTML = '';
  descartarAvisoDeSessao();
});

describe('textos da tela quando a sessão termina', () => {
  it('guarda caixa de mensagem e campo de texto com algo escrito, com o rótulo', () => {
    document.body.innerHTML = `
      <label for="msg">Mensagem</label><textarea id="msg">Olá, tudo bem?</textarea>
      <input aria-label="Nome do contato" value="Cliente Exemplo" />
      <input placeholder="Buscar" value="   " />
    `;
    expect(textosDaTela()).toEqual([
      { rotulo: 'Mensagem', texto: 'Olá, tudo bem?' },
      { rotulo: 'Nome do contato', texto: 'Cliente Exemplo' },
    ]);
  });

  it('nunca guarda senha, campo escondido, só de leitura, desligado ou marcado', () => {
    document.body.innerHTML = `
      <input type="password" value="segredo-inventado" />
      <input type="hidden" value="x" />
      <input type="checkbox" value="on" checked />
      <input readonly value="chave do QR" />
      <input disabled value="desligado" />
      <div data-nao-guardar><textarea>aviso anterior</textarea></div>
    `;
    expect(textosDaTela()).toEqual([]);
  });

  it('no máximo 10 textos, de até 5000 caracteres', () => {
    document.body.innerHTML = Array.from({ length: 12 }, (_, i) => `<textarea>${i}${'a'.repeat(6000)}</textarea>`).join('');
    const textos = textosDaTela();
    expect(textos).toHaveLength(10);
    expect(textos[0]?.texto).toHaveLength(5000);
  });

  it('o aviso fica só na memória e some ao descartar', () => {
    registrarSessaoTerminada([{ rotulo: 'Mensagem', texto: 'x' }]);
    expect(lerAvisoDeSessao()?.textos).toHaveLength(1);
    expect(JSON.stringify({ ...window.localStorage })).not.toContain('Mensagem');
    expect(JSON.stringify({ ...window.sessionStorage })).not.toContain('Mensagem');
    descartarAvisoDeSessao();
    expect(lerAvisoDeSessao()).toBeNull();
  });
});

describe('havia sessão guardada ao abrir', () => {
  it('lê a chave do armazenamento', () => {
    expect(haviaSessaoGuardada('k', { getItem: () => '{"x":1}' })).toBe(true);
    expect(haviaSessaoGuardada('k', { getItem: () => null })).toBe(false);
    expect(haviaSessaoGuardada('k', null)).toBe(false);
  });
});
