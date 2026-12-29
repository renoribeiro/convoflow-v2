import { Link } from 'react-router-dom';
import { LinkEntreTextos } from '@/components/legal/LinkEntreTextos';
import { Bot, Shield, Eye, Database, Users } from 'lucide-react';

/**
 * Política de Privacidade, versão de 29 de dezembro de 2026 (checkup 2026-12, item 4):
 * Instagram, boleto, a lista completa de quem recebe dados (seção 5), o que o
 * servidor Evolution guarda (seção 6), cadastro abandonado no Stripe e como
 * avisamos as mudanças. Anunciada em 29/12/2026 (aviso termos-2026-12-29), vale
 * desde 28/01/2027. Medido em 22/12/2026: banco do Supabase em sa-east-1; função
 * da nota na Vercel em iad1 (x-vercel-id); envio do Resend em sa-east-1 (MX de
 * send.convoflow.com.br); servidor Evolution com mensagens de 14/03/2026 em
 * diante num número conectado em 18/11/2026 (/chat/findMessages, só contagem).
 *
 * Texto publicado: NÃO EDITE. Uma mudança, por menor que seja, é uma versão nova
 * (src/lib/legal/versions.ts e docs/RUNBOOK_aviso_legal.md).
 */
export default function Politica20261229() {
  return (
    <>
      <section className="bg-primary/5 p-6 rounded-lg border">
        <div className="flex items-center mb-4">
          <Shield className="w-6 h-6 text-primary mr-3" />
          <h2 className="text-xl font-semibold mb-0">1. Informações Gerais</h2>
        </div>
        <p className="text-muted-foreground leading-relaxed">
          Esta Política de Privacidade descreve como o ConvoFlow coleta, usa, armazena e protege suas informações pessoais,
          em conformidade com a Lei Geral de Proteção de Dados (LGPD - Lei 13.709/2018) e demais legislações aplicáveis.
        </p>
        <p className="text-muted-foreground leading-relaxed mt-3">
          O ConvoFlow é uma plataforma de atendimento e automação para WhatsApp e Instagram operada por
          <strong> CONVOFLOW TECNOLOGIA LTDA</strong>, inscrita no CNPJ sob nº 68.930.380/0001-05,
          com sede na Rua Pereira Valente, nº 578, Sala 207, Meireles, Fortaleza/CE,
          CEP 60.160-250 (doravante denominada simplesmente "ConvoFlow").
        </p>
        <p className="text-muted-foreground leading-relaxed mt-3">
          O ConvoFlow atua ora como <strong>controlador</strong>, ora como <strong>operador</strong> de
          dados pessoais, conforme o tipo de dado tratado. Essa distinção é essencial para a correta
          leitura desta Política e está detalhada na seção 2 abaixo.
        </p>
        <div className="mt-4 p-4 bg-background rounded border-l-4 border-primary">
          <p className="text-sm text-muted-foreground mb-0">
            <strong>Empresa responsável pela plataforma:</strong> CONVOFLOW TECNOLOGIA LTDA (CNPJ 68.930.380/0001-05)<br />
            <strong>Encarregado de Dados (DPO):</strong> contato@convoflow.com.br<br />
            <strong>Endereço:</strong> Rua Pereira Valente, 578, Sala 207, Meireles, Fortaleza/CE, CEP 60.160-250
          </p>
        </div>
      </section>

      <section className="bg-primary/5 p-6 rounded-lg border">
        <div className="flex items-center mb-4">
          <Users className="w-6 h-6 text-primary mr-3" />
          <h2 className="text-xl font-semibold mb-0">2. Papéis no Tratamento de Dados</h2>
        </div>
        <p className="text-muted-foreground leading-relaxed mb-4">
          Nos termos do art. 5º da LGPD, o ConvoFlow assume papéis distintos conforme a natureza dos dados
          tratados. Compreender essa divisão é fundamental para saber a quem dirigir solicitações relativas
          a dados pessoais.
        </p>

        <div className="space-y-4">
          <div className="p-4 bg-background rounded border-l-4 border-primary">
            <h3 className="font-medium mb-2">ConvoFlow como Controlador</h3>
            <p className="text-muted-foreground text-sm mb-2">
              O ConvoFlow é o <strong>controlador</strong> dos dados pessoais de seus próprios usuários, as
              pessoas que contratam e operam a plataforma (proprietários, gestores e atendentes da loja
              cliente). Nessa condição, o ConvoFlow define as finalidades e os meios do tratamento de:
            </p>
            <ul className="list-disc pl-6 text-muted-foreground text-sm">
              <li>Dados de cadastro e de perfil do usuário da plataforma</li>
              <li>Dados de faturamento e da relação contratual</li>
              <li>Logs de acesso, registros de autenticação e dados técnicos de uso da plataforma</li>
              <li>Comunicações de suporte mantidas diretamente com o ConvoFlow</li>
            </ul>
          </div>

          <div className="p-4 bg-background rounded border-l-4 border-warning">
            <h3 className="font-medium mb-2">ConvoFlow como Operador</h3>
            <p className="text-muted-foreground text-sm mb-2">
              Em relação aos dados dos <strong>clientes finais</strong> (as pessoas com quem a loja cliente
              se comunica por WhatsApp ou Instagram), o ConvoFlow atua exclusivamente como <strong>operador</strong>,
              tratando os dados por conta e ordem da loja cliente e conforme as instruções desta. São dados
              tratados nessa condição:
            </p>
            <ul className="list-disc pl-6 text-muted-foreground text-sm">
              <li>Contatos: nome, número de telefone, etiquetas e campos personalizados; no Instagram, o nome e o usuário (@) do perfil</li>
              <li>Conteúdo das mensagens trocadas e mídias enviadas ou recebidas</li>
              <li>Métricas e histórico das conversas, incluindo status de entrega e leitura</li>
            </ul>
            <p className="text-muted-foreground text-sm mt-3 mb-0">
              A <strong>loja cliente é a controladora</strong> desses dados. Cabe exclusivamente a ela
              definir as finalidades do tratamento, assegurar a base legal adequada, obter e comprovar o
              consentimento (opt-in) dos destinatários, respeitar pedidos de descadastramento (opt-out) e
              responder às solicitações dos titulares. O ConvoFlow não utiliza esses dados para finalidades
              próprias, não os comercializa, não os usa em publicidade e <strong>não treina modelos de
              inteligência artificial com eles</strong>. Quando a loja cliente liga o Agente de IA, o texto
              das conversas é enviado a fornecedores de inteligência artificial só para prestar esse serviço,
              e esses fornecedores também não treinam modelos com ele. Os detalhes estão na seção 12.
            </p>
          </div>

          <div className="p-4 bg-muted/30 rounded">
            <p className="text-muted-foreground text-sm mb-0">
              <strong>A quem se dirigir:</strong> se você é cliente final de uma loja que utiliza o ConvoFlow
              e deseja exercer seus direitos sobre mensagens ou dados de contato, a solicitação deve ser
              encaminhada diretamente à loja com a qual você se comunicou, na condição de controladora.
              Recebendo tal solicitação, o ConvoFlow a encaminhará à loja responsável e prestará o apoio
              técnico necessário, sem, contudo, decidir sobre o pedido.
            </p>
          </div>
        </div>
      </section>

      <section>
        <div className="flex items-center mb-4">
          <Database className="w-6 h-6 text-primary mr-3" />
          <h2 className="text-xl font-semibold mb-0">3. Dados Coletados</h2>
        </div>

        <div className="space-y-4">
          <div>
            <h3 className="font-medium mb-2">Dados Fornecidos Diretamente:</h3>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li><strong>Cadastro:</strong> Nome, email, telefone, empresa e a versão dos Termos de Uso e desta Política que você aceitou, com a data do aceite</li>
              <li><strong>Perfil:</strong> Informações profissionais, preferências</li>
              <li>
                <strong>Dados para a nota fiscal:</strong> CPF ou CNPJ, nome ou razão social, endereço e
                email que recebe a nota, pedidos antes do pagamento. Servem para emitir a nota fiscal e
                para cumprir a regra de um teste grátis por CPF ou CNPJ: para isso guardamos um código
                calculado a partir do documento, no lugar do número, mesmo depois de a Conta ser
                encerrada. Esse código só serve para saber se o documento já teve teste.
              </li>
              <li>
                <strong>Pagamento:</strong> por cartão ou por boleto, processado pelo Stripe. Os dados do cartão
                são guardados pelo Stripe; o ConvoFlow não vê o número do cartão. O Stripe também recebe os
                dados para a nota fiscal (CPF ou CNPJ, nome ou razão social, endereço e email), que identificam
                o cliente e, no boleto, o pagador. De cada boleto, guardamos o número, o link, o PDF e o
                vencimento, para mostrar na plataforma e enviar por email.
              </li>
              <li><strong>Suporte:</strong> Histórico de conversas e solicitações</li>
            </ul>
          </div>

          <div>
            <h3 className="font-medium mb-2">Dados Coletados Automaticamente:</h3>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li><strong>Uso da Plataforma:</strong> Logs de acesso, funcionalidades utilizadas</li>
              <li><strong>Técnicos:</strong> Endereço IP, tipo de dispositivo, navegador</li>
              <li>
                <strong>Verificação contra robôs no cadastro pelo site:</strong> o formulário usa o
                Turnstile, da Cloudflare, que confere sinais do navegador e o endereço IP para saber se
                quem preenche é uma pessoa. Esses dados são tratados pela Cloudflare só para essa
                verificação, conforme a política de privacidade dela. Também guardamos, por até 1 dia,
                uma impressão do endereço IP e do email para limitar tentativas repetidas.
              </li>
              <li><strong>Performance:</strong> Métricas de uso para melhorias</li>
              <li><strong>Cookies:</strong> Preferências e dados de sessão</li>
            </ul>
          </div>

          <div>
            <h3 className="font-medium mb-2">
              Dados de Clientes Finais (WhatsApp e Instagram), tratados na condição de operador:
            </h3>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li><strong>Mensagens:</strong> Conteúdo das conversas processadas</li>
              <li><strong>Contatos:</strong> Números e perfis de destinatários; no Instagram, o identificador da conversa, o nome e o usuário (@)</li>
              <li><strong>Métricas:</strong> Status de entrega e engajamento</li>
              <li><strong>Agente de IA, quando a loja o liga:</strong> Respostas, sugestões e resumos de conversa escritos por ele (seção 12)</li>
            </ul>
            <p className="text-sm text-muted-foreground mt-2 mb-0">
              Estes dados são fornecidos e controlados pela loja cliente, conforme a seção 2. O ConvoFlow os
              trata apenas para viabilizar o serviço contratado por ela.
            </p>
          </div>
        </div>
      </section>

      <section>
        <div className="flex items-center mb-4">
          <Eye className="w-6 h-6 text-primary mr-3" />
          <h2 className="text-xl font-semibold mb-0">4. Finalidade do Tratamento</h2>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="p-4 bg-muted/30 rounded-lg">
            <h3 className="font-medium mb-2">Prestação do Serviço:</h3>
            <ul className="text-sm text-muted-foreground space-y-1">
              <li>• Autenticação e acesso</li>
              <li>• Processamento de mensagens</li>
              <li>• Geração de relatórios</li>
              <li>• Suporte técnico</li>
            </ul>
          </div>

          <div className="p-4 bg-muted/30 rounded-lg">
            <h3 className="font-medium mb-2">Melhorias e Marketing:</h3>
            <ul className="text-sm text-muted-foreground space-y-1">
              <li>• Desenvolvimento da plataforma</li>
              <li>• Análise de uso</li>
              <li>• Comunicações relevantes</li>
              <li>• Segurança e prevenção</li>
            </ul>
          </div>
        </div>
      </section>

      <section>
        <div className="flex items-center mb-4">
          <Users className="w-6 h-6 text-primary mr-3" />
          <h2 className="text-xl font-semibold mb-0">5. Compartilhamento de Dados</h2>
        </div>
        {/*
          Lista conferida no código e na infraestrutura em 22/12/2026 (checkup 2026-12,
          achado C08). Serviço novo que receba dado de cliente entra aqui, numa versão nova.
          A fonte Inter é servida pelo próprio site desde 22/12/2026
          (src/lib/legal/semTerceirosNoNavegador.test.ts): o Google Fonts não recebe nada.
        */}
        <p className="text-muted-foreground leading-relaxed mb-4">
          Para prestar o serviço, os dados passam pelos fornecedores abaixo, cada um só com o necessário para
          a sua parte. Não vendemos dados.
        </p>

        <div className="space-y-3">
          <div className="p-3 border-l-4 border-success bg-success/10">
            <strong className="text-success">Infraestrutura da plataforma:</strong>
            <ul className="list-disc pl-6 mt-1 text-muted-foreground">
              <li>
                <strong>Supabase:</strong> banco de dados, login, arquivos e funções do servidor. Recebe todos os
                dados guardados na plataforma. O banco de dados e os arquivos ficam em São Paulo.
              </li>
              <li>
                <strong>Vercel:</strong> hospeda o site, e por isso recebe o endereço IP e os dados técnicos de
                quem o acessa. Também encaminha ao nosso servidor os pedidos feitos à API
                (api.convoflow.com.br) e as respostas. E roda, nos Estados Unidos, a função que envia a nota fiscal ao Sistema
                Nacional da NFS-e, que recebe os dados da nota (ver "Nota fiscal" abaixo). E, quando a loja
                cliente liga o Agente de IA, o texto das conversas passa pelo Vercel AI Gateway, da Vercel, a
                caminho do modelo de inteligência artificial (ver "Inteligência artificial" abaixo e a seção 12).
              </li>
              <li>
                <strong>Resend:</strong> envia os emails da plataforma (convite, acesso, cobrança, boleto,
                relatórios e avisos). Recebe o endereço de quem recebe e o conteúdo de cada email. Os envios saem
                da região de São Paulo.
              </li>
              {/*
                Caixas de email do domínio, medido em 22/12/2026: os únicos MX de
                convoflow.com.br são mx-vip-01 e mx-vip-02.uni5.net; o IP do MX é do
                AS28299 (LWSA S/A, grupo dono da KingHost) e os blocos do SPF da
                KingHost (_spf.kinghost.com.br) estão dentro dos de _spf.uni5.net.
                As respostas aos emails da plataforma vão para contato@ (RESPONDER_PARA
                em _shared/aviso-legal.ts e _shared/boleto-avisos.ts).
              */}
              <li>
                <strong>KingHost:</strong> hospeda as caixas de email dos endereços @convoflow.com.br. Recebe
                as mensagens que as pessoas enviam a esses endereços, como contato@convoflow.com.br, inclusive
                as respostas aos emails da plataforma.
              </li>
              <li>
                <strong>Cloudflare (Turnstile):</strong> só no cadastro pelo site, para a verificação contra
                robôs descrita na seção 3.
              </li>
            </ul>
          </div>
          <div className="p-3 border-l-4 border-success bg-success/10">
            <strong className="text-success">Pagamento:</strong>
            <span className="text-muted-foreground"> o <strong>Stripe</strong> processa o cartão e o boleto e recebe os dados para a nota fiscal (CPF ou CNPJ, nome ou razão social, endereço e email), como descrito na seção 3.</span>
          </div>
          <div className="p-3 border-l-4 border-success bg-success/10">
            <strong className="text-success">Meta (WhatsApp e Instagram):</strong>
            <span className="text-muted-foreground"> as mensagens dos números conectados pela API oficial e das contas de Instagram passam pela Meta, como descrito na seção 6. Quando o usuário conecta um número pelo cadastro incorporado da Meta, o navegador carrega o SDK da Meta (seção 9). Nos números conectados por Evolution ou WAHA, o navegador carrega da Meta as fotos de perfil dos contatos (seção 9).</span>
          </div>
          <div className="p-3 border-l-4 border-border bg-muted">
            <strong className="text-foreground">Servidores de conexão não oficial:</strong>
            <span className="text-muted-foreground"> o servidor Evolution do ConvoFlow e, quando a loja cliente escolhe, um servidor WAHA indicado por ela recebem as mensagens dos números conectados por QR Code, como descrito na seção 6.</span>
          </div>
          <div className="p-3 border-l-4 border-border bg-muted">
            <strong className="text-foreground">Consultas públicas de endereço e de CNPJ:</strong>
            <span className="text-muted-foreground"> ao preencher os dados para a nota fiscal, o CEP digitado é consultado no ViaCEP e na BrasilAPI, e a cidade é conferida na lista de municípios do IBGE, que recebe só o estado ou o código da cidade. Com CNPJ, o número é consultado na BrasilAPI e na Minha Receita, que repassam dados públicos da Receita Federal, para conferir a cidade do cadastro na Receita, ao preencher os dados e de novo ao emitir a nota.</span>
          </div>
          <div className="p-3 border-l-4 border-border bg-muted">
            <strong className="text-foreground">Nota Fiscal:</strong>
            <span className="text-muted-foreground"> Para emitir a nota fiscal de serviço, enviamos à Receita Federal e à Prefeitura de Fortaleza, pelo Sistema Nacional da NFS-e, o CPF ou CNPJ, o nome ou razão social, o endereço e o email informados para a nota, junto com o valor e a descrição do serviço. Esse envio passa pela função da Vercel citada acima. Guardamos a nota e o seu arquivo pelo prazo exigido pela legislação fiscal (5 anos).</span>
          </div>
          <div className="p-3 border-l-4 border-border bg-muted">
            <strong className="text-foreground">Endereço para localização:</strong>
            <span className="text-muted-foreground"> Quando você digita um endereço para enviar uma localização nas Conversas, o seu navegador consulta o serviço de busca do OpenStreetMap só com esse endereço digitado, para achar o ponto no mapa. Como em qualquer acesso a um site, o OpenStreetMap também recebe o endereço IP do navegador.</span>
          </div>
          <div className="p-3 border-l-4 border-border bg-muted">
            <strong className="text-foreground">Inteligência artificial:</strong>
            <span className="text-muted-foreground"> Quando a loja cliente liga o Agente de IA, o texto das conversas passa pelo Vercel AI Gateway e é lido por um modelo do Google (Gemini) ou da Anthropic (Claude), que podem ficar fora do Brasil. Veja a seção 12.</span>
          </div>
          <div className="p-3 border-l-4 border-accent bg-accent/10">
            <strong className="text-accent">Por instrução da loja cliente:</strong>
            <span className="text-muted-foreground"> Quando a loja cliente liga o complemento "API e integrações", cria uma chave de API, cadastra um webhook ou exporta dados, entregamos os dados escolhidos por ela aos destinatários que ela escolheu (por exemplo, ferramentas de automação ou agentes de inteligência artificial). Essa entrega é instrução da loja, controladora dos dados dos clientes dela (seção 2); o tratamento feito por esses destinatários é responsabilidade da loja e deles.</span>
          </div>
          <div className="p-3 border-l-4 border-warning bg-warning/10">
            <strong className="text-warning">Obrigações Legais:</strong>
            <span className="text-muted-foreground"> Quando exigido por autoridades competentes</span>
          </div>
          <div className="p-3 border-l-4 border-info bg-info/10">
            <strong className="text-info">Transferência de Negócio:</strong>
            <span className="text-muted-foreground"> Em caso de fusão, aquisição ou venda (com notificação prévia)</span>
          </div>
        </div>

        <div className="mt-4">
          <h3 className="font-medium mb-2">Transferência internacional:</h3>
          <p className="text-muted-foreground">
            Supabase, Vercel, Resend, Cloudflare, Stripe, Meta, Google e Anthropic têm sede nos Estados Unidos.
            Além do que fica fora do Brasil por natureza (a função da nota fiscal na Vercel, os serviços da Meta e
            a inteligência artificial), essas empresas podem tratar dados fora do Brasil conforme as próprias
            políticas. A transferência é feita para executar o contrato com você e prestar o serviço contratado,
            nas hipóteses do art. 33 da LGPD.
          </p>
        </div>
      </section>

      <section className="bg-success/10 p-6 rounded-lg border border-success/30">
        <h2 className="text-xl font-semibold mb-4">6. Integração com WhatsApp, Instagram e Meta Platforms</h2>
        <p className="text-muted-foreground leading-relaxed mb-4">
          O ConvoFlow se integra à <strong>WhatsApp Business Platform</strong> (Meta Cloud API) e à infraestrutura
          da <strong>Meta Platforms, Inc.</strong> para viabilizar o envio e recebimento de mensagens em nome de
          nossos clientes. Esta seção descreve, em conformidade com as exigências da Meta e da LGPD, como esses
          dados são tratados.
        </p>

        <div className="space-y-4">
          <div>
            <h3 className="font-medium mb-2">Dados transmitidos à Meta:</h3>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li>Números de telefone de remetentes e destinatários (formato E.164)</li>
              <li>Conteúdo das mensagens enviadas (texto, mídia, templates, mensagens interativas)</li>
              <li>Metadados técnicos: timestamps, identificadores de mensagem (wamid), status de entrega</li>
              <li>Identificadores da conta WhatsApp Business (Phone Number ID e WABA ID)</li>
            </ul>
          </div>

          {/*
            Instagram: instagram-connect (acesso guardado no cofre, migração 20260924000001),
            instagram-token-renewal (renova todo dia), instagram-webhook (só texto),
            instagram-send-message e instagram-contact-profile (fields=name,username).
          */}
          <div>
            <h3 className="font-medium mb-2">Instagram:</h3>
            <p className="text-muted-foreground">
              Quando a loja cliente conecta uma conta profissional do Instagram, o ConvoFlow usa a API do
              Instagram da Meta para receber as mensagens diretas de texto da conta, enviar as respostas escritas
              pela equipe e buscar o nome e o usuário (@) do perfil de quem escreveu. Fotos, vídeos, áudios e
              outros anexos não são trazidos para a plataforma. O acesso à conta fica guardado cifrado e é
              renovado automaticamente enquanto a conta estiver conectada. Os dados transmitidos à Meta, as
              finalidades, a retenção e a transferência internacional seguem o que esta seção diz para o
              WhatsApp.
            </p>
          </div>

          <div>
            <h3 className="font-medium mb-2">Finalidades:</h3>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li>Roteamento e entrega de mensagens entre cliente e destinatário final</li>
              <li>Confirmação de leitura, entrega e métricas de engajamento</li>
              <li>Cumprimento das políticas da Meta sobre janelas de atendimento de 24 horas e uso de templates</li>
              <li>Prevenção a fraudes, spam e abuso da plataforma WhatsApp</li>
            </ul>
          </div>

          <div>
            <h3 className="font-medium mb-2">Bases legais e responsabilidades:</h3>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li>
                <strong>Execução de contrato</strong> com o cliente que contratou o ConvoFlow e
                <strong> consentimento</strong> dos destinatários finais (opt-in), conforme exigido pela
                WhatsApp Business Policy. A base legal do tratamento dos dados dos destinatários é definida
                e assegurada pela loja cliente, na condição de controladora (seção 2).
              </li>
              <li>
                A Meta atua como <strong>operadora</strong> dos dados de mensageria conforme seus próprios termos e
                política de privacidade, disponíveis em{' '}
                <a href="https://www.whatsapp.com/legal/business-policy" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                  whatsapp.com/legal/business-policy
                </a>{' '}
                e{' '}
                <a href="https://www.facebook.com/privacy/policy" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                  facebook.com/privacy/policy
                </a>.
              </li>
              <li>
                O cliente do ConvoFlow é responsável por obter o consentimento prévio e expresso dos
                destinatários antes de iniciar qualquer comunicação por WhatsApp e por respeitar pedidos de
                descadastramento (opt-out).
              </li>
            </ul>
          </div>

          {/*
            NOTA (retenção): não existe expurgo automático. Não há cron, job
            agendado nem configuração de retenção por Conta em nenhum ponto do
            produto — as mensagens e mídias ficam armazenadas enquanto a Conta
            existir. Por isso o texto abaixo NÃO promete prazo de eliminação
            automática: a exclusão é feita mediante solicitação, o que hoje é
            um procedimento manual e atendível.
            Se um dia for implementado expurgo automático, este texto e o da
            seção 7 podem voltar a declarar um prazo — mas só depois disso.
          */}
          <div>
            <h3 className="font-medium mb-2">Retenção e exclusão:</h3>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li>O conteúdo das mensagens e as mídias correspondentes são armazenados em nossa infraestrutura enquanto a Conta da loja cliente permanecer ativa, por serem parte do histórico de atendimento que constitui o próprio objeto do serviço contratado.</li>
              <li>Encerrada a Conta, os dados são mantidos pelos prazos legais aplicáveis e eliminados mediante solicitação da loja cliente, ressalvadas as hipóteses de guarda obrigatória previstas em lei.</li>
              <li>O wamid e os metadados de status seguem o mesmo tratamento, para fins de auditoria e suporte.</li>
              {/* Um contato com mensagens não pode ser apagado pela tela: messages.contact_id não tem
                  ON DELETE CASCADE e o banco recusa (23503). Prova de 28/12/2026, com ROLLBACK. */}
              <li>A loja cliente pode apagar, na tela Contatos, um contato que ainda não tem mensagens. Os demais pedidos de exclusão (contatos com mensagens, conversas específicas ou todo o histórico) são atendidos pelo email contato@convoflow.com.br.</li>
              <li>A Meta mantém os dados conforme seus próprios prazos, descritos na política de privacidade da Meta; a exclusão junto à Meta deve ser solicitada diretamente a ela.</li>
            </ul>
            <p className="text-muted-foreground mt-3">
              O passo a passo para pedir a exclusão está em{' '}
              <Link to="/exclusao-de-dados" className="text-primary underline">Instruções para Exclusão de Dados</Link>.
            </p>
          </div>

          <div>
            <h3 className="font-medium mb-2">Transferência internacional:</h3>
            <p className="text-muted-foreground">
              Por se tratar de empresa sediada nos Estados Unidos, a Meta processa parte dos dados em servidores
              fora do Brasil. A transferência é amparada pelas hipóteses do art. 33 da LGPD,
              em especial pela execução de contrato e pelo consentimento específico do titular ao utilizar o
              WhatsApp.
            </p>
            <p className="text-muted-foreground mt-2">
              Quando a loja cliente envia dados, pela API ou por webhooks, a serviços hospedados fora do
              Brasil, a transferência internacional é feita por ela, como controladora, e cabe a ela observar
              a regulamentação aplicável.
            </p>
          </div>

          {/*
            Conexões não oficiais (26/10/2026). Conferido no código e na
            infraestrutura: o Evolution dos clientes é o servidor do secret
            EVOLUTION_API_URL das edge functions (evolution-provision cria a
            instância lá); o WAHA não tem servidor da plataforma, a loja
            informa o endereço do dela (connection_config). O endereço do
            servidor não entra aqui: a cópia pública recusa publicá-lo
            (CONTEUDO_PROIBIDO em scripts/copia-publica/regras.mjs).
          */}
          <div>
            <h3 className="font-medium mb-2">Conexões não oficiais (Evolution ou WAHA):</h3>
            <p className="text-muted-foreground mb-2">
              Quando a loja cliente conecta um número por uma conexão não oficial, as mensagens desse número
              não passam pela API oficial da Meta. Elas passam pela sessão do WhatsApp Web do número (a mesma
              infraestrutura do WhatsApp usada pelo aplicativo do celular) e por um servidor de conexão:
            </p>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li>
                <strong>Evolution:</strong> o servidor Evolution que o ConvoFlow disponibiliza aos clientes. É
                nele que o ConvoFlow cria a conexão de cada número.
              </li>
              <li>
                <strong>WAHA:</strong> um servidor WAHA indicado pela própria loja cliente, dela ou de quem ela
                contratar. O ConvoFlow não opera esse servidor, e o tratamento feito nele é responsabilidade da
                loja e de quem o hospeda.
              </li>
            </ul>
            <p className="text-muted-foreground mt-2">
              Esses servidores recebem os números de telefone, o conteúdo das mensagens e das mídias e os dados
              de entrega e leitura, para levar as mensagens entre o WhatsApp e o ConvoFlow.
            </p>
            {/*
              C10, medido em 22/12/2026: o servidor Evolution guardava 14.976 mensagens de um
              número, de 14/03/2026 em diante, e o número foi conectado ao ConvoFlow em
              18/11/2026. Exclusão: delete-whatsapp-instance recusa número com histórico
              (has_history) e, sem histórico, pede DELETE /instance/delete
              (_shared/instance-delete-cleanup.ts). Não confirmado: onde o servidor está hospedado.
            */}
            <p className="text-muted-foreground mt-2">
              <strong>O servidor Evolution do ConvoFlow guarda uma cópia das mensagens</strong> de cada número
              conectado nele, inclusive do histórico que o WhatsApp do celular envia ao conectar, que pode ser
              anterior à conexão com o ConvoFlow. Essa cópia não tem prazo automático de exclusão: fica enquanto
              o número existir no servidor. Quando um número sem histórico no ConvoFlow é excluído na plataforma,
              pedimos ao servidor que apague o número e o que está guardado com ele. Um número que já tem
              conversas, contatos ou campanhas no ConvoFlow não pode ser excluído pela plataforma, só
              desconectado; para apagar essa cópia, a loja cliente pede pelo email contato@convoflow.com.br.
              O que um servidor WAHA guarda depende de quem o opera.
            </p>
            <p className="text-muted-foreground mt-2">
              Essas conexões não são aprovadas pela Meta e seguem os riscos descritos no item 6.6 dos{' '}
              <LinkEntreTextos para="termos">Termos de Uso</LinkEntreTextos>: o WhatsApp
              pode desconectar a sessão ou bloquear o número a qualquer momento.
            </p>
          </div>
        </div>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-4">7. Armazenamento e Segurança</h2>
        <div className="space-y-4">
          {/*
            NOTA (retenção): não existe expurgo automático de mensagens, mídias
            ou logs. Ver a nota equivalente na seção 6. Os prazos abaixo que
            mencionam anos decorrem de obrigação legal (fiscal/contratual) e não
            dependem de rotina nossa; os demais itens não declaram prazo de
            eliminação automática justamente porque ela não existe.
            Exceção desde a API (2026-10): o registro de uso da API
            (public.api_registro) é apagado com 6 meses pelo cron
            api-limpeza-diaria (migração 20261024000002).
          */}
          <div>
            <h3 className="font-medium mb-2">Período de Retenção:</h3>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li><strong>Dados de conta:</strong> Durante a vigência do contrato + 5 anos</li>
              <li>
                <strong>Cadastro feito pelo site:</strong> o de quem virou cliente fica enquanto a Conta
                existir, porque registra o aceite dos Termos; o cadastro que não virou Conta (convite não
                aceito, desistência, email que não saiu) é apagado automaticamente em até 90 dias
              </li>
              <li>
                <strong>Contratação que não terminou:</strong> quando a contratação começa, criamos o cadastro de
                cliente no Stripe, com o nome, o email e, quando informados, o endereço e o CPF ou CNPJ. Esse
                cadastro fica no Stripe mesmo que a contratação não termine; você pode pedir a exclusão pelo
                email contato@convoflow.com.br
              </li>
              <li><strong>Falhas de envio de email de login:</strong> 90 dias, apagadas automaticamente</li>
              <li><strong>Dados de mensagens e mídias:</strong> Enquanto a Conta estiver ativa; após o encerramento, eliminados mediante solicitação. A cópia no servidor Evolution segue a seção 6</li>
              <li><strong>Agente de IA:</strong> o que a loja ensinou e o jeito de falar aprovado ficam até a loja apagar; respostas, sugestões e resumos seguem o prazo das mensagens; o prazo dos fornecedores está na seção 12</li>
              <li><strong>Logs de acesso:</strong> 6 meses para segurança</li>
              <li><strong>Registro de uso da API</strong> (quem pediu o quê, quando, de qual endereço IP): 6 meses, apagado automaticamente depois disso</li>
              {/* Promessa mantida. Hoje apagar a Conta apaga boletos, boleto_recusas e
                  tenant_billing_details em cascata (notas_fiscais e billing_charges recusam).
                  O procedimento de exclusão de Conta tem de guardar esses registros antes:
                  docs/RUNBOOK_aviso_legal.md, "Exclusão de Conta". */}
              <li><strong>Dados financeiros:</strong> Conforme legislação fiscal (5-10 anos), inclusive os dados de cada boleto</li>
            </ul>
          </div>

          <div>
            <h3 className="font-medium mb-2">Medidas de Segurança:</h3>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li>Criptografia em trânsito e em repouso</li>
              <li>Controle de acesso baseado em funções</li>
              <li>Monitoramento contínuo de segurança</li>
              <li>Backups seguros e redundantes</li>
              <li>Auditoria regular de sistemas</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="bg-primary/5 p-6 rounded-lg border">
        <h2 className="text-xl font-semibold mb-4">8. Seus Direitos (LGPD)</h2>
        <p className="text-muted-foreground mb-4">
          Como titular de dados pessoais, você possui os seguintes direitos:
        </p>

        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <ul className="space-y-2 text-sm">
              <li className="flex items-start">
                <span className="w-2 h-2 bg-primary rounded-full mt-2 mr-3 flex-shrink-0"></span>
                <span><strong>Confirmação:</strong> Saber se tratamos seus dados</span>
              </li>
              <li className="flex items-start">
                <span className="w-2 h-2 bg-primary rounded-full mt-2 mr-3 flex-shrink-0"></span>
                <span><strong>Acesso:</strong> Obter cópia dos seus dados</span>
              </li>
              <li className="flex items-start">
                <span className="w-2 h-2 bg-primary rounded-full mt-2 mr-3 flex-shrink-0"></span>
                <span><strong>Correção:</strong> Corrigir dados incompletos ou incorretos</span>
              </li>
              <li className="flex items-start">
                <span className="w-2 h-2 bg-primary rounded-full mt-2 mr-3 flex-shrink-0"></span>
                <span><strong>Eliminação:</strong> Excluir dados desnecessários</span>
              </li>
            </ul>
          </div>
          <div>
            <ul className="space-y-2 text-sm">
              <li className="flex items-start">
                <span className="w-2 h-2 bg-primary rounded-full mt-2 mr-3 flex-shrink-0"></span>
                <span><strong>Portabilidade:</strong> Receber dados em formato estruturado</span>
              </li>
              <li className="flex items-start">
                <span className="w-2 h-2 bg-primary rounded-full mt-2 mr-3 flex-shrink-0"></span>
                <span><strong>Oposição:</strong> Opor-se ao tratamento</span>
              </li>
              <li className="flex items-start">
                <span className="w-2 h-2 bg-primary rounded-full mt-2 mr-3 flex-shrink-0"></span>
                <span><strong>Informação:</strong> Conhecer entidades com quem compartilhamos</span>
              </li>
              <li className="flex items-start">
                <span className="w-2 h-2 bg-primary rounded-full mt-2 mr-3 flex-shrink-0"></span>
                <span><strong>Revogação:</strong> Retirar consentimento a qualquer momento</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-4 p-4 bg-background rounded border space-y-3">
          <p className="text-sm text-muted-foreground mb-0">
            <strong>Como exercer seus direitos:</strong> Entre em contato através do email
            contato@convoflow.com.br. Confirmamos o recebimento em até 5 (cinco) dias úteis e respondemos em até
            15 (quinze) dias corridos, contados da confirmação da sua identidade. O atendimento às
            solicitações é feito por esse canal. A loja cliente também pode exportar os dados dos
            clientes dela pela própria plataforma (exportação de contatos, webhooks e, com o complemento
            contratado, a API). A loja também pode apagar, na tela Contatos, um contato que ainda não tem
            mensagens; os demais pedidos de exclusão são atendidos por esse email.
          </p>
          <p className="text-sm text-muted-foreground mb-0">
            <strong>Se você é cliente final de uma loja:</strong> os direitos acima devem ser exercidos
            perante a loja com a qual você se comunicou, que é a controladora desses dados (seção 2).
            Solicitações recebidas por nós serão encaminhadas a ela, à qual cabe a decisão sobre o pedido.
          </p>
        </div>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-4">9. Cookies e Tecnologias Similares</h2>
        {/*
          NÃO ALTERAR SEM VERIFICAR O CÓDIGO.
          Esta seção descreve exatamente o que a aplicação grava hoje no navegador:
            - localStorage 'convoflow-auth' — sessão do Supabase (essencial)
            - localStorage 'convoflow-sessoes-registradas' — até 20 session_id já contados (loginTracking)
            - cookie 'sidebar:state' (7 dias) — estado da barra lateral (preferência)
            - localStorage 'theme' (next-themes) — tema escolhido
            - localStorage 'convoflow-active-tenant' — Conta ativa
            - localStorage 'convoflow:conversations-channel', 'convoflow:conversations-group-by-attendance',
              'convoflow:conversations-collapsed-groups', 'convoflow:contact-panel-open' — Conversas
            Fotos de perfil (Evolution/WAHA): <img> de pps.whatsapp.net, sem referrerPolicy próprio;
            vale o Referrer-Policy do site (strict-origin-when-cross-origin): só a origem vai junto.
            Cache do PWA (supabase-cache em vite.config.ts): NetworkFirst sem networkTimeoutSeconds
              (a cópia só é usada quando a rede falha), REST e Storage do Supabase, até 100 respostas,
              maxAgeSeconds 24 h; o Workbox apaga a cópia vencida na próxima vez que o cache é usado.
              Mudou a regra? Esta frase e terceiraVersao.test.tsx mudam juntas (numa versão nova).
          NÃO existe Google Analytics, Meta Pixel, Hotjar ou similar em index.html
          nem no bundle. Se algum rastreador for adicionado — inclusive ativando o
          Rewardful via VITE_REWARDFUL_API_KEY, que injeta r.wdfl.co/rw.js e grava
          cookie de indicação — esta seção passa a estar incorreta e um banner de
          consentimento passa a ser exigível. Atualize os dois juntos.
        */}
        <p className="text-muted-foreground leading-relaxed">
          O ConvoFlow utiliza <strong>apenas cookies e armazenamento local estritamente necessários</strong>
          {' '}ao funcionamento da plataforma. Não utilizamos cookies de publicidade, de rastreamento
          comportamental ou de análise de audiência por terceiros.
        </p>

        <div className="mt-4 space-y-3">
          <div>
            <h3 className="font-medium mb-2">Necessários à autenticação:</h3>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li>
                Token de sessão armazenado localmente no navegador, sob a chave
                {' '}<code className="text-xs">convoflow-auth</code>, indispensável para manter você
                autenticado. Sem ele, não é possível acessar a plataforma.
              </li>
              <li>
                Os códigos das últimas entradas já registradas neste navegador (até 20), para não contar a
                mesma entrada duas vezes no histórico de acessos.
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-medium mb-2">Preferências de interface:</h3>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li>Estado da barra lateral (recolhida ou expandida), com validade de 7 dias.</li>
              <li>Tema escolhido: claro, escuro ou o do sistema.</li>
              <li>Conta ativa selecionada.</li>
              <li>
                Nas Conversas: o canal aberto (WhatsApp ou Instagram), o agrupamento por atendimento, os grupos
                recolhidos e o painel do contato aberto ou fechado.
              </li>
            </ul>
            <p className="text-sm text-muted-foreground mt-2 mb-0">
              São gravados exclusivamente no seu navegador, em decorrência de ações suas na interface, e
              não são transmitidos a terceiros.
            </p>
          </div>

          <div>
            <h3 className="font-medium mb-2">Cópias guardadas pelo navegador:</h3>
            <p className="text-muted-foreground mb-0">
              Para mostrar os dados mesmo quando a conexão falha, o navegador guarda cópias das últimas
              respostas do nosso servidor, que podem incluir dados de contatos e de conversas. Cada cópia
              é usada por até 24 horas e é apagada na próxima vez que você abre o sistema depois desse prazo.
            </p>
          </div>

          <div>
            <h3 className="font-medium mb-2">Componentes de terceiros:</h3>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li>
                O SDK da Meta (<code className="text-xs">connect.facebook.net</code>) é carregado
                somente dentro da área autenticada e apenas quando o usuário opta por conectar um número
                de WhatsApp pelo cadastro incorporado da Meta. Nessa hipótese, a Meta poderá gravar seus
                próprios cookies, conforme a política de privacidade dela.
              </li>
              <li>
                O Turnstile, da Cloudflare (<code className="text-xs">challenges.cloudflare.com</code>), é
                carregado somente na página de cadastro, para a verificação contra robôs descrita na seção 3.
              </li>
              <li>
                Nos números conectados por Evolution ou WAHA, o navegador carrega a foto de perfil de cada
                contato direto dos servidores da Meta (<code className="text-xs">pps.whatsapp.net</code>).
                Como em qualquer acesso a um site, a Meta recebe dados técnicos, como o endereço IP, o tipo
                de navegador e o endereço do site do ConvoFlow, sem a página aberta.
              </li>
              <li>
                As fontes de letra são servidas pelo próprio site do ConvoFlow: o navegador não as busca em
                serviço de terceiros.
              </li>
            </ul>
          </div>
        </div>

        <p className="text-muted-foreground leading-relaxed mt-4">
          Por se limitarem ao estritamente necessário e às preferências decorrentes de ação do próprio
          usuário, esses registros dispensam banner de consentimento, nos termos do Guia Orientativo da
          ANPD sobre cookies. Você pode, ainda assim, bloqueá-los ou removê-los nas configurações do seu
          navegador, ciente de que isso impedirá a autenticação na plataforma. Caso venhamos a adotar
          cookies não essenciais, solicitaremos seu consentimento previamente e atualizaremos esta seção.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-4">10. Alterações na Política</h2>
        <p className="text-muted-foreground leading-relaxed">
          Esta política pode ser atualizada periodicamente. As mudanças são avisadas com 30 (trinta) dias de
          antecedência, por email ao Gerente de cada Conta e por um aviso no alto da plataforma para os
          usuários da Conta. Desde o aviso, a versão nova fica publicada nesta página, com a data em que passa
          a valer. Recomendamos revisar esta política regularmente.
        </p>
      </section>

      <section>
        <h2 className="text-xl font-semibold mb-4">11. Base Legal para Tratamento</h2>
        <p className="text-muted-foreground mb-3">
          As bases legais abaixo aplicam-se ao tratamento em que o ConvoFlow atua como controlador,
          conforme a seção 2:
        </p>
        <div className="space-y-2 text-muted-foreground">
          <p><strong>Execução de contrato:</strong> Prestação dos serviços contratados</p>
          <p><strong>Interesse legítimo:</strong> Melhorias, segurança e prevenção à fraude</p>
          <p><strong>Consentimento:</strong> Marketing e comunicações opcionais</p>
          <p><strong>Cumprimento legal:</strong> Obrigações fiscais e regulatórias</p>
        </div>
        <p className="text-muted-foreground mt-3">
          Quanto aos dados de clientes finais, tratados na condição de operador, a definição e a
          comprovação da base legal competem à loja cliente, na qualidade de controladora.
        </p>
      </section>

      {/*
        Seção 12 (10/12/2026). NÃO ALTERAR SEM VERIFICAR O CÓDIGO E OS FORNECEDORES. O que a
        sustenta:
          - supabase/functions/_shared/ia/provedores/gateway.ts: todo pedido leva
            zeroDataRetention: true. Tirou isso, o item "Por quanto tempo" deixa de ser verdade;
          - o mesmo arquivo: todo pedido leva também disallowPromptTraining: true (desde
            27/12/2026, ramo feat/agente-ia-ajustes). É ele que sustenta "Ninguém treina modelos
            com as conversas" sem depender de crédito pago: o Gateway só manda o pedido a
            fornecedor que não treina, e falha se não houver nenhum. Por padrão o Gateway NÃO
            filtra: sem esse campo no ar, a frase não pode ir ao ar;
          - _shared/ia/chamar-ia.ts (montarPedido): o pedido não leva nome nem telefone do
            cadastro, e só texto;
          - _shared/ia/anonimizar.ts e o CHECK agentes_ia_estudos_so_o_aprovado: o estudo;
          - _shared/ia/site.ts: a leitura do site;
          - src/lib/agentesIa/modelos.ts: modelo de outro fornecedor exige mudar esta seção.
        As fontes oficiais, com a data da leitura, estão em docs/RUNBOOK_agentes_ia.md.
      */}
      <section className="bg-primary/5 p-6 rounded-lg border">
        <div className="flex items-center mb-4">
          <Bot className="w-6 h-6 text-primary mr-3" />
          <h2 className="text-xl font-semibold mb-0">12. Agentes de IA</h2>
        </div>
        <p className="text-muted-foreground leading-relaxed mb-4">
          O Agente de IA é um assistente virtual que responde os clientes finais no WhatsApp ou sugere respostas
          para a equipe. Esta seção só vale para as lojas que ligam o agente. A loja é a controladora dos
          dados, e o ConvoFlow trata esses dados por instrução dela (seção 2).
        </p>

        <div className="space-y-4">
          <div>
            <h3 className="font-medium mb-2">O que é enviado à inteligência artificial:</h3>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li>O texto das mensagens mais recentes da conversa, o nome da loja e o que a loja ensinou ao agente.</li>
              <li>
                O nome e o telefone que estão no cadastro do contato não são enviados. Se a pessoa escrever
                dados pessoais na mensagem, eles vão junto com o texto.
              </li>
              <li>Áudios, fotos e arquivos enviados pelo cliente final não são enviados.</li>
            </ul>
          </div>

          <div>
            <h3 className="font-medium mb-2">Quem recebe:</h3>
            <p className="text-muted-foreground">
              O texto sai do ConvoFlow pelo <strong>Vercel AI Gateway</strong>, da Vercel, e chega a um modelo do{' '}
              <strong>Google (Gemini)</strong> ou da <strong>Anthropic (Claude)</strong>. Os modelos da Anthropic
              podem funcionar em servidores dela, da Amazon ou do Google. As regras de cada empresa estão na{' '}
              <a href="https://vercel.com/docs/ai-gateway/security-and-compliance/zdr" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                página da Vercel
              </a>, na{' '}
              <a href="https://docs.cloud.google.com/vertex-ai/generative-ai/docs/vertex-ai-zero-data-retention" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                página do Google
              </a>{' '}
              e nos{' '}
              <a href="https://www.anthropic.com/legal/commercial-terms" target="_blank" rel="noopener noreferrer" className="text-primary underline">
                termos da Anthropic
              </a>.
            </p>
          </div>

          <div>
            <h3 className="font-medium mb-2">Transferência internacional:</h3>
            <p className="text-muted-foreground">
              Essas empresas têm sede nos Estados Unidos e podem tratar o texto lá e em outros países, fora do
              Brasil. Ao ligar o agente, a loja cliente instrui essa transferência, como controladora, e cabe a ela
              informar os clientes dela e observar o art. 33 da LGPD.
            </p>
          </div>

          <div>
            <h3 className="font-medium mb-2">Por quanto tempo os fornecedores guardam:</h3>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li>
                Em cada pedido, o ConvoFlow exige que o texto só passe por fornecedores que têm com a Vercel um
                acordo de não guardar o conteúdo depois de responder.
              </li>
              <li>
                A Vercel apaga o conteúdo assim que o pedido termina e guarda só dados técnicos, como o modelo
                usado, a quantidade de texto e o custo.
              </li>
              <li>
                Pode haver uma cópia temporária, de até 24 horas, para acelerar as respostas. As regras dos
                fornecedores também permitem guardar por mais tempo o que a lei exigir ou o que indicar mau uso
                da inteligência artificial.
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-medium mb-2">Ninguém treina modelos com as conversas:</h3>
            <p className="text-muted-foreground">
              O ConvoFlow não treina modelos de inteligência artificial. Pelas regras publicadas por eles, a
              Vercel, o Google e a Anthropic também não usam o conteúdo enviado para treinar os modelos deles.
            </p>
          </div>

          <div>
            <h3 className="font-medium mb-2">Estudo das conversas de um atendente:</h3>
            <p className="text-muted-foreground mb-2">
              A loja pode pedir que o agente aprenda o jeito de falar de alguém da equipe, depois de avisar essa
              pessoa. O sistema lê as conversas dela naquela loja, de até 6 meses, e a inteligência artificial
              escreve um guia do jeito de falar e exemplos de respostas.
            </p>
            <ul className="list-disc pl-6 text-muted-foreground">
              <li>
                Antes de o texto sair do ConvoFlow, o sistema tira nomes, telefones, emails, CPF, CNPJ, endereços e
                valores. Essa retirada é automática e pode deixar passar algum dado, por isso o resultado é limpo
                de novo e revisado pela loja.
              </li>
              <li>
                <strong>Só o resultado aprovado pela loja fica gravado</strong>, junto com o registro de quem
                confirmou o aviso, de qual pessoa e de qual período. O estudo não faz outra cópia das conversas.
              </li>
            </ul>
          </div>

          <div>
            <h3 className="font-medium mb-2">Leitura do site da loja:</h3>
            <p className="text-muted-foreground">
              Se a loja pedir, o ConvoFlow lê as páginas públicas do site que ela informar, e só desse site,
              respeitando o que o site não permite ler. O texto lido fica guardado com o agente e é usado nas
              respostas, como o resto do que a loja ensinou.
            </p>
          </div>

          <div>
            <h3 className="font-medium mb-2">Para quem conversa com o agente:</h3>
            <p className="text-muted-foreground">
              O agente se apresenta como assistente virtual da loja, e você pode pedir para falar com uma pessoa da
              equipe. Para exercer seus direitos sobre a conversa, procure a loja, como explica a seção 8.
            </p>
          </div>
        </div>
      </section>

      <section className="bg-muted/50 p-6 rounded-lg">
        <h2 className="text-xl font-semibold mb-4">Contato e Ouvidoria</h2>
        <div className="grid md:grid-cols-2 gap-4 text-sm">
          <div>
            <p><strong>Encarregado de Dados (DPO):</strong></p>
            <p>contato@convoflow.com.br</p>
            <p>CONVOFLOW TECNOLOGIA LTDA</p>
            <p>Rua Pereira Valente, 578, Sala 207</p>
            <p>Meireles, Fortaleza/CE, CEP 60.160-250</p>
          </div>
          <div>
            <p><strong>Autoridade Nacional (ANPD):</strong></p>
            <p>Se não ficar satisfeito com nossa resposta, você pode contatar a ANPD</p>
            <p>www.gov.br/anpd</p>
          </div>
        </div>
      </section>
    </>
  );
}
