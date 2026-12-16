/**
 * @fileoverview Multi-line textarea input with reactive shake animation on validation errors.
 */

import * as React from "react";
import { cn } from "@/lib/utils";

export interface TextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: string;
}

/** Multi-line form textarea with visual shake triggers on error state transition. */
const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, error, onInvalid, ...props }, ref) => {
    const [isShaking, setIsShaking] = React.useState(false);
    const prevInvalidVal = React.useRef<string | boolean | undefined>(false);

    const ariaInvalid = props["aria-invalid"];
    const isInvalid = !!error || ariaInvalid === true || ariaInvalid === "true";

    const triggerShake = React.useCallback(() => {
      setIsShaking(false);
      requestAnimationFrame(() => setIsShaking(true));
      setTimeout(() => setIsShaking(false), 500);
    }, []);

    React.useEffect(() => {
      const currentInvalidVal =
        error || ariaInvalid === true || ariaInvalid === "true";

      if (isInvalid && currentInvalidVal !== prevInvalidVal.current) {
        triggerShake();
        prevInvalidVal.current = currentInvalidVal;
      }
      prevInvalidVal.current = currentInvalidVal;
    }, [error, ariaInvalid, isInvalid, triggerShake]);

    return (
      <textarea
        className={cn(
          "flex min-h-[84px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground transition-colors duration-150 ease-out hover:border-border-strong focus-visible:outline-none focus-visible:border-ring disabled:cursor-not-allowed disabled:opacity-50 resize-y",
          isInvalid && "border-destructive focus-visible:border-destructive",
          isShaking && "motion-safe:animate-shake",
          className,
        )}
        ref={ref}
        aria-invalid={isInvalid}
        onInvalid={(event) => {
          triggerShake();
          onInvalid?.(event);
        }}
        {...props}
      />
    );
  },
);
Textarea.displayName = "Textarea";

export { Textarea };
