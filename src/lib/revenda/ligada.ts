/**
 * A chave da Revenda na tela (migração 20270105000001). A Revenda foi ao ar
 * desligada: quem manda é o banco (revenda_ligada()), que recusa cadastrar
 * Revenda, e as quatro funções do servidor, que não cobram nem enviam nada.
 * Aqui é só para a tela dizer isso e não oferecer botão que vai ser recusado.
 * Não há botão de ligar: liga a migração da entrega 2.
 */
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export const MSG_REVENDA_DESLIGADA =
  'Nenhuma Revenda pode ser cadastrada, cobrada ou avisada por enquanto. Os botões desta aba abrem quando a cobrança das Revendas for ligada.';

export function useRevendaLigada() {
  return useQuery({
    queryKey: ['revendas', 'ligada'],
    retry: 1,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('revenda_ligada' as never);
      if (error) throw error;
      return (data as unknown) === true;
    },
  });
}
