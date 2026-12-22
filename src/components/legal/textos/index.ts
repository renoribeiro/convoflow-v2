import type { ComponentType } from 'react';
import Politica20261109 from './Politica20261109';
import Politica20261210 from './Politica20261210';
import Termos20261109 from './Termos20261109';
import Termos20261210 from './Termos20261210';

/**
 * O texto de cada versão, pela data da versão (src/lib/legal/versions.ts).
 * Um arquivo por versão; texto publicado não se edita. src/lib/legal/versoes.test.ts
 * confere que as chaves daqui são as versões de lá.
 */
export const TEXTOS_DOS_TERMOS: Readonly<Record<string, ComponentType>> = {
  '2026-11-09': Termos20261109,
  '2026-12-10': Termos20261210,
};

export const TEXTOS_DA_POLITICA: Readonly<Record<string, ComponentType>> = {
  '2026-11-09': Politica20261109,
  '2026-12-10': Politica20261210,
};
