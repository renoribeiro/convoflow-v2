import { Link } from 'react-router-dom';
import { LinkEntreTextos } from '@/components/legal/LinkEntreTextos';
import { LIMITES_PADRAO } from '@/lib/billing/limitesDoTesteTexto';

/**
 * Termos de Uso, versão de 29 de dezembro de 2026 (checkup 2026-12, item 4): boleto,
 * Instagram, cancelamento com cobrança em atraso, inadimplência por forma de
 * pagamento, lojas adicionais, cobrança da Meta e como avisamos as mudanças.
 * Anunciada em 29/12/2026 (aviso termos-2026-12-29), vale desde 28/01/2027.
 * Cada frase nova foi conferida no código em 22/12/2026; o que sustenta cada
 * uma está nos comentários de cada cláusula.
 *
 * Texto publicado: NÃO EDITE. Uma mudança, por menor que seja, é uma versão nova
 * (src/lib/legal/versions.ts e docs/RUNBOOK_aviso_legal.md).
 */
export default function Termos20261229() {
  return (
    <>
      <section className="bg-primary/5 p-6 rounded-lg border">
        <h2 className="text-xl font-semibold mb-4">Identificação da Empresa</h2>
        <p className="text-muted-foreground leading-relaxed mb-3">
          O ConvoFlow é uma plataforma de atendimento e automação para WhatsApp e Instagram operada por:
        </p>
        <div className="p-4 bg-background rounded border-l-4 border-primary text-sm text-muted-foreground space-y-1">
          <p><strong>CONVOFLOW TECNOLOGIA LTDA</strong></p>
          <p>CNPJ: 68.930.380/0001-05</p>
          <p>Endereço: Rua Pereira Valente, 578, Sala 207, Meireles, Fortaleza/CE, CEP 60.160-250</p>
          <p>Email: contato@convoflow.com.br</p>
        </div>
        <p className="text-muted-foreground leading-relaxed mt-3">
          Para os fins destes Termos, "ConvoFlow", "nós" ou "nossa" referem-se à CONVOFLOW TECNOLOGIA LTDA,
          e "você", "usuário" ou "cliente" referem-se à pessoa física ou jurídica que utiliza a plataforma.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-4">1. Aceitação dos Termos</h2>
        <p className="text-muted-foreground leading-relaxed">
          Ao acessar e usar a plataforma ConvoFlow, você concorda em cumprir e estar vinculado aos seguintes termos e condições de uso.
          Se você não concordar com qualquer parte destes termos, não deve usar nossos serviços.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-4">2. Descrição do Serviço</h2>
        <p className="text-muted-foreground leading-relaxed">
          O ConvoFlow é uma plataforma de atendimento e automação para WhatsApp e Instagram que oferece soluções de
          chatbots, gestão de campanhas, análise de conversas e ferramentas de relacionamento com clientes. Nossos
          serviços incluem:
        </p>
        <ul className="list-disc pl-6 mt-2 text-muted-foreground">
          <li>Criação e gerenciamento de chatbots</li>
          <li>Automação de campanhas de marketing</li>
          <li>Análise e relatórios de conversas</li>
          <li>Gestão de contatos e leads</li>
          <li>Conexão com o WhatsApp, pela API oficial da Meta ou por conexões não oficiais, à sua escolha</li>
          <li>Conexão com o Instagram, para receber e responder mensagens diretas de uma conta profissional</li>
        </ul>
        <p className="text-muted-foreground leading-relaxed mt-3">
          Você escolhe como conectar cada número de WhatsApp: pela <strong>API oficial da Meta</strong>
          (WhatsApp Business Platform, Cloud API), que é a forma recomendada e mais estável, ou por uma
          <strong> conexão não oficial</strong> (Evolution ou WAHA). As conexões não oficiais não são aprovadas
          pela Meta e têm riscos próprios, descritos no item 6.6.
        </p>
        {/*
          Instagram: supabase/functions/instagram-webhook (só mensagem de TEXTO entra;
          anexo, conteúdo não entregue e eco não acionam bot, automação nem rodízio),
          instagram-send-message e instagram-contact-profile.
        */}
        <p className="text-muted-foreground leading-relaxed mt-3">
          Você também pode conectar uma <strong>conta profissional do Instagram</strong>, pela API do Instagram
          da Meta. As mensagens diretas de texto entram nas Conversas e podem ser respondidas pela plataforma.
          Fotos, vídeos, áudios e outros anexos enviados pelo Instagram não são trazidos para a plataforma, e as
          mensagens do Instagram não acionam o chatbot nem as automações. O uso do Instagram segue os termos e
          as políticas da Meta, além destes Termos.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-4">3. Cadastro e Conta do Usuário</h2>
        <p className="text-muted-foreground leading-relaxed">
          Para usar nossos serviços, você deve criar uma conta fornecendo informações precisas e completas. 
          Você é responsável por manter a confidencialidade de sua senha e por todas as atividades que ocorrem 
          em sua conta.
        </p>
      </section>

      <section className="bg-primary/5 p-6 rounded-lg border">
        <h2 className="text-xl font-semibold mb-4">4. Planos, Pagamento e Cancelamento</h2>
        {/*
          Pendências que sustentam esta seção:
            1. O reembolso do arrependimento (4.4) é processo manual no painel
               do Stripe; não existe rotina automatizada. Pago por boleto, a
               devolução é feita fora do Stripe, por Pix ou transferência, e
               sem prazo escrito (decisão de 2026-12-22). O mesmo vale para a
               devolução prometida em 4.5 ao pedido de cancelamento por email
               feito no teste e processado depois da cobrança.
            2. O botão de 4.5 é o "Cancelar assinatura" de
               SubscriptionSettings.tsx (função manage-subscription). O email
               continua valendo como segundo canal: é o único caminho do
               arrependimento, e quem já era cliente não perde o canal que tinha.

          O teste grátis (4.3) está escrito como "quando oferecido": só vale
          para quem o recebeu na contratação. Quem decide isso é o servidor
          (trialDaysForCheckout em supabase/functions/_shared/subscription-state.ts:
          secret PUBLIC_SIGNUP_ENABLED e um teste por CNPJ ou CPF) e a chave do
          site (src/lib/signup/chave.ts). Os limites do teste citados em 4.3 são
          LIMITES_PADRAO (src/lib/billing/limitesDoTesteTexto.ts), os números com
          que public.limites_da_plataforma nasce; o superadmin pode mudar os da
          tabela, e a cláusula diz onde ficam os valores em vigor. Mudou a regra?
          Mude aqui, na página de vendas, na FAQ e na Ajuda, e suba a versão
          (src/lib/legal/versions.ts e o servidor). Versão de 9/11/2026 escrita
          por nós, sem revisão externa (decisão do dono).

          NÃO REINTRODUZIR sem implementar antes:
            - Garantia de satisfação / reembolso além dos 7 dias do art. 49 do
              CDC. Foi removida daqui e da PricingSection/FAQ. Qualquer promessa
              desse tipo na página de vendas volta a vincular por força do
              art. 30 do CDC e precisa constar aqui também.

          A minuta desta versão, com as perguntas abertas para o advogado, está
          em docs/MINUTA_termos_teste_gratis.md.
        */}

        <div className="space-y-4">
          <div>
            <h3 className="font-medium mb-2">4.1. Planos e preços</h3>
            <p className="text-muted-foreground mb-2">
              O acesso à plataforma é prestado mediante assinatura do <strong>Plano Gerente</strong>, no
              valor de <strong>R$ 499,90 (quatrocentos e noventa e nove reais e noventa centavos) por
              mês</strong>, que inclui a operação de até 5 (cinco) lojas.
            </p>
            <p className="text-muted-foreground mb-2">
              Cada loja, inclusive as adicionais, comporta <strong>1 (um) gestor e até 2 (dois)
              atendentes</strong>. Ocupam vaga de atendente os usuários ativos e os convites ainda não
              aceitos; usuários suspensos não ocupam. Para ter mais atendentes em uma loja, o cliente
              deve entrar em contato com o ConvoFlow pelo email contato@convoflow.com.br.
            </p>
            <p className="text-muted-foreground mb-2">
              Cada <strong>atendente adicional</strong> (vaga além das 2 da loja) é cobrado mensalmente,
              de forma cumulativa à mensalidade do plano, ao <strong>preço por atendente adicional
              combinado com o cliente</strong> e informado a ele antes da contratação. O atendente
              adicional contratado no meio do ciclo é cobrado proporcionalmente aos dias restantes do
              ciclo, na fatura seguinte; a redução gera crédito proporcional na fatura seguinte. A
              alteração do preço por atendente adicional segue a regra de reajuste do parágrafo abaixo.
            </p>
            <p className="text-muted-foreground mb-2">
              O complemento <strong>"API e integrações"</strong>, opcional, é contratado por Conta, pelo
              usuário com cargo de Gerente, na tela Configurações › Assinatura, por <strong>R$ 99,90
              (noventa e nove reais e noventa centavos) por mês</strong>, cobrado de forma cumulativa à
              mensalidade do plano. Contratado no meio do ciclo, é cobrado proporcionalmente aos dias
              restantes do ciclo, na fatura seguinte. Desligado pelo cliente, deixa de ser cobrado a partir
              do ciclo seguinte, sem crédito proporcional, e o acesso pela API permanece até o fim do ciclo
              já pago. Se o cliente o religar antes do fim do ciclo já pago, não há nova cobrança nesse
              ciclo. O preço do complemento segue a regra de reajuste do parágrafo abaixo.
            </p>
            <p className="text-muted-foreground mb-2">
              O complemento <strong>"Agentes de IA"</strong>, opcional e disponível nas lojas liberadas pelo
              ConvoFlow, é contratado por Conta e cobrado por mês, de forma cumulativa à mensalidade do
              plano, pelo <strong>preço informado ao cliente antes da contratação</strong>. Contratado no
              meio do ciclo, o primeiro mês é proporcional aos dias restantes do ciclo e vem na fatura
              seguinte. Desligado pelo cliente, deixa de ser cobrado a partir do ciclo seguinte,{' '}
              <strong>sem crédito proporcional</strong>, e os agentes funcionam até o fim do ciclo já pago.
              Se o cliente o religar antes do fim do ciclo já pago, não há nova cobrança nesse ciclo. O preço
              segue a regra de reajuste do parágrafo abaixo.
            </p>
            <p className="text-muted-foreground mb-2">
              <strong>Uso da inteligência artificial.</strong> Cada resposta, teste ou estudo do Agente de IA
              tem um custo com os fornecedores de inteligência artificial, e esse custo{' '}
              <strong>pode ser repassado ao cliente</strong>. Antes de ligar o complemento, o ConvoFlow
              informa se o uso já está incluído no preço ou se será repassado. Quando repassado, o uso do mês
              vem na fatura seguinte ao fim do mês, na linha "Uso do Agente de IA", uma para cada loja, mesmo
              que o complemento tenha sido desligado depois. O valor é calculado pelos preços dos fornecedores
              e pela cotação do dólar registrada na plataforma. Cada loja tem um limite de gasto por mês: ao
              chegar nele, o agente para de responder e o atendimento segue com a equipe da loja.
            </p>
            <p className="text-muted-foreground">
              Cada loja adicional é contratada por <strong>R$ 99,90 (noventa e nove reais e noventa
              centavos) por mês</strong>, cobrada de forma cumulativa à mensalidade do plano. Contratada no
              meio do ciclo, é cobrada proporcionalmente aos dias restantes do ciclo, na fatura seguinte. Para
              reduzir as lojas adicionais, o Gerente escreve para contato@convoflow.com.br; não é possível
              reduzir abaixo do número de lojas em uso. Os preços do
              plano, das lojas adicionais e dos complementos podem ser reajustados mediante comunicação prévia de, no mínimo, 30 (trinta) dias,
              aplicando-se o novo valor somente aos ciclos posteriores ao aviso. O cliente que não
              concordar com o reajuste poderá cancelar a assinatura antes de sua vigência, sem ônus.
            </p>
          </div>

          <div>
            <h3 className="font-medium mb-2">4.2. Contratação e renovação automática</h3>
            <p className="text-muted-foreground">
              A contratação é feita pela própria plataforma, por meio do <strong>Stripe</strong>, que
              processa os pagamentos, por <strong>cartão de crédito</strong> ou por <strong>boleto
              bancário</strong>, à sua escolha na contratação. O preço é o mesmo nas duas formas. O Stripe
              armazena os dados do cartão; o ConvoFlow não tem acesso ao número do seu cartão. A assinatura
              é mensal e <strong>renova-se automaticamente</strong> ao fim de cada ciclo, até que haja
              cancelamento: no cartão, a mensalidade é cobrada no cartão cadastrado; no boleto, um boleto
              novo é emitido no dia da renovação, enviado por email e mostrado em Configurações ›
              Assinatura, com <strong>5 (cinco) dias para pagar</strong>. A data da primeira cobrança marca
              o início do ciclo de faturamento. Quando a contratação incluir o teste grátis da cláusula 4.3,
              a primeira cobrança ocorre no término do teste.
            </p>
          </div>

          <div>
            <h3 className="font-medium mb-2">4.3. Teste grátis</h3>
            <p className="text-muted-foreground mb-2">
              Quando oferecido no momento da contratação, a primeira assinatura de cada Conta começa com
              um <strong>teste grátis de 7 (sete) dias corridos</strong>. A data de término do teste é
              informada na tela de contratação, antes do cadastro do meio de pagamento, e fica visível
              em Configurações › Assinatura.
            </p>
            <p className="text-muted-foreground mb-2">
              <strong>O cartão vem antes do uso:</strong> para usar a plataforma durante o teste, você
              preenche os dados para a nota fiscal e cadastra um cartão de crédito no ambiente do Stripe,
              na forma da cláusula 4.2. <strong>Nada é cobrado durante o teste.</strong>
            </p>
            {/* Boleto: _shared/boleto.ts (VALIDADE_DO_BOLETO_DIAS = 5; a assinatura nasce incompleta e só libera paga). */}
            <p className="text-muted-foreground mb-2">
              <strong>No boleto não há teste grátis.</strong> O primeiro boleto vale 5 (cinco) dias, e o
              acesso é liberado quando o banco confirma o pagamento, o que leva até 1 (um) dia útil. Se o
              primeiro boleto vencer sem pagamento, nada é cobrado e a contratação é encerrada; você pode
              contratar de novo, por cartão ou por outro boleto.
            </p>
            <p className="text-muted-foreground mb-2">
              Se a assinatura for cancelada antes do término do teste, na forma da cláusula 4.5,
              <strong> nenhum valor é cobrado</strong>, e o acesso permanece ativo até o término do teste.
            </p>
            <p className="text-muted-foreground mb-2">
              Não havendo cancelamento, <strong>a mensalidade do plano</strong> (cláusula 4.1),
              acrescida das lojas adicionais e dos atendentes adicionais contratados, <strong>é cobrada
              automaticamente na data de término do teste</strong>, no cartão cadastrado. Lojas e
              atendentes adicionais contratados durante o teste também não são cobrados antes do término
              dele. Os complementos "API e integrações" e "Agentes de IA" não podem ser contratados durante o
              teste grátis, só a partir da primeira mensalidade paga. A partir dessa data, a assinatura
              segue a renovação mensal da cláusula 4.2.
            </p>
            <p className="text-muted-foreground mb-2">
              O teste grátis é concedido <strong>uma única vez por CNPJ ou CPF</strong>. O documento
              informado nos dados para a nota fiscal que já teve teste ou assinatura no ConvoFlow, em
              qualquer Conta, não recebe novo teste: a assinatura dessa Conta é cobrada desde o dia da
              contratação, e a tela de contratação avisa isso antes do cadastro do cartão. Também não
              recebe novo teste a Conta que já teve assinatura, com ou sem teste.
            </p>
            <p className="text-muted-foreground">
              <strong>Limites durante o teste.</strong> Para evitar abuso enquanto a Conta não fez o
              primeiro pagamento, o teste tem estes limites de uso: até {LIMITES_PADRAO.teste_lojas}{' '}
              lojas; até {LIMITES_PADRAO.teste_numeros} números de WhatsApp, dos quais no máximo{' '}
              {LIMITES_PADRAO.teste_numeros_qr} ligado por QR Code; até{' '}
              {LIMITES_PADRAO.teste_mensagens_dia} mensagens enviadas por dia, somando a Conta e as lojas;
              e campanhas de até {LIMITES_PADRAO.teste_contatos_campanha} contatos por disparo. As
              mensagens recebidas não têm limite. Os limites deixam de valer depois do primeiro
              pagamento. O ConvoFlow pode rever esses números; os valores em vigor aparecem na tela de
              contratação, antes do cadastro do cartão, e a plataforma avisa quando um deles é alcançado.
            </p>
          </div>

          <div>
            <h3 className="font-medium mb-2">4.4. Direito de arrependimento</h3>
            <p className="text-muted-foreground mb-2">
              Por se tratar de contratação realizada fora do estabelecimento comercial, você pode desistir
              da contratação no prazo de <strong>7 (sete) dias corridos</strong>, nos termos do{' '}
              <strong>art. 49 do Código de Defesa do Consumidor</strong>.
            </p>
            <p className="text-muted-foreground mb-2">
              <strong>Com o teste grátis:</strong> durante o teste nada é cobrado, e basta cancelar na forma
              da cláusula 4.5 para não pagar nada. Para que você tenha também 7 dias com o serviço já pago,
              o prazo do arrependimento conta a partir da <strong>primeira cobrança</strong>, a do término
              do teste. <strong>Sem teste grátis</strong>, o prazo conta da data da contratação.
            </p>
            <p className="text-muted-foreground">
              Para exercer o arrependimento, escreva para <strong>contato@convoflow.com.br</strong> a partir
              do email cadastrado na Conta. O botão "Cancelar assinatura" não faz reembolso: a devolução
              é feita à mão pelo ConvoFlow, no valor integral pago. Pago por cartão, a devolução é feita no
              Stripe, no mesmo cartão usado no pagamento, em até <strong>5 (cinco) dias úteis</strong> depois
              do pedido, e o prazo para o valor aparecer na fatura depende do banco emissor do cartão. Pago
              por boleto, a devolução é feita por Pix ou transferência bancária para uma conta em nome do CPF
              ou CNPJ que pagou o boleto, informada por você no pedido. Com o arrependimento, a assinatura é
              encerrada e o acesso termina na data da devolução.
            </p>
          </div>

          <div>
            <h3 className="font-medium mb-2">4.5. Cancelamento</h3>
            <p className="text-muted-foreground mb-2">
              O cancelamento pode ser feito a qualquer momento, sem multa ou fidelidade, pelo usuário
              com cargo de <strong>Gerente</strong> da Conta, no botão <strong>"Cancelar
              assinatura"</strong> da tela Configurações › Assinatura da plataforma. Antes da
              confirmação, a tela informa a data até a qual o acesso permanece ativo.
            </p>
            {/*
              Regra: src/lib/billing/subscriptionActions.ts (botão só em trialing ou active) e
              _shared/manage-subscription.ts (409 past_due). Boleto emitido e ainda não vencido deixa a
              assinatura active: o botão aparece. Pedido por email: docs/RUNBOOK_boleto.md, "Cancelamento
              pedido por email com mensalidade em atraso".
            */}
            <p className="text-muted-foreground mb-2">
              <strong>Com mensalidade em atraso.</strong> Quando uma mensalidade fica em atraso (cartão
              recusado ou boleto da mensalidade vencido), o botão "Cancelar assinatura" deixa de aparecer.
              Você pode pagar a mensalidade, em "Atualizar cartão" ou no quadro "Pagamento por boleto" da
              mesma tela, e o botão volta quando o pagamento for confirmado. Ou pode pedir o cancelamento
              pelo email <strong>contato@convoflow.com.br</strong>, como explicado no parágrafo seguinte: a
              partir da data do pedido, nenhuma mensalidade nova é cobrada, e a mensalidade que já venceu
              continua devida. Como o ciclo em curso não foi pago, o acesso termina quando o cancelamento
              é processado. Também no cancelamento pelo botão, a mensalidade vencida e não paga continua
              devida.
            </p>
            <p className="text-muted-foreground mb-2">
              O cancelamento também pode ser solicitado pelo email
              <strong> contato@convoflow.com.br</strong>, a partir do endereço de email cadastrado na
              Conta. O pedido por email é processado em até 2 (dois) dias úteis, e a confirmação é
              enviada por email. Durante o teste grátis, vale a data de envio do pedido: se a cobrança
              do término do teste ocorrer antes do processamento, o valor é devolvido integralmente.
            </p>
            <p className="text-muted-foreground">
              Cancelada a assinatura, <strong>o acesso permanece ativo até o término do teste grátis,
              quando o cancelamento ocorrer durante ele, ou até o término do ciclo já pago</strong>, não
              havendo novas cobranças a partir de então. Não há devolução proporcional dos dias não
              utilizados do ciclo em curso, ressalvada a hipótese da cláusula 4.4.
            </p>
          </div>

          <div>
            <h3 className="font-medium mb-2">4.6. Inadimplência</h3>
            {/*
              Cartão: aviso de src/lib/billing/subscriptionView.ts (past_due) e a regra do Stripe
              "cancelar quando todas as tentativas falham" (docs/RUNBOOK_teste_gratis.md 1c).
              Boleto: conta_acesso e boleto_em_atraso (migração 20261211000001; boleto_trava_acesso,
              20261215000001, olha cada boleto: docs/teste_boleto.sql seção W), emails de
              _shared/boleto-avisos.ts (emitido, 2 dias antes, no dia, não gerado, bloqueio).
              Cancelada a assinatura, pagar a fatura antiga não a reativa (Stripe de teste, 26/12/2026,
              scripts/boleto-teste/prova-cancelamento.ts, cenário D): por isso a ressalva.
            */}
            <p className="text-muted-foreground mb-2">
              <strong>No cartão:</strong> se a cobrança não passar, o Stripe tenta cobrar de novo nos dias
              seguintes, e a plataforma continua liberada durante as tentativas, com um aviso em
              Configurações › Assinatura para atualizar o cartão. Se todas as tentativas falharem, a
              assinatura é encerrada e o acesso à plataforma é suspenso. Depois disso, para voltar a usar
              a plataforma, é preciso contratar uma nova assinatura.
            </p>
            <p className="text-muted-foreground mb-2">
              <strong>No boleto:</strong> o ConvoFlow avisa por email quando o boleto da mensalidade é
              emitido, 2 (dois) dias antes do vencimento e no dia do vencimento; se o boleto não puder ser
              gerado, avisa por email e na plataforma, com a data da suspensão. A partir do dia seguinte ao
              vencimento sem pagamento, não é possível contratar nem alterar lojas adicionais, atendentes
              adicionais e complementos. Sem pagamento, o acesso de toda a Conta, com todas as lojas, é
              <strong> suspenso à 0h (horário de Brasília) do 4º (quarto) dia depois do vencimento</strong>.
              O pagamento confirmado, mesmo com atraso, libera o acesso automaticamente, enquanto a
              assinatura não tiver sido cancelada. Se houver mais de um boleto de mensalidade sem pagamento
              depois desse prazo, o acesso só volta quando todos eles forem pagos. Persistindo a falta de
              pagamento, a assinatura pode ser cancelada; depois do cancelamento, para voltar a usar a
              plataforma, é preciso contratar uma nova assinatura.
            </p>
            <p className="text-muted-foreground">
              Durante a suspensão, os dados
              da Conta são <strong>preservados</strong>, e o cliente pode solicitar cópia deles a qualquer
              momento para regularizar a situação. Persistindo a inadimplência, o contrato poderá ser
              rescindido na forma da cláusula 11, e os dados tratados conforme a nossa Política de
              Privacidade, ressalvadas as obrigações legais de guarda. Durante a suspensão, as chaves de API
              da Conta deixam de funcionar, mas não são apagadas: voltam a funcionar quando a situação for
              regularizada, se não tiverem vencido ou sido revogadas.
            </p>
          </div>

          <div>
            <h3 className="font-medium mb-2">4.7. Tributos</h3>
            <p className="text-muted-foreground">
              Os valores anunciados, inclusive o preço por atendente adicional informado ao cliente, são{' '}
              <strong>finais e já incluem todos os tributos</strong> incidentes sobre a prestação do
              serviço. Não há taxa de adesão, taxa de instalação ou qualquer cobrança adicional além das
              expressamente previstas nesta seção: o plano, as lojas adicionais, os atendentes
              adicionais, os complementos "API e integrações" e "Agentes de IA" e, quando repassado, o uso
              da inteligência artificial. A nota fiscal correspondente é emitida a cada ciclo de faturamento.
            </p>
            <p className="text-muted-foreground mt-2">
              <strong>Cobrança da Meta.</strong> Nos números conectados pela API oficial da Meta, a própria
              Meta cobra pelas mensagens diretamente de você, pelas regras e pelos preços dela, na forma de
              pagamento que você cadastra no seu portfólio empresarial da Meta. Essa cobrança é feita fora do
              ConvoFlow, não passa pelo ConvoFlow e não está incluída nos valores desta seção.
            </p>
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-4">5. Uso Permitido e Proibido</h2>
        <div className="space-y-4">
          <div>
            <h3 className="font-medium mb-2">Uso Permitido:</h3>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li>Comunicação comercial legítima</li>
              <li>Atendimento ao cliente</li>
              <li>Marketing com consentimento dos destinatários</li>
              <li>Automação de processos comerciais</li>
            </ul>
          </div>
          <div>
            <h3 className="font-medium mb-2">Uso Proibido:</h3>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li>Envio de spam ou mensagens não solicitadas</li>
              <li>Disseminação de conteúdo ofensivo, ilegal ou prejudicial</li>
              <li>Violação de direitos de terceiros</li>
              <li>Tentativas de quebrar a segurança da plataforma</li>
              <li>Uso para atividades fraudulentas ou enganosas</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="bg-success/10 p-6 rounded-lg border border-success/30">
        <h2 className="text-xl font-semibold mb-4">6. Uso do WhatsApp Business Platform (Meta)</h2>
        <p className="text-muted-foreground leading-relaxed mb-4">
          Quando você conecta um número pela API oficial, o envio e o recebimento de mensagens do ConvoFlow
          são prestados por meio da integração com a <strong>WhatsApp Business Platform</strong>, operada pela
          Meta Platforms, Inc. Ao utilizar essa funcionalidade, você reconhece e concorda com as condições
          adicionais abaixo, sem prejuízo das obrigações já previstas nestes Termos. As conexões não oficiais
          seguem o item 6.6.
        </p>

        <div className="space-y-4">
          <div>
            <h3 className="font-medium mb-2">6.1. Aceitação das políticas da Meta</h3>
            <p className="text-muted-foreground">
              Você declara que leu, compreendeu e está vinculado à{' '}
              <a href="https://www.whatsapp.com/legal/business-policy" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                WhatsApp Business Policy
              </a>,
              à{' '}
              <a href="https://www.whatsapp.com/legal/commerce-policy" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                WhatsApp Commerce Policy
              </a>{' '}
              e aos demais termos aplicáveis da Meta. O descumprimento dessas políticas pode resultar em
              suspensão imediata do número de WhatsApp, bem como em encerramento da sua conta no ConvoFlow.
            </p>
          </div>

          <div>
            <h3 className="font-medium mb-2">6.2. Consentimento (opt-in) e descadastramento (opt-out)</h3>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li>Você é o único responsável por obter consentimento prévio, livre, informado e expresso dos destinatários antes de enviar qualquer mensagem por WhatsApp.</li>
              <li>O consentimento deve ser registrado de forma auditável (formulário, opt-in em site, etc.) e deve estar disponível mediante solicitação.</li>
              <li>Pedidos de descadastramento devem ser respeitados de forma imediata, e o destinatário deve permanecer fora de comunicações até que reaceite explicitamente.</li>
              <li>É proibido enviar mensagens em massa não solicitadas (spam), mensagens enganosas ou conteúdo que viole as políticas da Meta ou a legislação brasileira.</li>
            </ul>
          </div>

          <div>
            <h3 className="font-medium mb-2">6.3. Janela de atendimento de 24 horas e Templates</h3>
            <p className="text-muted-foreground">
              Fora da janela de 24 horas após a última mensagem recebida do destinatário, o envio só pode ser
              feito por meio de <strong>templates de mensagem previamente aprovados pela Meta</strong>,
              conforme regras da Cloud API. Tentativas de burlar essa regra são vedadas e podem resultar
              em bloqueio pela Meta.
            </p>
          </div>

          <div>
            <h3 className="font-medium mb-2">6.4. Limitações da WhatsApp Cloud API</h3>
            <p className="text-muted-foreground mb-2">Você reconhece que a Cloud API da Meta possui limitações inerentes, entre elas:</p>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li>Indisponibilidade de histórico de mensagens anteriores à conexão do número.</li>
              <li>Não funciona com grupos do WhatsApp.</li>
              <li>Limites diários ("messaging tiers") definidos pela Meta com base em qualidade e volume.</li>
              <li>Possibilidade de bloqueio ou rebaixamento de qualidade do número em caso de denúncias por destinatários.</li>
            </ul>
          </div>

          <div>
            <h3 className="font-medium mb-2">6.5. Responsabilidade do cliente</h3>
            <p className="text-muted-foreground">
              O ConvoFlow atua como provedor de tecnologia (Tech Provider) e não se responsabiliza por
              suspensões, bloqueios, alterações ou descontinuações de serviço impostas pela Meta em
              decorrência de violação, por parte do cliente, das políticas da WhatsApp Business Platform
              ou da legislação aplicável.
            </p>
          </div>

          <div>
            <h3 className="font-medium mb-2">6.6. Conexões não oficiais (Evolution ou WAHA)</h3>
            <p className="text-muted-foreground mb-2">
              Além da API oficial, o ConvoFlow permite conectar um número por uma conexão não oficial,
              Evolution ou WAHA, que funciona como o WhatsApp do celular (leitura de QR Code). Ao escolher
              uma conexão não oficial, você reconhece que:
            </p>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li>Essas conexões não são aprovadas pela Meta.</li>
              <li>O WhatsApp pode desconectar a sessão ou bloquear o número a qualquer momento, sem aviso.</li>
              <li>Esse risco é uma escolha sua, e a responsabilidade pelo uso do número continua sendo sua.</li>
              <li>
                O ConvoFlow não garante a disponibilidade dessas conexões e não responde por desconexões,
                bloqueios ou perda de mensagens causados por elas.
              </li>
              <li>
                Para um número que não pode parar, recomendamos a API oficial da Meta. As regras dos itens 6.1
                e 6.2 (políticas do WhatsApp e consentimento dos destinatários) valem também para as conexões
                não oficiais.
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-4">7. Propriedade Intelectual</h2>
        <p className="text-muted-foreground leading-relaxed">
          Todos os direitos de propriedade intelectual relacionados à plataforma ConvoFlow são de nossa propriedade 
          ou de nossos licenciadores. Você recebe uma licença limitada e revogável para usar nossos serviços 
          conforme estes termos.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-4">8. Privacidade e Proteção de Dados</h2>
        <h3 className="font-medium mb-2">8.1. Política de Privacidade</h3>
        <p className="text-muted-foreground leading-relaxed">
          O tratamento de dados pessoais segue nossa{' '}
          <LinkEntreTextos para="politica">Política de Privacidade</LinkEntreTextos>
          {' '}e está em conformidade com a Lei Geral de Proteção de Dados (LGPD - Lei 13.709/2018).
          Ao usar nossos serviços, você concorda com o tratamento de seus dados conforme descrito em
          nossa política.
        </p>
        <h3 className="font-medium mt-4 mb-2">8.2. Dados dos seus clientes</h3>
        <p className="text-muted-foreground leading-relaxed">
          Você reconhece que, em relação aos dados dos seus próprios clientes tratados na plataforma
          (contatos, mensagens e mídias), <strong>você é o controlador</strong> e o ConvoFlow atua como
          <strong> operador</strong>, cabendo a você assegurar a base legal, o consentimento e o
          atendimento às solicitações dos titulares, conforme detalhado na Política de Privacidade.
        </p>
        <h3 className="font-medium mt-4 mb-2">8.3. API, integrações e agentes de inteligência artificial</h3>
        <div className="space-y-2 text-muted-foreground leading-relaxed">
          <p>
            (a) Com o complemento "API e integrações" ligado, o Gerente da Conta pode criar chaves de acesso
            que permitem a sistemas escolhidos por ele (por exemplo, n8n, Make, programas próprios ou agentes
            de inteligência artificial) ler, sem alterar, dados da Conta: contatos, conversas, histórico de
            mensagens, funil, equipe e indicadores. O Gerente escolhe, em cada chave, o que ela lê, de quais
            lojas e por quanto tempo vale.
          </p>
          <p>
            (b) Criar uma chave e ligá-la a um serviço de terceiro é decisão do cliente, controlador dos dados
            dos seus clientes. Ao fazê-lo, o cliente instrui o ConvoFlow a entregar esses dados ao serviço
            escolhido e responde por ter base legal para isso, por informar os titulares, por escolher
            fornecedores adequados e pelos dados sensíveis que houver nas conversas (por exemplo, de saúde).
            Quando o serviço escolhido fica fora do Brasil, a transferência internacional é feita pelo
            cliente, como controlador. O ConvoFlow não controla nem responde pelo tratamento feito por esses
            terceiros.
          </p>
          <p>
            (c) A chave é mostrada uma única vez. O cliente a guarda em sigilo e responde pelo uso feito com
            ela até revogá-la, o que pode fazer a qualquer momento na plataforma. Chaves vencem no prazo
            escolhido (até 365 dias).
          </p>
          <p>
            (d) O ConvoFlow registra cada uso das chaves (data, chave, o que foi pedido, quantos itens,
            resultado e endereço IP) e guarda esse registro por 6 (seis) meses. O uso é limitado a 60
            pedidos por minuto por chave e 5.000 pedidos por dia por Conta. O ConvoFlow pode suspender ou
            revogar chaves para proteger a plataforma, os titulares ou o próprio cliente, em caso de uso
            abusivo, suspeita de vazamento ou descumprimento destes Termos, avisando o cliente.
          </p>
          <p>
            (e) Conteúdo de mensagens lido por agentes de inteligência artificial pode conter instruções
            escritas pelos próprios clientes finais. O ConvoFlow entrega os dados como estão; cabe ao
            cliente configurar o agente que usa.
          </p>
        </div>
        {/*
          8.4 descreve os Agentes de IA do próprio ConvoFlow (docs/RUNBOOK_agentes_ia.md);
          a 8.3 fala dos agentes de terceiros que o cliente liga pela API. Conferido no
          código em 10/12/2026: as regras fixas (src/lib/agentesIa/regrasDeSeguranca.ts), o
          aviso ao atendente (src/lib/agentesIa/aprender.ts) e a cobrança da 4.1
          (supabase/functions/_shared/agentes-ia-addon.ts). Mudou lá, mude aqui e suba a
          versão (src/lib/legal/versions.ts e o servidor).
        */}
        <h3 className="font-medium mt-4 mb-2">8.4. Agentes de IA do ConvoFlow</h3>
        <div className="space-y-2 text-muted-foreground leading-relaxed">
          <p>
            (a) O Agente de IA é um assistente virtual que responde os clientes finais da loja no WhatsApp,
            sozinho ou sugerindo respostas para a equipe enviar. Com o complemento contratado e a loja
            liberada, <strong>quem liga o agente é a loja</strong>, que também escolhe os números, os
            horários e para quem ele responde, e pode desligar a qualquer momento.
          </p>
          <p>
            (b) <strong>A loja é responsável pelo que ensina ao agente:</strong> textos, perguntas e
            respostas, arquivos e o site dela. Cabe à loja garantir que esse conteúdo seja verdadeiro,
            esteja atualizado, respeite a lei e possa ser usado por ela. No site, a loja só informa o
            endereço do próprio site ou de um site que ela tenha autorização para usar.
          </p>
          <p>
            (c) <strong>A inteligência artificial pode errar.</strong> O ConvoFlow aplica regras fixas de
            segurança e confere as respostas antes do envio, mas não garante que todas estejam certas. Cabe à
            loja testar o agente antes de ligar, acompanhar as conversas, corrigir o que for preciso e
            responder pelo atendimento feito em nome dela. O agente não substitui a orientação de um
            profissional em assuntos de saúde, jurídicos ou financeiros.
          </p>
          <p>
            (d) <strong>O agente se apresenta como assistente virtual da loja.</strong> A loja não pode
            esconder isso nem levar o cliente final a acreditar que fala com uma pessoa, e deve ter alguém da
            equipe para assumir quando o cliente final pedir ou quando o agente passar a conversa.
          </p>
          <p>
            (e) Antes de usar a função "Aprender com a equipe", <strong>a loja informa o atendente</strong> de
            que as conversas dele serão estudadas para ensinar o agente. A plataforma só começa o estudo
            depois dessa confirmação e registra quem confirmou.
          </p>
          <p>
            (f) Ao ligar o agente, a loja, controladora dos dados dos clientes finais, instrui o ConvoFlow a
            enviar o texto das conversas aos fornecedores de inteligência artificial indicados na seção 12 da
            nossa{' '}
            <LinkEntreTextos para="politica">Política de Privacidade</LinkEntreTextos>,
            inclusive fora do Brasil. Cabe à loja ter base legal para isso, informar os clientes finais e
            cuidar dos dados sensíveis que houver nas conversas.
          </p>
          <p>
            (g) O agente depende de fornecedores de inteligência artificial e pode ficar indisponível. O
            ConvoFlow pode trocar o modelo usado e pode suspender um agente para proteger a plataforma, os
            titulares ou a própria loja, avisando o cliente. O preço e a cobrança estão na cláusula 4.1.
          </p>
        </div>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-4">9. Limitação de Responsabilidade</h2>
        <p className="text-muted-foreground leading-relaxed">
          O ConvoFlow não será responsável por danos indiretos, incidentais, especiais ou consequenciais 
          decorrentes do uso de nossos serviços. Nossa responsabilidade total está limitada ao valor pago 
          pelos serviços nos últimos 12 meses.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-4">10. Modificações nos Termos</h2>
        <p className="text-muted-foreground leading-relaxed">
          Reservamo-nos o direito de modificar estes termos a qualquer momento. As alterações são
          comunicadas com 30 (trinta) dias de antecedência, por email ao Gerente de cada Conta e por um
          aviso no alto da plataforma para os usuários da Conta, e entram em vigor 30 dias após a
          notificação. Desde o aviso, a versão nova fica publicada nesta página, com a data em que passa a
          valer.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-4">11. Rescisão</h2>
        <p className="text-muted-foreground leading-relaxed">
          Qualquer uma das partes pode rescindir este acordo a qualquer momento, observado o disposto na
          cláusula 4.5. Após a rescisão, o acesso aos serviços é interrompido e os dados da Conta passam a
          ser tratados conforme a nossa{' '}
          <LinkEntreTextos para="politica">Política de Privacidade</LinkEntreTextos>,
          {' '}podendo o cliente solicitar cópia ou a exclusão do histórico, ressalvadas as obrigações
          legais de guarda.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-4">12. Lei Aplicável e Foro</h2>
        <p className="text-muted-foreground leading-relaxed">
          Estes Termos são regidos pelas leis da República Federativa do Brasil. Qualquer disputa
          decorrente ou relacionada a estes Termos será resolvida no foro da comarca de
          <strong> Fortaleza, Estado do Ceará</strong>, com renúncia expressa a qualquer outro foro,
          por mais privilegiado que seja.
        </p>
      </section>

      <section className="bg-muted/50 p-6 rounded-lg">
        <h2 className="text-xl font-semibold mb-4">Contato</h2>
        <p className="text-muted-foreground mb-2">
          Para questões relacionadas a estes Termos, entre em contato com a CONVOFLOW TECNOLOGIA LTDA:
        </p>
        <ul className="text-sm text-muted-foreground space-y-1">
          <li>• Email (questões jurídicas, de privacidade/LGPD e administrativas): <span className="font-medium">contato@convoflow.com.br</span></li>
        </ul>
      </section>
    </>
  );
}
