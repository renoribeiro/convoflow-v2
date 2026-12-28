import { cn } from "@/lib/utils";
import { useMotionValue, motion, useMotionTemplate } from "framer-motion";
import React from "react";

export const HeroHighlight = ({
  children,
  className,
  containerClassName,
}: {
  children: React.ReactNode;
  className?: string;
  containerClassName?: string;
}) => {
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);

  function handleMouseMove({
    currentTarget,
    clientX,
    clientY,
  }: React.MouseEvent<HTMLDivElement>) {
    if (!currentTarget) return;
    const { left, top } = currentTarget.getBoundingClientRect();

    mouseX.set(clientX - left);
    mouseY.set(clientY - top);
  }
  return (
    <div
      className={cn(
        "relative min-h-[32rem] sm:min-h-[36rem] md:min-h-[40rem] lg:min-h-[44rem] flex items-center bg-background justify-center w-full group",
        containerClassName
      )}
      onMouseMove={handleMouseMove}
    >
      <div className="absolute inset-0 bg-dot-thick-neutral-300 dark:bg-dot-thick-neutral-800 pointer-events-none" />
      <motion.div
        className="pointer-events-none bg-dot-thick-brand-primary absolute inset-0 opacity-0 transition duration-500 group-hover:opacity-100"
        style={{
          WebkitMaskImage: useMotionTemplate`
            radial-gradient(
              300px circle at ${mouseX}px ${mouseY}px,
              black 0%,
              black 40%,
              transparent 100%
            )
          `,
          maskImage: useMotionTemplate`
            radial-gradient(
              300px circle at ${mouseX}px ${mouseY}px,
              black 0%,
              black 40%,
              transparent 100%
            )
          `,
        }}
      />

      {/* w-full min-w-0: item de flex não encolhia abaixo do conteúdo e a 320 px
          passava da tela (checkup 2026-12). */}
      <div className={cn("relative z-20 w-full min-w-0", className)}>{children}</div>
    </div>
  );
};

export const Highlight = ({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) => {
  return (
    <motion.span
      initial={{
        backgroundSize: "0% 100%",
      }}
      animate={{
        backgroundSize: "100% 100%",
      }}
      transition={{
        duration: 2,
        ease: "linear",
        delay: 0.5,
      }}
      // inline-block com altura de 1,2 linha (T11): como texto corrido
      // (inline), a caixa tinha a altura da fonte inteira e cobria o topo da
      // linha de baixo do título.
      style={{
        backgroundRepeat: "no-repeat",
        backgroundPosition: "left center",
      }}
      className={cn(
        `relative inline-block px-2 py-0.5 leading-[1.2] rounded-md bg-gradient-to-r from-brand-dark to-brand-dark/85`,
        className
      )}
    >
      {children}
    </motion.span>
  );
};
