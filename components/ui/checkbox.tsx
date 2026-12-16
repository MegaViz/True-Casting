/**
 * @fileoverview Custom checkbox component with controlled/uncontrolled synchronization and checkmark bounce animation.
 */

"use client";

import * as React from "react";
import { Check } from "@/components/ui/icons";

import { cn } from "@/lib/utils";

export interface CheckboxProps
  extends Omit<
    React.InputHTMLAttributes<HTMLInputElement>,
    "checked" | "defaultChecked" | "onChange"
  > {
  checked?: boolean | "indeterminate";
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
}

/** Accessible styled checkbox with screen-reader friendly native input and spring bounce visual state. */
const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  (
    {
      className,
      checked,
      defaultChecked,
      onCheckedChange,
      onChange,
      disabled,
      ...props
    },
    ref,
  ) => {
    const [localChecked, setLocalChecked] = React.useState(
      defaultChecked || false,
    );
    const isControlled = checked !== undefined;
    const isChecked = isControlled ? checked === true : localChecked;

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const newChecked = e.target.checked;
      if (!isControlled) {
        setLocalChecked(newChecked);
      }
      onCheckedChange?.(newChecked);
      onChange?.(e);
    };

    return (
      <label
        data-state={isChecked ? "checked" : "unchecked"}
        data-disabled={disabled ? "" : undefined}
        className={cn(
          "peer h-4 w-4 shrink-0 rounded-xs border border-input transition-all duration-200 ease-out focus-within:outline-none focus-within:ring-0 focus-visible:outline-none focus-visible:ring-0 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-control-on data-[state=checked]:text-control-on-ink data-[state=checked]:border-control-on hover:border-border-strong data-[state=checked]:scale-100 data-[state=unchecked]:scale-100 active:scale-95 cursor-pointer select-none flex items-center justify-center bg-background",
          disabled && "cursor-not-allowed opacity-50",
          className,
        )}
      >
        <input
          type="checkbox"
          ref={ref}
          className="sr-only"
          checked={isChecked}
          disabled={disabled}
          onChange={handleChange}
          {...props}
        />
        {isChecked && (
          <span
            data-state="checked"
            className="flex items-center justify-center text-current data-[state=checked]:animate-check-bounce"
          >
            <Check className="h-3.5 w-3.5 stroke-[3]" />
          </span>
        )}
      </label>
    );
  },
);
Checkbox.displayName = "Checkbox";

export { Checkbox };
