import { createContext } from 'react';

/**
 * A versão que a pessoa escolheu ler (?versao= válido na PaginaLegal), ou null
 * quando ela abriu a versão em vigor. LinkEntreTextos lê daqui.
 */
export const VersaoEscolhida = createContext<string | null>(null);
