/**
 * Funil pelo teclado e pelo leitor de tela.
 *
 * - `anunciosDoFunil`: o que o leitor de tela fala durante o arraste, em
 *   português e com NOMES (do contato e da etapa). O padrão do dnd-kit fala
 *   inglês e lê o código interno do cartão.
 * - `coordenadasDoFunil`: setas para a esquerda e para a direita levam o
 *   cartão para a coluna anterior ou seguinte, inteira (o padrão anda 25 px
 *   por toque, e soltar perto de onde saiu não mudava nada).
 */
import type { Announcements, KeyboardCoordinateGetter, ScreenReaderInstructions } from '@dnd-kit/core';
import { etapaDoAlvo, nomeDaEtapa, type EtapaComLeads } from './mover';

export const INSTRUCOES_DO_FUNIL: ScreenReaderInstructions = {
  draggable:
    'Para mover este cartão de etapa, aperte espaço ou Enter. Use as setas para a esquerda e para a direita para escolher a etapa e aperte espaço ou Enter de novo para soltar. Esc cancela. O menu de ações do cartão também tem "Mover para etapa".',
};

function nomeDoLead(etapas: ReadonlyArray<EtapaComLeads>, leadId: string): string {
  for (const etapa of etapas) {
    const lead = etapa.leads.find((l) => l.id === leadId);
    if (lead) return lead.name || 'Contato sem nome';
  }
  return 'O cartão';
}

/** Recebe uma função que devolve as etapas atuais (o quadro muda durante o arraste). */
export function anunciosDoFunil(etapasAgora: () => ReadonlyArray<EtapaComLeads>): Announcements {
  const etapaDe = (alvoId: string | number | undefined | null) => {
    if (alvoId == null) return null;
    const etapas = etapasAgora();
    return nomeDaEtapa(etapas, etapaDoAlvo(etapas, String(alvoId)));
  };
  return {
    onDragStart({ active }) {
      const etapas = etapasAgora();
      const nome = nomeDoLead(etapas, String(active.id));
      const etapa = etapaDe(active.id);
      return `${nome} pego${etapa ? `, na etapa ${etapa}` : ''}. Use as setas para a esquerda e para a direita para escolher a etapa.`;
    },
    onDragOver({ active, over }) {
      const nome = nomeDoLead(etapasAgora(), String(active.id));
      const etapa = etapaDe(over?.id);
      return etapa ? `${nome} sobre a etapa ${etapa}.` : `${nome} fora de qualquer etapa.`;
    },
    onDragEnd({ active, over }) {
      const nome = nomeDoLead(etapasAgora(), String(active.id));
      const destino = etapaDe(over?.id);
      const origem = etapaDe(active.id);
      if (!destino) return `${nome} solto fora das etapas. Nada mudou.`;
      if (destino === origem) return `${nome} continua na etapa ${destino}.`;
      return `${nome} movido para a etapa ${destino}.`;
    },
    onDragCancel({ active }) {
      const nome = nomeDoLead(etapasAgora(), String(active.id));
      return `Movimento cancelado. ${nome} continua onde estava.`;
    },
  };
}

/**
 * Setas para os lados: a próxima coluna (ou a anterior), pela posição na tela.
 * Setas para cima e para baixo não fazem nada (a ordem dentro da coluna não é
 * gravada) e não rolam a página no meio do arraste.
 */
export function coordenadasDoFunil(idsDasEtapas: () => ReadonlyArray<string>): KeyboardCoordinateGetter {
  return (event, { context }) => {
    const codigo = event.code;
    if (codigo === 'ArrowUp' || codigo === 'ArrowDown') {
      event.preventDefault();
      return undefined;
    }
    if (codigo !== 'ArrowLeft' && codigo !== 'ArrowRight') return undefined;
    event.preventDefault();

    const { collisionRect, droppableRects } = context;
    if (!collisionRect) return undefined;

    const colunas = idsDasEtapas()
      .map((id) => ({ id, rect: droppableRects.get(id) }))
      .filter((c): c is { id: string; rect: NonNullable<typeof c.rect> } => !!c.rect)
      .sort((a, b) => a.rect.left - b.rect.left);
    if (colunas.length === 0) return undefined;

    const centro = collisionRect.left + collisionRect.width / 2;
    let atual = colunas.findIndex((c) => centro >= c.rect.left && centro <= c.rect.left + c.rect.width);
    if (atual === -1) {
      // Entre duas colunas: conta a mais próxima.
      let menor = Infinity;
      colunas.forEach((c, i) => {
        const d = Math.abs(c.rect.left + c.rect.width / 2 - centro);
        if (d < menor) {
          menor = d;
          atual = i;
        }
      });
    }

    const alvo = codigo === 'ArrowRight' ? atual + 1 : atual - 1;
    const coluna = colunas[alvo];
    if (!coluna) return undefined;
    const rect = coluna.rect;
    return {
      x: rect.left + Math.max(0, (rect.width - collisionRect.width) / 2),
      // Logo abaixo do cabeçalho da coluna: o cartão cai dentro dela.
      y: rect.top + Math.min(72, Math.max(0, rect.height - collisionRect.height)),
    };
  };
}
