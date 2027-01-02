/**
 * O endereço "/" do site. No ConvoFlow é a página de vendas; no domínio de
 * uma Revenda vai direto para o login (Revenda F2): a página de vendas é do
 * ConvoFlow e não tem cadastro público no domínio da Revenda.
 */
import { Navigate } from 'react-router-dom';
import LandingPage from './LandingPage';
import { useMarca } from '@/lib/marca/atual';

export default function PaginaInicial() {
  const marca = useMarca();
  if (!marca.padrao) return <Navigate to="/auth" replace />;
  return <LandingPage />;
}
