import * as React from "react";
import { AlertCircle, Eye, EyeOff } from "@/components/ui/icons";
import { RequiredMark } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export interface FloatingLabelInputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  startIcon?: React.ReactNode;
  endIcon?: React.ReactNode;
}

function formatFloatingLabel(label: string, required?: boolean) {
  const trimmed = label.trimEnd();
  const starred = trimmed.endsWith("*");
  if (!starred && !required) return label;
  return (
    <>
      {starred ? trimmed.slice(0, -1).trimEnd() : label}
      <RequiredMark />
    </>
  );
}

const FloatingLabelInput = React.forwardRef<
  HTMLInputElement,
  FloatingLabelInputProps
>(
  (
    {
      className,
      label,
      error,
      type,
      startIcon,
      endIcon,
      id,
      onInvalid,
      ...props
    },
    ref,
  ) => {
    const [showPassword, setShowPassword] = React.useState(false);
    const [isShaking, setIsShaking] = React.useState(false);
    const [isFocused, setIsFocused] = React.useState(false);
    const prevInvalidVal = React.useRef<string | boolean | undefined>(false);

    const ariaInvalid = props["aria-invalid"];
    const isInvalid = !!error || ariaInvalid === true || ariaInvalid === "true";

    const generatedId = React.useId();
    const inputId = id || generatedId;

    const isPassword = type === "password";
    const currentType = isPassword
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
      <div className="w-full group relative">
        <div className={cn("relative", isShaking && "animate-shake")}>
          <input
            id={inputId}
            type={currentType}
            className={cn(
              "peer block w-full rounded-md border border-input bg-background/60 dark:bg-background/50 px-3 py-2 text-sm text-foreground focus:outline-none focus:border-ring appearance-none floating-input-field",
              // Layout
              "h-control-lg",
              // Padding adjustment for icons
              startIcon ? "pl-10" : "pl-3.5",
              endIcon || isPassword || error ? "pr-10" : "pr-3.5",
              // Borders & Transitions
              "transition-colors duration-200 ease-out",
              "hover:border-foreground/25 dark:hover:border-white/18",
              // Error State
              isInvalid && "border-destructive/60",
              // Disabled State
              "disabled:cursor-not-allowed disabled:opacity-50 disabled:bg-muted/20",
              className,
            )}
            placeholder=" "
            {...props}
            ref={ref}
            aria-invalid={isInvalid}
            aria-describedby={error ? `${inputId}-error` : undefined}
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
          {/* Start Icon */}
          {startIcon && (
            <div
              className={cn(
                "absolute left-3.5 top-1/2 -translate-y-1/2 z-10 pointer-events-none transition-colors duration-200",
                isInvalid
                  ? "text-destructive"
                  : isFocused
                    ? "text-foreground"
                    : "text-muted-foreground",
              )}
            >
              {startIcon}
            </div>
          )}

          {/* Floating Label */}
          <label
            htmlFor={inputId}
            className={cn(
              "absolute z-10 origin-[0] -translate-y-1/2 scale-75 transform cursor-text select-none bg-background px-1.5 text-sm duration-200 ease-out rounded-md transition-colors",
              // Base Position (Floated)
              "left-3 top-0",
              // Placeholder Shown (Default/Idle - Centered)
              "peer-placeholder-shown:top-1/2 peer-placeholder-shown:-translate-y-1/2 peer-placeholder-shown:scale-100 peer-placeholder-shown:bg-transparent text-muted-foreground",
              // Start Icon adjustment for Idle State
              startIcon && "peer-placeholder-shown:left-9",
              // Focus State (Always Floated, overrides placeholder-shown via cascading or explicit)
              "peer-focus:top-0 peer-focus:-translate-y-1/2 peer-focus:scale-75 peer-focus:left-3 peer-focus:bg-background",
              // Error state or focused brand state
              isInvalid
                ? "text-destructive peer-focus:text-destructive"
                : isFocused
                  ? "text-foreground font-medium"
                  : "text-muted-foreground",
            )}
          >
            {formatFloatingLabel(label, props.required)}
          </label>

          {/* End Icon / Password Toggle / Error Icon */}
          <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2 z-10">
            {isPassword ? (
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="text-muted-foreground hover:text-foreground transition-colors focus:outline-none"
                tabIndex={-1}
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" />
                ) : (
                  <Eye className="h-4 w-4" />
                )}
              </button>
            ) : endIcon ? (
              <div className="text-muted-foreground pointer-events-none">
                {endIcon}
              </div>
            ) : null}

            {isInvalid && (
              <div className="flex items-center justify-center w-5 h-5 rounded-full bg-gradient-to-br from-red-500 to-rose-600">
                <AlertCircle className="w-3 h-3 text-white" strokeWidth={2.5} />
              </div>
            )}
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div
            id={`${inputId}-error`}
            className="mt-1.5 flex items-start gap-2 px-3 py-2 rounded-md bg-red-50/50 dark:bg-red-950/20 border border-red-100 dark:border-red-900/30 animate-in fade-in-0 slide-in-from-top-1 duration-200"
            role="alert"
          >
            <p className="text-[13px] font-medium leading-tight text-red-600 dark:text-red-400">
              {error}
            </p>
          </div>
        )}
      </div>
    );
  },
);
FloatingLabelInput.displayName = "FloatingLabelInput";

export { FloatingLabelInput };
