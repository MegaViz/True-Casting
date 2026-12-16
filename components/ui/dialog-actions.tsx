/**
 * @fileoverview Dialog action button bar distributing proportional flex widths (e.g. 40/60 for cancel/confirm).
 */

import * as React from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const actionBase =
  "h-9 min-w-[88px] rounded-md whitespace-nowrap transition-all duration-150 md:h-9";

/** Distributes 40/60 or 20/30/50 flex proportions to bias visual focus toward the primary action. */
function actionWidth(index: number, count: number) {
  if (count === 2) return index === 0 ? "flex-[4]" : "flex-[6]";
  if (count === 3) return ["flex-[2]", "flex-[3]", "flex-[5]"][index];
  return "flex-1";
}

function flattenFragments(children: React.ReactNode): React.ReactNode[] {
  return React.Children.toArray(children).flatMap((child) =>
    React.isValidElement<{ children?: React.ReactNode }>(child) &&
    child.type === React.Fragment
      ? flattenFragments(child.props.children)
      : child,
  );
}

/** Shared action row for dialogs, confirmations, popups, and modal forms. */
const DialogActions = React.forwardRef<
  HTMLDivElement,
  React.HTMLAttributes<HTMLDivElement>
>(({ className, children, ...props }, ref) => {
  const actions = flattenFragments(children);

  return (
    <div
      ref={ref}
      data-dialog-actions=""
      className={cn(className, "mt-0 flex w-full flex-row items-center gap-3")}
      {...props}
    >
      {actions.map((action, index) => {
        if (!React.isValidElement<Record<string, unknown>>(action))
          return action;
        // The last Button of a multi-action row is the primary action and
        // advertises Ctrl/⌘+Enter in a hover-only tooltip.
        const isPrimary =
          index === actions.length - 1 &&
          actions.length > 1 &&
          action.type === Button &&
          action.props.shortcut === undefined;
        return React.cloneElement(action, {
          className: cn(
            action.props.className as string | undefined,
            actionBase,
            actionWidth(index, actions.length),
          ),
          ...(isPrimary ? { shortcut: "form.submit", primary: true } : {}),
        });
      })}
    </div>
  );
});
DialogActions.displayName = "DialogActions";

export { DialogActions };
