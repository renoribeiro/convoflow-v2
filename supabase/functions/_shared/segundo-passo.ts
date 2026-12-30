// =============================================================================
// Segundo passo (código do celular) exigido do Superadmin nas funções
// =============================================================================
// Checkup 2026-12, item 3 (S02). PRONTO E DESLIGADO: só vale com o secret
// SUPERADMIN_EXIGE_AAL2=true nas edge functions. Ligar só depois que todos os
// Superadmins ativos cadastrarem o celular, junto com o gancho do banco
// (docs/RUNBOOK_segundo_passo_superadmin.md). Sem o secret, nada muda.
//
// O que confere: o token da pessoa traz `aal` ('aal1' depois da senha, 'aal2'
// depois do código). As funções só olham o token DEPOIS de o Supabase
// validá-lo (auth.getUser), então ler o corpo dele aqui é seguro.
//
// Onde está ligado:
//   - decidirAcessoDoChamador (_shared/conta-acesso.ts), que toda função que
//     escreve para um cliente chama: o Superadmin passava direto ali;
//   - as funções só do Superadmin (lista em
//     src/lib/access/segundoPassoNoServidor.test.ts).
// =============================================================================

export const CHAVE_SEGUNDO_PASSO = 'SUPERADMIN_EXIGE_AAL2';

export const SEGUNDO_PASSO_CODE = 'segundo_passo';

export const MSG_SEGUNDO_PASSO =
  'Para esta ação, o Superadmin precisa ter entrado com o código do celular. Saia, entre de novo e digite o código. Sem celular cadastrado? Cadastre em Configurações › Segurança.';

type LerVariavel = (nome: string) => string | undefined;

const lerDoAmbiente: LerVariavel = (nome) => {
  try {
    // deno-lint-ignore no-explicit-any
    return (globalThis as any).Deno?.env?.get(nome);
  } catch {
    return undefined;
  }
};

/** A exigência está ligada? Só com o valor exato "true". */
export function exigeSegundoPasso(ler: LerVariavel = lerDoAmbiente): boolean {
  return (ler(CHAVE_SEGUNDO_PASSO) ?? '').trim() === 'true';
}

/** O nível do token ('aal1' / 'aal2'), ou null quando não dá para ler. */
export function nivelDoToken(autorizacao: string | null | undefined): 'aal1' | 'aal2' | null {
  const token = (autorizacao ?? '').replace(/^Bearer\s+/i, '');
  const meio = token.split('.')[1];
  if (!meio) return null;
  try {
    const base64 = meio.replace(/-/g, '+').replace(/_/g, '/');
    const completo = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const corpo = JSON.parse(atob(completo)) as { aal?: unknown };
    return corpo.aal === 'aal2' ? 'aal2' : corpo.aal === 'aal1' ? 'aal1' : null;
  } catch {
    return null;
  }
}

/**
 * Este pedido deve ser recusado? Só quando: a exigência está ligada, quem
 * chama é Superadmin e o token não é de nível 2. Qualquer outro cargo passa
 * sempre (a exigência é só do Superadmin).
 */
export function superadminSemSegundoPasso(
  papel: string | null | undefined,
  autorizacao: string | null | undefined,
  ler: LerVariavel = lerDoAmbiente,
): boolean {
  const ehSuperadmin = papel === 'superadmin' || papel === 'super_admin';
  if (!ehSuperadmin) return false;
  if (!exigeSegundoPasso(ler)) return false;
  return nivelDoToken(autorizacao) !== 'aal2';
}
