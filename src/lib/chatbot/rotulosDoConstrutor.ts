import type { AriaLabelConfig } from '@xyflow/react';

/**
 * Nomes que o React Flow lê para o leitor de tela e mostra ao passar o mouse
 * no construtor de chatbot. Sem isto saíam em inglês: "Zoom In", "Fit View",
 * "Mini Map", "Control Panel" (T38). O construtor não apaga bloco pela tecla
 * Delete (deleteKeyCode={null}), por isso o texto não fala dela.
 */
const DIRECAO: Record<string, string> = {
  up: 'para cima',
  down: 'para baixo',
  left: 'para a esquerda',
  right: 'para a direita',
};

export const ROTULOS_DO_CONSTRUTOR: Partial<AriaLabelConfig> = {
  'node.a11yDescription.default': 'Enter ou espaço escolhe o bloco e abre a configuração dele. Esc cancela.',
  'node.a11yDescription.keyboardDisabled':
    'Enter ou espaço escolhe o bloco. Depois, as setas mudam o bloco de lugar. Esc cancela.',
  'node.a11yDescription.ariaLiveMessage': ({ direction, x, y }) =>
    `Bloco movido ${DIRECAO[direction] ?? direction}. Nova posição: ${Math.round(x)}, ${Math.round(y)}.`,
  'edge.a11yDescription.default': 'Enter ou espaço escolhe a ligação. Esc cancela.',
  'controls.ariaLabel': 'Controles do desenho',
  'controls.zoomIn.ariaLabel': 'Aproximar',
  'controls.zoomOut.ariaLabel': 'Afastar',
  'controls.fitView.ariaLabel': 'Mostrar o fluxo inteiro',
  'controls.interactive.ariaLabel': 'Travar ou destravar os blocos',
  'minimap.ariaLabel': 'Mapa do fluxo',
  'handle.ariaLabel': 'Ponto de ligação',
};
