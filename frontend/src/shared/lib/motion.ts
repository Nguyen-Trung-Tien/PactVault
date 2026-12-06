import type { Transition, Variants } from 'motion/react';

export const springSnappy: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
};

export const scoreGaugeTransition: Transition = {
  duration: 0.45,
  ease: [0.22, 1, 0.36, 1],
};

export const bentoStagger: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
    },
  },
};

export const bentoItem: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: springSnappy,
  },
};

export const flawPulse: Variants = {
  idle: { boxShadow: '0 0 0 0px rgba(248, 113, 113, 0)' },
  pulse: {
    boxShadow: [
      '0 0 0 0px rgba(248, 113, 113, 0.45)',
      '0 0 0 4px rgba(248, 113, 113, 0.2)',
      '0 0 0 0px rgba(248, 113, 113, 0)',
    ],
    transition: {
      duration: 0.9,
      repeat: 1,
      ease: 'easeInOut',
    },
  },
};

export const drawerSlide: Variants = {
  hidden: { x: '-100%', opacity: 0.5 },
  visible: { x: 0, opacity: 1, transition: springSnappy },
  exit: { x: '-100%', opacity: 0, transition: { duration: 0.18 } },
};
