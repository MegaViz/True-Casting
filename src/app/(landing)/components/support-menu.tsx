/**
 * @fileoverview Categorized support dropdown menu generating pre-filled mailto templates.
 * Dispatches inquiries to specialized email inboxes with pre-populated diagnostic context.
 */

"use client";

import * as React from "react";
import {
  buildSupportMailto,
  SUPPORT_CATEGORIES,
  type SupportCategory,
  type SupportCategoryIconId,
} from "@/app/(landing)/utils/contact-mailto.utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Briefcase,
  Bug,
  ClipboardList,
  type IconComponent,
  Lightbulb,
  LockKeyhole,
  Megaphone,
  Receipt,
  ShoppingCart,
  Wrench,
} from "@/components/ui/icons";

const CATEGORY_ICONS: Record<SupportCategoryIconId, IconComponent> = {
  wrench: Wrench,
  "shopping-cart": ShoppingCart,
  "clipboard-list": ClipboardList,
  briefcase: Briefcase,
  bug: Bug,
  lightbulb: Lightbulb,
  receipt: Receipt,
  "lock-keyhole": LockKeyhole,
  megaphone: Megaphone,
};

export interface SupportMenuProps {
  /** The trigger element (button, link, etc.). Rendered via Radix `asChild`. */
  children: React.ReactNode;
  /**
   * Optional subset of category ids to show, in the desired order.
   * Defaults to all categories.
   */
  categories?: string[];
  /**
   * Optional address that overrides every category's default recipient.
   * Useful when a button is tied to a single inbox but should still offer
   * categorized templates.
   */
  recipientOverride?: string;
  /** Dropdown alignment relative to the trigger. */
  align?: "start" | "center" | "end";
  /** Preferred side for the dropdown. */
  side?: "top" | "right" | "bottom" | "left";
  /** Optional className passed to the dropdown content. */
  contentClassName?: string;
}

/**
 * Smart support menu.
 *
 * Wraps any trigger and, on click, presents categorized support options.
 * Selecting a category opens the user's email client (`mailto:`) pre-filled
 * with the matching recipient, subject and a clean body template.
 *
 * @example
 * <SupportMenu>
 *   <Button>Contact Support</Button>
 * </SupportMenu>
 */
export function SupportMenu({
  children,
  categories,
  recipientOverride,
  align = "center",
  side = "bottom",
  contentClassName,
}: SupportMenuProps) {
  const items: SupportCategory[] = React.useMemo(() => {
    if (!categories?.length) return [...SUPPORT_CATEGORIES];
    return categories
      .map((id) => SUPPORT_CATEGORIES.find((c) => c.id === id))
      .filter((c): c is SupportCategory => Boolean(c));
  }, [categories]);

  const handleSelect = React.useCallback(
    (category: SupportCategory) => {
      const href = buildSupportMailto(category, recipientOverride);
      if (href) {
        window.location.href = href;
      }
    },
    [recipientOverride],
  );

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{children}</DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        side={side}
        className={contentClassName ?? "w-72"}
      >
        <DropdownMenuLabel>How can we help?</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {items.map((category) => {
          const CategoryIcon = CATEGORY_ICONS[category.icon];
          return (
            <DropdownMenuItem
              key={category.id}
              onSelect={() => handleSelect(category)}
              className="gap-3 py-2.5"
            >
              <CategoryIcon
                className="h-4 w-4 text-muted-foreground"
                aria-hidden
              />
              <span className="flex flex-col">
                <span className="text-sm font-medium leading-tight">
                  {category.label}
                </span>
                <span className="text-xs text-muted-foreground leading-tight">
                  {category.description}
                </span>
              </span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
