import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import { SPRING_SNAPPY } from '@/lib/motion';
import { cn } from '@/lib/utils';

interface AnimatedStepperProps {
  steps: { id: number; title: string }[];
  currentStep: number;
  onStepClick?: (stepIndex: number) => void;
}

export function AnimatedStepper({ steps, currentStep, onStepClick }: AnimatedStepperProps) {
  return (
    <div className="mb-6">
      <div className="flex items-center justify-between gap-2">
        {steps.map((step, idx) => {
          const isCompleted = idx < currentStep;
          const isActive = idx === currentStep;
          const canJump = Boolean(onStepClick) && idx < currentStep;

          return (
            <div key={step.id} className="flex flex-1 items-center gap-2 last:flex-none">
              <button
                type="button"
                disabled={!canJump}
                onClick={() => canJump && onStepClick?.(idx)}
                className={cn(
                  'group flex items-center gap-2 text-left transition-opacity',
                  canJump ? 'cursor-pointer' : 'cursor-default',
                )}
              >
                <span
                  className={cn(
                    'relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors',
                    isCompleted
                      ? 'border-emerald-500 bg-emerald-500 text-white'
                      : isActive
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-inset)] text-[var(--text-tertiary)]',
                  )}
                >
                  {isCompleted ? <Check className="h-3.5 w-3.5 stroke-[2.5]" /> : idx + 1}
                </span>
                <span
                  className={cn(
                    'hidden sm:inline text-xs font-medium transition-colors',
                    isActive
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)]',
                  )}
                >
                  {step.title}
                </span>
              </button>

              {idx < steps.length - 1 && (
                <div className="relative h-[2px] flex-1 overflow-hidden rounded-full bg-[var(--border-hairline)]">
                  <motion.div
                    initial={false}
                    animate={{ width: isCompleted ? '100%' : '0%' }}
                    transition={SPRING_SNAPPY}
                    className="h-full bg-emerald-500"
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs font-medium text-[var(--text-primary)] sm:hidden">
        Step {currentStep + 1} of {steps.length} · {steps[currentStep]?.title}
      </p>
    </div>
  );
}
