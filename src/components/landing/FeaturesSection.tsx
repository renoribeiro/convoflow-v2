
import { motion } from 'framer-motion';
import { 
  MessageSquare, 
  Bot, 
  BarChart3, 
  Users, 
  Zap, 
  Shield,
  Clock,
  Target,
  Smartphone
} from 'lucide-react';

export const FeaturesSection = () => {
  const features = [
    {
      icon: Bot,
      title: 'Chatbots Inteligentes',
      description: 'Crie chatbots personalizados que respondem sozinhos e separam os contatos com interesse, 24 horas por dia.',
      color: 'bg-chart-2/20'
    },
    {
      icon: MessageSquare,
      title: 'Multi-atendimento',
      description: 'Gerencie múltiplas conversas simultaneamente com interface intuitiva e organizada.',
      color: 'bg-primary/30'
    },
    {
      icon: BarChart3,
      title: 'Relatórios completos',
      description: 'Relatórios detalhados sobre performance, conversões e métricas de engajamento.',
      color: 'bg-chart-6/25'
    },
    {
      icon: Users,
      title: 'Gestão de Equipe',
      description: 'Organize sua equipe, distribua conversas e monitore performance individual.',
      color: 'bg-chart-4/20'
    },
    {
      icon: Zap,
      title: 'Automação completa',
      description: 'Automações que recebem cada contato novo, mostram quem tem interesse e mandam a mensagem certa na hora certa.',
      color: 'bg-chart-7/25'
    },
    {
      icon: Shield,
      title: 'Segurança Avançada',
      // Conferido em 2026-12-25: banco do Supabase em sa-east-1 (São Paulo),
      // HTTPS obrigatório (redirecionamento 308 e HSTS no site), papéis em
      // TELAS/DEFAULT_CAPABILITIES e RLS. Não diga "dados no Brasil": a nota
      // fiscal, a IA e outros fornecedores ficam fora (FAQ "Meus dados ficam
      // seguros?"). "Conformidade com a LGPD" saiu: a Política em vigor ainda
      // tem lacunas abertas (achados C02 e C08 do checkup de dezembro).
      description: 'Criptografia em trânsito e em repouso, banco de dados em São Paulo e controle de acesso por cargo.',
      color: 'bg-chart-8/20'
    },
    {
      icon: Clock,
      title: 'Respostas Instantâneas',
      // Não há templates prontos no sistema: a tela Templates lista os da
      // conta da Meta, criados no WhatsApp Manager.
      description: 'Respostas rápidas salvas e templates aprovados pela Meta para agilizar o atendimento.',
      color: 'bg-chart-2/20'
    },
    {
      icon: Target,
      title: 'Segmentação Inteligente',
      // Os filtros de Contatos e o público das campanhas são estes; não há
      // filtro por comportamento nem por histórico de conversa.
      description: 'Organize contatos por etiquetas, etapa do funil e fonte de origem.',
      color: 'bg-chart-6/25'
    },
    {
      icon: Smartphone,
      title: 'Multi-dispositivos',
      description: 'Acesse de qualquer lugar: desktop, tablet ou smartphone com sincronização.',
      color: 'bg-chart-1/20'
    }
  ];

  return (
    <section id="features" className="py-12 sm:py-16 md:py-20 bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          viewport={{ once: true }}
          className="text-center mb-12 sm:mb-16"
        >
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-foreground mb-4 px-4 sm:px-0">
            Tudo que você precisa para{' '}
            <span className="text-brand-dark dark:text-[hsl(var(--brand-primary))]">dominar o WhatsApp</span>
          </h2>
          <p className="text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto px-4 sm:px-0">
            Recursos avançados desenvolvidos especificamente para maximizar 
            seus resultados no WhatsApp Business
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
          {features.map((feature, index) => (
            <motion.div
              key={feature.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: index * 0.1 }}
              viewport={{ once: true }}
              className="group p-6 rounded-xl border border-border hover:border-brand-primary/50 transition-all duration-300 hover:shadow-lg bg-card"
            >
              <div className={`w-12 h-12 rounded-lg ${feature.color} flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-300`}>
                <feature.icon className="w-6 h-6 text-foreground" />
              </div>
              
              <h3 className="text-xl font-semibold text-foreground mb-3 group-hover:text-brand-primary transition-colors">
                {feature.title}
              </h3>
              
              <p className="text-muted-foreground leading-relaxed">
                {feature.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};
