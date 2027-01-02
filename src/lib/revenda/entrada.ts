/**
 * A porta do painel da Revenda (/revenda, fase F6). A mesma ordem da porta do
 * painel das Contas (src/lib/access/entrada.ts), com uma regra a mais: quem
 * não é login de Revenda volta para o /dashboard (e a PortaDeEntrada manda o
 * login de Revenda para cá). A manutenção também vale aqui.
 */
export type DecisaoDoPainel = 'carregando' | 'login' | 'sair' | 'pendente' | 'dashboard' | 'manutencao' | 'painel';

export function decidirPainelDaRevenda(e: {
  sessaoCarregando: boolean;
  temSessao: boolean;
  perfilCarregando: boolean;
  statusDoPerfil: string | null;
  papel: string | null;
  manutencaoLigada: boolean;
}): DecisaoDoPainel {
  if (e.sessaoCarregando) return 'carregando';
  if (!e.temSessao) return 'login';
  if (e.perfilCarregando) return 'carregando';
  if (e.statusDoPerfil === 'suspended' || e.statusDoPerfil === 'deleted') return 'sair';
  if (e.statusDoPerfil === 'pending') return 'pendente';
  if (e.papel !== 'revenda') return 'dashboard';
  if (e.manutencaoLigada) return 'manutencao';
  return 'painel';
}

