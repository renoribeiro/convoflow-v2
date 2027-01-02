import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { initRewardful } from '@/lib/rewardful'
import { ligarAtualizacaoAutomatica } from '@/lib/pwa/atualizacao'
import { iniciarMarca } from '@/lib/marca/carregar'

// Rastreamento de afiliados (Rewardful) — só carrega se a chave estiver setada.
initRewardful();

// Cache offline com versão nova a cada volta para a tela (ver atualizacao.ts).
ligarAtualizacaoAutomatica();

// Marca pelo domínio (Revenda) antes de desenhar: sem piscar o logo errado.
// Nos domínios do ConvoFlow volta na hora, sem pedido ao banco; nos outros
// espera no máximo 3 segundos e, na dúvida, abre como ConvoFlow.
void iniciarMarca()
  .catch(() => undefined)
  .finally(() => {
    createRoot(document.getElementById("root")!).render(<App />);
  });
