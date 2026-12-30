/**
 * Frases da ajuda que descreviam a tela de um jeito e a tela faz de outro
 * (checkup 2026-12, achados C36, C37, C38 e T25).
 *
 * Cada caso diz a frase antiga, que não pode voltar, e a nova, conferida no
 * código. A ajuda é a única coisa que a pessoa segue passo a passo: frase
 * errada aqui é botão que não existe ou regra que não vale.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const AJUDA = readFileSync(resolve(process.cwd(), 'src/lib/help/featureHelp.ts'), 'utf8');
const TUTORIAIS = readFileSync(resolve(process.cwd(), 'src/lib/help/tutorials.ts'), 'utf8');

interface Caso {
  achado: string;
  texto: 'ajuda' | 'tutoriais';
  antiga: string;
  nova: string;
}

const CASOS: Caso[] = [
  {
    achado: 'C36.1a seletor do topo por cargo',
    texto: 'ajuda',
    antiga: 'Como Gerente ou Superadmin você troca a Conta em foco pelo seletor do topo.',
    nova: 'Como Gerente, você escolhe a Loja nele, em "Escolher Loja", ou volta em "Voltar para a Conta".',
  },
  {
    achado: 'C36.1b não há conversa no nível da Conta',
    texto: 'ajuda',
    antiga: '(inclui as conversas da própria Conta)',
    nova: 'Em "Lojas", deixe "Todas as Lojas" ou escolha',
  },
  {
    achado: 'C36.3a o número só cai com resposta',
    texto: 'ajuda',
    antiga: 'Ele cai assim que você lê a conversa.',
    nova: 'Ele cai quando alguém responde a conversa; só abrir não basta.',
  },
  {
    achado: 'C36.3b rótulo do Instagram',
    texto: 'ajuda',
    antiga: '"Todos os números" volta a mostrar a lista inteira daquele lado.',
    nova: '"Todos os números" (no Instagram, "Todas as contas do Instagram") volta a mostrar',
  },
  {
    achado: 'C36.3c busca na conversa',
    texto: 'ajuda',
    antiga: '',
    nova: 'clique na lupa do cabeçalho ou use Ctrl+Shift+F',
  },
  {
    achado: 'C36.4 fora da janela o campo some',
    texto: 'ajuda',
    antiga: 'o microfone fica apagado, com o motivo, e o anexo é recusado ao enviar',
    nova: 'Fora da janela não sai texto, anexo nem áudio: o campo inteiro dá lugar ao botão "Enviar template"',
  },
  {
    achado: 'C36.5 modelo de relatório não pausa nem edita',
    texto: 'ajuda',
    antiga: 'você cria, pausa, edita e exclui os agendamentos e os modelos dela',
    nova: 'você cria, pausa, edita e exclui os agendamentos, e cria e exclui os modelos dela',
  },
  {
    achado: 'C36.6 Templates mostra todas as situações',
    texto: 'ajuda',
    antiga: 'Mostra os templates aprovados da sua conta: as mensagens prontas que a Meta aprovou.',
    nova: 'Mostra os templates da sua conta e a situação de cada um.',
  },
  {
    achado: 'C36.7 número de outra empresa não aquece',
    texto: 'ajuda',
    antiga: '',
    nova: 'Número que já funcionava em outra empresa não passa pelo aquecimento',
  },
  {
    achado: 'C36.8 vírgula na lista de gatilhos',
    texto: 'ajuda',
    antiga: 'horário de funcionamento da Loja) "Etapa do funil"',
    nova: 'horário de funcionamento da Loja), "Etapa do funil"',
  },
  {
    achado: 'C36.9 nível sem cor',
    texto: 'ajuda',
    antiga: 'amarela, laranja e vermelha',
    nova: 'vai mudando de nível (Atenção, Atrasada, Crítica)',
  },
  {
    achado: 'C37.4 aba Horário na lista',
    texto: 'ajuda',
    antiga: 'Perfil e Segurança são seus; Atendimento, Distribuição e transferência,',
    nova: 'Perfil e Segurança são seus; Atendimento, Horário, Distribuição e transferência,',
  },
  {
    achado: 'C37.5 quatro telas no grupo Admin',
    texto: 'ajuda',
    antiga: 'o grupo Admin tem três telas',
    nova: 'o grupo Admin tem quatro telas: Administração (este painel), Gestão de Usuários, Limites de uso e Ajustes de IA.',
  },
  {
    achado: 'C37.6 quem lê o horário',
    texto: 'ajuda',
    antiga: 'três coisas leem dele',
    nova: 'cinco coisas leem dele',
  },
  {
    achado: 'C37.7 o que o Atendente vê nos cartões',
    texto: 'ajuda',
    antiga: 'nos cartões 2 e 3, uma frase dizendo se estão ligados',
    nova: 'no cartão 2, uma frase dizendo que só Gerente ou Gestor configura; no cartão 3, se a transferência está ligada',
  },
  {
    achado: 'C37.8 a conversa pode voltar',
    texto: 'ajuda',
    antiga: 'nunca para quem já a tinha',
    nova: 'Com poucos atendentes, ela pode voltar para quem já a teve.',
  },
  {
    achado: 'C37.9 cartão recusado',
    texto: 'ajuda',
    antiga: 'Você atualiza o cartão pelo link do email do Stripe',
    nova: 'Você clica em "Atualizar cartão", na própria aba, e a próxima tentativa passa.',
  },
  {
    achado: 'C38.2 API com boleto (ajuda)',
    texto: 'ajuda',
    antiga: 'depois do teste grátis e com o cartão em dia',
    nova: 'depois do teste grátis, e com a mensalidade em dia (cartão ou boleto)',
  },
  {
    achado: 'T25 Gestão de Usuários está no menu',
    texto: 'ajuda',
    antiga: 'fora do menu: abra pela busca rápida',
    nova: '"Gestão de Usuários" (no menu, no grupo Admin)',
  },
  {
    achado: 'C38.1 limite de Lojas no teste',
    texto: 'tutoriais',
    antiga: '',
    nova: 'No teste grátis vale um limite menor de Lojas',
  },
  {
    achado: 'C38.2 API com boleto (tutorial)',
    texto: 'tutoriais',
    antiga: 'depois do teste grátis e com o cartão em dia',
    nova: 'depois do teste grátis, e com a mensalidade em dia (cartão ou boleto)',
  },
  {
    achado: 'C38.3 fatias travadas até salvar',
    texto: 'tutoriais',
    antiga: '',
    nova: 'Clique em "Salvar distribuição" antes de mexer nas fatias: até salvar, elas ficam travadas.',
  },
];

describe('frases da ajuda conferidas com a tela', () => {
  for (const caso of CASOS) {
    it(caso.achado, () => {
      const texto = caso.texto === 'ajuda' ? AJUDA : TUTORIAIS;
      if (caso.antiga) expect(texto).not.toContain(caso.antiga);
      expect(texto).toContain(caso.nova);
    });
  }
});
