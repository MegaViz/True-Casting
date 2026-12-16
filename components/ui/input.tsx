/**
 * @fileoverview Accessible text input primitive with reactive shake animation on validation errors and leading icon support.
 */

import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { AlertCircle, Eye, EyeOff } from "@/components/ui/icons";
import { cn } from "@/lib/utils";

/** Variant matrix defining border styling (default, ghost, glass, unstyled) and control heights. */
const inputVariants = cva(
  "flex w-full rounded-md text-sm file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground transition-colors duration-150 ease-out focus-visible:outline-none focus-visible:border-ring disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "border border-input bg-background text-foreground hover:border-border-strong",
        ghost: "border border-transparent bg-transparent hover:bg-hover",
        glass:
          "border border-input bg-background text-foreground hover:border-border-strong",
        gradient:
          "border border-input bg-background text-foreground hover:border-border-strong",
        unstyled: "border-0 bg-transparent",
      },
      inputSize: {
        default: "h-control-md px-3 py-1.5 text-sm max-sm:min-h-11",
        sm: "h-control-sm px-2.5 text-xs max-sm:min-h-11",
        lg: "h-control-lg px-3.5 text-sm max-sm:min-h-11",
      },
    },
    defaultVariants: {
      variant: "default",
      inputSize: "default",
    },
  },
);

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement>,
    VariantProps<typeof inputVariants> {
  error?: string;
  icon?: React.ReactNode;
  wrapperClassName?: string;
}

/** Form text input field triggering a motion-safe shake whenever an error appears or changes. */
const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      wrapperClassName,
      type,
      variant,
      inputSize,
      error,
      icon,
      onInvalid,
      ...props
    },
    ref,
  ) => {
    const [isShaking, setIsShaking] = React.useState(false);
    const [isFocused, setIsFocused] = React.useState(false);
    const [showPassword, setShowPassword] = React.useState(false);
    const prevInvalidVal = React.useRef<string | boolean | undefined>(false);

    const ariaInvalid = props["aria-invalid"];
    const isInvalid = !!error || ariaInvalid === true || ariaInvalid === "true";
    const isPassword = type === "password";
    const resolvedType = isPassword
      ? showPassword
        ? "text"
        : "password"
      : type;

    const triggerShake = React.useCallback(() => {
      setIsShaking(false);
      requestAnimationFrame(() => setIsShaking(true));
      setTimeout(() => setIsShaking(false), 500);
    }, []);

    // Trigger shake animation when error appears or changes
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
      <div className={cn("w-full min-w-0", wrapperClassName)}>
        <div
          className={cn(
            "relative flex items-center w-full",
            isInvalid && "input-error-wrapper",
          )}
        >
          {icon && (
            <div
              className={cn(
                "absolute top-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center z-10 transition-colors duration-200",
                inputSize === "sm" ? "left-2.5" : "left-3",
                isInvalid
                  ? "text-destructive"
                  : isFocused
                    ? "text-foreground"
                    : "text-muted-foreground",
              )}
            >
              {icon}
            </div>
          )}
          <input
            type={resolvedType}
            className={cn(
              inputVariants({ variant, inputSize }),
              icon && (inputSize === "sm" ? "pl-8" : "pl-9"),
              isPassword && isInvalid
                ? "pr-16"
                : (isPassword || isInvalid) && "pr-10",
              isInvalid && [
                "border-destructive focus-visible:border-destructive",
                isShaking && "animate-shake",
              ],
              className,
            )}
            {...props}
            ref={ref}
            aria-invalid={isInvalid}
            aria-describedby={
              error ? `${props.id || props.name}-error` : undefined
            }
            onFocus={(event) => {
              setIsFocused(true);
              props.onFocus?.(event);
            }}
            onBlur={(event) => {
              setIsFocused(false);
              props.onBlur?.(event);
            }}
            onInvalid={(event) => {
              triggerShake();
              onInvalid?.(event);
            }}
          />
          {isPassword && (
            <button
              type="button"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((prev) => !prev)}
              tabIndex={-1}
              className={cn(
                "absolute top-1/2 -translate-y-1/2 z-10 cursor-pointer rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground focus:outline-none max-sm:inline-flex max-sm:size-11 max-sm:items-center max-sm:justify-center",
                isInvalid ? "right-9" : "right-3 max-sm:right-0",
              )}
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden />
              ) : (
                <Eye className="h-4 w-4" aria-hidden />
              )}
            </button>
          )}
          {/* Error indicator icon inside input */}
          {isInvalid && (
            <div className="pointer-events-none absolute right-3 top-1/2 z-10 -translate-y-1/2">
              <AlertCircle
                className="h-4 w-4 text-destructive"
                aria-hidden="true"
              />
            </div>
          )}
        </div>
        {error && (
          <div
            id={`${props.id || props.name}-error`}
            role="alert"
            className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-destructive animate-in fade-in-0 slide-in-from-top-1 duration-150"
          >
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}
      </div>
    );
  },
);
Input.displayName = "Input";

export { Input };
