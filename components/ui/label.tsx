/**
 * @fileoverview Accessible form label primitive built on Radix UI Label.
 */

import * as LabelPrimitive from "@radix-ui/react-label";
import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";
import { cn } from "@/lib/utils";

const labelVariants = cva(
  "text-[length:var(--font-size-label)] font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70",
);

export interface LabelProps
  extends React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root>,
    VariantProps<typeof labelVariants> {
  required?: boolean;
}

/** The one required-field marker, shared by every web form label. */
export function RequiredMark() {
  return (
    <span className="text-destructive font-normal ml-0.5" aria-hidden="true">
      *
    </span>
  );
}

/** Legacy labels end their text with "*": render that as the red mark too. */
function stripTrailingStar(children: React.ReactNode): {
  content: React.ReactNode;
  starred: boolean;
} {
  if (typeof children === "string" && children.trimEnd().endsWith("*")) {
    return {
      content: children.trimEnd().slice(0, -1).trimEnd(),
      starred: true,
    };
  }
  if (Array.isArray(children)) {
    const last = children[children.length - 1];
    if (typeof last === "string" && last.trimEnd().endsWith("*")) {
      return {
        content: [
          ...children.slice(0, -1),
          last.trimEnd().slice(0, -1).trimEnd(),
        ],
        starred: true,
      };
    }
  }
  return { content: children, starred: false };
}

function formatLabelChildren(
  children: React.ReactNode,
  required?: boolean,
): React.ReactNode {
  const { content, starred } = stripTrailingStar(children);
  if (!starred && !required) return children;
  return (
    <>
      {content}
      <RequiredMark />
    </>
  );
}

/** Form field label with peer-disabled styling synchronization and automated red required asterisk. */
const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  LabelProps
>(({ className, children, required, ...props }, ref) => (
  <LabelPrimitive.Root
    ref={ref}
    className={cn(labelVariants(), className)}
    {...props}
  >
    {formatLabelChildren(children, required)}
  </LabelPrimitive.Root>
));
Label.displayName = LabelPrimitive.Root.displayName;

export { Label };
