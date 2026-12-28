
import { HeroSection } from '@/components/landing/HeroSection';
import { FeaturesSection } from '@/components/landing/FeaturesSection';
import { PricingSection } from '@/components/landing/PricingSection';
import { FAQSection } from '@/components/landing/FAQSection';
import { CTASection } from '@/components/landing/CTASection';
import { LandingNavbar } from '@/components/landing/LandingNavbar';
import { LandingFooter } from '@/components/landing/LandingFooter';
import { ID_DO_CONTEUDO, PularParaConteudo } from '@/components/shared/PularParaConteudo';
import { MotionConfig } from 'framer-motion';

export default function LandingPage() {
  return (
    // data-pagina-inicial: com movimento reduzido, o index.css mostra tudo de
    // uma vez (as seções entravam aparecendo ao rolar e ficavam invisíveis
    // até lá).
    <MotionConfig reducedMotion="user">
    <div className="min-h-screen bg-gradient-background" data-pagina-inicial>
      <PularParaConteudo />
      <LandingNavbar />
      <main id={ID_DO_CONTEUDO} tabIndex={-1} className="outline-none">
      <HeroSection />
      <FeaturesSection />
      <PricingSection />
      {/* O bloco "Empresas que confiam no ConvoFlow" saiu em 2026-10-25
          (achado 1 do checkup, ops-privado/checkup-ux/RELATORIO_CHECKUP_UX.md):
          os seis logos eram inventados ("TechCorp", "Digital Agency"...).
          Volta só com clientes de verdade que autorizarem o nome.
          A seção de depoimentos saiu em 2026-12-25 (achados C03 e T06 do
          checkup de dezembro): nada mostrava que as quatro pessoas eram
          clientes. Volta só com autorização guardada de cada cliente; o teste
          src/components/landing/depoimentoComAutorizacao.test.tsx barra o resto. */}
      <FAQSection />
      <CTASection />
      </main>
      <LandingFooter />
    </div>
    </MotionConfig>
  );
}
