import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MessageSquare } from 'lucide-react';
import { motion } from 'framer-motion';
import { VoltarParaOndeEstava } from '@/components/shared/VoltarParaOndeEstava';

/**
 * Instruções públicas de exclusão de dados. A Meta exige uma URL pública com
 * esse conteúdo para publicar o app (Data Deletion Instructions URL). Mesmo
 * layout das outras duas páginas legais (TermsOfService / PrivacyPolicy).
 *
 * Versão de 29/12/2026 (checkup 2026-12, item 4): seção 4 com a cópia do servidor
 * Evolution e o cadastro no Stripe; seção 5 igual à seção 7 da Política de
 * 29/12/2026. Esta página não tem versões: ela muda junto com a Política.
 *
 * 30/12/2026 (checkup 2026-12, item 3, ponto 8): os cinco pontos em que a página
 * dizia outra coisa do que o roteiro faz (docs/RUNBOOK_exclusao_de_dados.md,
 * "Onde o roteiro e a página não batem"): quem apaga a conversa do cliente
 * final, a lápide da pessoa da equipe, a cópia da Evolution de um cliente
 * final, as cópias de segurança do banco e o que fica da ficha de quem
 * contratou. A Política e os Termos não mudaram.
 */
export default function DataDeletion() {
  return (
    <div className="min-h-screen bg-gradient-background p-4">
      <div className="container mx-auto max-w-4xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <div className="text-center mb-8">
            <VoltarParaOndeEstava />
            
            <div className="flex items-center justify-center mb-4">
              <MessageSquare className="w-8 h-8 text-brand-primary mr-3" />
              <span className="text-2xl font-bold text-foreground">ConvoFlow</span>
            </div>
          </div>

          <Card className="border-border/50 shadow-lg">
            <CardHeader>
              <CardTitle as="h1" className="text-3xl text-center">Instruções para Exclusão de Dados</CardTitle>
              <p className="text-center text-muted-foreground">
                Última atualização: 30 de dezembro de 2026
              </p>
            </CardHeader>
            <CardContent className="prose prose-slate dark:prose-invert max-w-none break-words">
              <div className="space-y-8">
                <section className="bg-primary/5 p-6 rounded-lg border">
                  <h2 className="text-xl font-semibold mb-4">1. Quem somos</h2>
                  <p className="text-muted-foreground leading-relaxed">
                    <strong>CONVOFLOW TECNOLOGIA LTDA</strong>, CNPJ 68.930.380/0001-05, com sede na Rua Pereira
                    Valente, 578, Sala 207, Meireles, Fortaleza/CE, CEP 60.160-250, responsável pela plataforma
                    ConvoFlow.
                  </p>
                </section>

                <section>
                  <h2 className="text-xl font-semibold mb-4">2. Como solicitar a exclusão dos seus dados</h2>
                  <p className="text-muted-foreground leading-relaxed">
                    A solicitação é feita por email para <strong>contato@convoflow.com.br</strong>, com o assunto
                    "Exclusão de dados". Informe o email cadastrado na plataforma e, se houver, o número de
                    telefone conectado à plataforma. A plataforma não possui área de autoatendimento para
                    esse pedido, que por isso é processado manualmente pela nossa equipe.
                  </p>
                  <p className="text-muted-foreground leading-relaxed mt-3">
                    <strong>Você só conversou com uma loja pelo WhatsApp ou pelo Instagram e não tem login no
                    ConvoFlow?</strong> Quem decide sobre a sua conversa é essa loja, e é a ela que você pede a
                    exclusão. A loja não consegue apagar sozinha uma conversa que já tem mensagens: ela nos repassa
                    o pedido e a exclusão é feita pela nossa equipe. Se preferir, escreva direto para{' '}
                    <strong>contato@convoflow.com.br</strong> com o nome da loja e o número de telefone ou o perfil
                    do Instagram que você usou: nós encaminhamos o pedido a ela, acompanhamos até a resposta e,
                    com a concordância dela, fazemos a exclusão.
                  </p>
                </section>

                <section>
                  <h2 className="text-xl font-semibold mb-4">3. Prazos</h2>
                  <p className="text-muted-foreground leading-relaxed">
                    Confirmamos o recebimento do pedido em até 5 (cinco) dias úteis e concluímos a exclusão em
                    até 15 (quinze) dias corridos, contados da confirmação da sua identidade. Você recebe uma
                    confirmação por email quando a exclusão for concluída.
                  </p>
                </section>

                <section>
                  <h2 className="text-xl font-semibold mb-4">4. O que é excluído</h2>
                  <p className="text-muted-foreground leading-relaxed">
                    Dados cadastrais da conta, o login (email e senha) e o histórico de conversas e contatos
                    vinculados à conta solicitante. Quando quem pede é uma pessoa da equipe de uma loja, no lugar
                    dela fica um registro sem nenhum dado pessoal ("Pessoa removida"), para que as conversas que
                    ela atendeu continuem legíveis para a loja; o registro de acesso dela fica pelo prazo do item 5.
                  </p>
                  <p className="text-muted-foreground leading-relaxed mt-3">
                    A cópia das mensagens guardada no servidor de conexão por QR Code do ConvoFlow (Evolution)
                    fica enquanto o número existir nesse servidor, como explica a seção 6 da Política de
                    Privacidade. Quando a conta inteira é excluída, apagamos o número desse servidor e tudo o que
                    está guardado com ele. No pedido de um cliente final, a conversa dele nessa cópia sai quando a
                    loja desconectar e excluir o número. Também pedimos a exclusão do cadastro de cliente criado
                    no Stripe, quando ele não for necessário para os registros do item 5.
                  </p>
                </section>

                <section>
                  <h2 className="text-xl font-semibold mb-4">5. O que pode ser mantido</h2>
                  <p className="text-muted-foreground leading-relaxed">
                    Registros que a legislação brasileira obriga a guardar, como registros de acesso a
                    aplicações de internet pelo prazo previsto no Marco Civil da Internet e documentos fiscais
                    (notas fiscais, faturas e boletos) pelo prazo exigido pela legislação tributária. Esses
                    registros ficam restritos a essa finalidade e são eliminados ao fim do prazo legal.
                  </p>
                  <p className="text-muted-foreground leading-relaxed mt-3">
                    Também ficam os dados do contrato com o cliente por 5 (cinco) anos depois do fim do contrato
                    (nome, email e telefone de quem contratou, o que foi contratado, quando e o registro do aceite
                    dos Termos de Uso), e o código que guardamos do CPF ou CNPJ para a regra de um teste grátis
                    por documento, guardado no lugar do número, como diz a Política de Privacidade.
                  </p>
                  <p className="text-muted-foreground leading-relaxed mt-3">
                    O que foi excluído ainda fica, por até 8 (oito) dias, nas cópias de segurança automáticas do
                    banco de dados, que servem só para recuperar o sistema em caso de falha e se apagam sozinhas
                    ao fim desse prazo. Se precisarmos recuperar o sistema a partir de uma delas, excluímos de
                    novo o que já tinha sido excluído.
                  </p>
                </section>

                <section>
                  <h2 className="text-xl font-semibold mb-4">6. Como desconectar o ConvoFlow da sua conta Meta</h2>
                  <p className="text-muted-foreground leading-relaxed">
                    Além do pedido acima, você pode remover a integração diretamente na Meta: acesse sua conta
                    do Facebook, vá em <strong>Configurações e privacidade</strong>, depois{' '}
                    <strong>Configurações</strong>, depois <strong>Integrações empresariais</strong>, localize o
                    ConvoFlow e clique em <strong>Remover</strong>. Isso encerra o acesso do ConvoFlow aos seus
                    dados na Meta, mas não exclui os dados já armazenados na nossa plataforma, o que exige a
                    solicitação da seção 2.
                  </p>
                </section>

                <section className="bg-muted/50 p-6 rounded-lg">
                  <h2 className="text-xl font-semibold mb-4">7. Contato</h2>
                  <p className="text-muted-foreground mb-0">
                    <span className="font-medium">contato@convoflow.com.br</span>
                  </p>
                </section>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
