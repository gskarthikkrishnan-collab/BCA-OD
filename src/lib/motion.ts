import type { Transition, Variants } from 'motion/react';

export const SPRING_SNAPPY: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 32,
  mass: 0.8,
};

export const SPRING_GENTLE: Transition = {
  type: 'spring',
  stiffness: 280,
  damping: 28,
  mass: 0.9,
};

export const SPRING_MORPH: Transition = {
  type: 'spring',
  stiffness: 340,
  damping: 30,
};

/**
 * Reference 1 inspired viscous liquid-glass spring for gliding lens & blooming menus
 */
export const SPRING_LIQUID: Transition = {
  type: 'spring',
  stiffness: 320,
  damping: 24,
  mass: 0.78,
};

export const EASE_REFINED: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const TRANSITION_FAST: Transition = {
  duration: 0.22,
  ease: EASE_REFINED,
};

export const TRANSITION_MEDIUM: Transition = {
  duration: 0.32,
  ease: EASE_REFINED,
};

export const pageVariants: Variants = {
  initial: { opacity: 0, y: 10 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: EASE_REFINED },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: 0.18, ease: EASE_REFINED },
  },
};

export const staggerContainer: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.045,
      delayChildren: 0.02,
    },
  },
};

export const staggerItem: Variants = {
  hidden: { opacity: 0, y: 8 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.24, ease: EASE_REFINED },
  },
};
