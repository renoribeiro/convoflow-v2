import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Wrench } from 'lucide-react';
import { useRole } from '@/contexts/TenantContext';
import { useMaintenanceMode } from '@/hooks/useMaintenanceMode';
import { useTemSessao } from '@/contexts/AuthContext';
import { formatarFaltando, formatarMomento } from '@/lib/maintenance/maintenanceState';
import { CAMINHO_DA_MANUTENCAO } from '@/lib/admin/painel';

/**
 * O aviso que o superadmin não consegue não ver.
 *
 * POR QUE ELE EXISTE. O superadmin é a única pessoa que continua usando o
 * sistema normalmente durante a manutenção — telas abertas, dados carregando,
 * tudo como sempre. É exatamente esse "tudo como sempre" que faz alguém
 * esquecer a chave virada e ir dormir com a base de clientes trancada. O
 * bloqueio não avisa quem o ligou; esta barra avisa.
 *
 * POR QUE ELA NÃO SE PRENDE SOZINHA. Ela mora no topo do DashboardLayout,
 * acima do Navbar, dentro do bloco `sticky` que prende os dois juntos no alto
 * da janela. Presa sozinha (era assim até o conserto do topo, 2026-11), ela e o
 * Navbar disputariam o mesmo lugar. `sticky` e não `fixed` porque a barra
 * lateral é `fixed left-0 top-0` (Sidebar.tsx): um `fixed` cobriria o logo
 * dela. Assim ocupa a largura da coluna de conteúdo e some da vista nunca.
 *
 * DOIS TONS, DUAS URGÊNCIAS: âmbar quando a manutenção está EM CURSO (há
 * clientes trancados agora), azul quando está apenas agendada (ninguém foi
 * trancado ainda). Usar o mesmo tom para as duas ensinaria a ignorar as duas.
 *
 * Os dois links levam à aba Configurações do painel, onde a manutenção mora
 * (achado 134: abriam na Visão Geral).
 *
 * Sem cargo nenhum além do superadmin chega a ver isto: quem não é superadmin
 * ou está bloqueado pela PortaDeEntrada, ou a manutenção não está ligada.
 */
export const MaintenanceBanner = () => {
  const role = useRole();
  // A faixa é do painel: sem sessão (logo depois do Sair) não pergunta. O
  // aviso da tela de entrar tem a pergunta dele (MaintenanceLoginNotice).
  const temSessao = useTemSessao();
  const { active, scheduled, reason, startsAt, endsAt } = useMaintenanceMode({ enabled: temSessao });

  // A contagem tem de andar sozinha — a aba do superadmin fica aberta horas.
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setAgora(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  if (role !== 'superadmin') return null;
  if (!active && !scheduled) return null;

  const retorno = formatarMomento(endsAt, agora);
  const faltaRetorno = formatarFaltando(endsAt, agora);
  const inicio = formatarMomento(startsAt, agora);
  const faltaInicio = formatarFaltando(startsAt, agora);

  if (scheduled) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-info/30 bg-info/10 px-4 py-2 text-sm text-info backdrop-blur">
        <CalendarClock className="h-4 w-4 flex-shrink-0" />
        <span className="font-medium">Manutenção agendada</span>
        <span className="text-info">
          Começa {inicio ?? 'em breve'}
          {faltaInicio ? ` (${faltaInicio})` : ''}
          {retorno ? ` e termina ${retorno}` : ''}. Ninguém está bloqueado ainda.
        </span>
        <Link
          to={CAMINHO_DA_MANUTENCAO}
          className="ml-auto whitespace-nowrap font-medium underline underline-offset-2"
        >
          Ver ou cancelar
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-warning/40 bg-warning/15 px-4 py-2 text-sm text-warning backdrop-blur">
      <span className="relative flex h-2.5 w-2.5 flex-shrink-0">
        {/* O pulso é o que diferencia "está ligado AGORA" de mais uma faixa
            colorida na tela. Cliente trancado merece um aviso que se mexe. */}
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-warning opacity-75 text-warning-foreground" />
        <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-warning text-warning-foreground" />
      </span>
      <Wrench className="h-4 w-4 flex-shrink-0" />
      <span className="font-semibold">Manutenção LIGADA</span>
      <span className="text-warning">
        Todos os clientes estão bloqueados neste momento; só você entra.
        {retorno
          ? ` Volta sozinho ${retorno}${faltaRetorno ? ` (${faltaRetorno})` : ''}.`
          : ' Sem previsão de retorno: só desliga na mão.'}
        {reason ? ` Motivo: ${reason}` : ''}
      </span>
      <Link
        to={CAMINHO_DA_MANUTENCAO}
        className="ml-auto whitespace-nowrap font-semibold underline underline-offset-2"
      >
        Desligar
      </Link>
    </div>
  );
};
