/** Numbered step indicator (3-step listing form, onboarding). */
import { Check } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

export interface Step {
  id: string;
  label: string;
  done?: boolean;
}

export function Stepper({
  steps,
  current,
  onSelect,
}: {
  steps: readonly Step[];
  current: string;
  onSelect?: (id: string) => void;
}) {
  const currentIndex = steps.findIndex((step) => step.id === current);
  return (
    <ol
      className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:flex-wrap sm:gap-2"
      aria-label="Progress"
    >
      {steps.map((step, index) => {
        const active = step.id === current;
        const done = step.done ?? index < currentIndex;
        const content = (
          <>
            <span
              className={cn(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold transition-colors",
                active &&
                  "border-brand bg-brand text-brand-foreground shadow-xs",
                done && !active && "border-brand/40 bg-brand/10 text-brand",
                !active &&
                  !done &&
                  "border-border bg-surface-raised text-muted-foreground",
              )}
            >
              {done && !active ? <Check className="h-3.5 w-3.5" /> : index + 1}
            </span>
            <span
              className={cn(
                "whitespace-nowrap text-[13px] transition-colors",
                active
                  ? "font-semibold text-foreground"
                  : done
                    ? "font-medium text-foreground/80"
                    : "text-muted-foreground",
              )}
            >
              {step.label}
            </span>
          </>
        );
        return (
          <li
            key={step.id}
            className="flex shrink-0 items-center gap-1.5 sm:gap-2"
            aria-current={active ? "step" : undefined}
          >
            {onSelect ? (
              <button
                type="button"
                className="flex items-center gap-1.5 rounded-lg px-1.5 py-1 hover:bg-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => onSelect(step.id)}
              >
                {content}
              </button>
            ) : (
              <span className="flex items-center gap-1.5">{content}</span>
            )}
            {index < steps.length - 1 && (
              <span
                aria-hidden
                className={cn(
                  "mx-0.5 h-0.5 w-4 rounded-full transition-colors sm:w-6",
                  done ? "bg-brand/40" : "bg-border",
                )}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
