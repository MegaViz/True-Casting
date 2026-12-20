import { describe, expect, it } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import { SectionSkeleton } from "@/components/ui/query-state";

describe("SectionSkeleton", () => {
  it("is announced to screen readers as a loading status", () => {
    render(<SectionSkeleton />);
    expect(screen.getByRole("status", { name: "Loading" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
  });
});
