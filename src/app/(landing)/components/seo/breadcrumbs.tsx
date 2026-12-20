"use client";

import type { Route } from "next";
import Link from "next/link";
import { JsonLd } from "@/app/(landing)/components/seo/json-ld";
import { generateBreadcrumbSchema } from "@/app/(landing)/utils/schema-generator";
import { ChevronRight, Home } from "@/components/ui/icons";

interface BreadcrumbItem {
  name: string;
  url: Route;
}

interface BreadcrumbsProps {
  items: BreadcrumbItem[];
  className?: string;
}

/**
 * Breadcrumbs component with Schema.org structured data
 * Improves SEO and user navigation
 */
export function Breadcrumbs({ items, className = "" }: BreadcrumbsProps) {
  // Always include home as the first item
  const breadcrumbItems: BreadcrumbItem[] = [
    { name: "Home", url: "/" },
    ...items,
  ];

  // Generate schema for SEO
  const schema = generateBreadcrumbSchema(breadcrumbItems);

  return (
    <>
      {/* JSON-LD Schema */}
      <JsonLd data={schema} />

      {/* Visual Breadcrumbs */}
      <nav
        aria-label="Breadcrumb"
        className={`flex items-center space-x-2 text-sm ${className}`}
      >
        <ol className="flex items-center space-x-2">
          {breadcrumbItems.map((item, index) => {
            const isLast = index === breadcrumbItems.length - 1;
            const isHome = index === 0;

            return (
              <li key={item.url} className="flex items-center space-x-2">
                {index > 0 && (
                  <ChevronRight className="h-4 w-4 text-muted-foreground" />
                )}

                {isLast ? (
                  // Current page - not a link
                  <span
                    className="text-foreground font-medium"
                    aria-current="page"
                  >
                    {isHome && <Home aria-hidden className="h-4 w-4" />}
                    {!isHome && item.name}
                  </span>
                ) : (
                  // Link to previous pages
                  <Link
                    href={item.url}
                    aria-label={isHome ? item.name : undefined}
                    className="text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
                  >
                    {isHome && <Home aria-hidden className="h-4 w-4" />}
                    {!isHome && item.name}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}
