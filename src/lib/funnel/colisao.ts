/**
 * Onde o cartão "caiu" no Funil.
 *
 * Mouse e dedo: vale a coluna sob o ponteiro (o dedo). Antes valia a área do
 * cartão arrastado, e no celular o cartão (320 px numa tela de 390) ficava
 * quase todo na coluna de origem mesmo com o dedo já na coluna seguinte.
 * Teclado (sem ponteiro): vale a área do cartão, que as setas põem dentro da
 * coluna escolhida.
 */
import { pointerWithin, rectIntersection, type CollisionDetection } from '@dnd-kit/core';

export const colisaoDoFunil: CollisionDetection = (args) => {
  if (args.pointerCoordinates) {
    const sobOPonteiro = pointerWithin(args);
    if (sobOPonteiro.length > 0) return sobOPonteiro;
  }
  return rectIntersection(args);
};
