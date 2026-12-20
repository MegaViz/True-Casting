import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const push = jest.fn();
jest.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

import { TalentHeaderSearch } from "@/app/(app)/(talent)/home/components/talent-header-search";

describe("TalentHeaderSearch", () => {
  beforeEach(() => push.mockClear());

  it("keeps typed text and searches opportunities for it", async () => {
    const user = userEvent.setup();
    render(<TalentHeaderSearch />);
    const input = screen.getByRole("searchbox", {
      name: "Search opportunities",
    });

    await user.type(input, " model & dancer {Enter}");

    expect(input).toHaveValue(" model & dancer ");
    expect(push).toHaveBeenCalledWith(
      "/home/opportunities?q=model%20%26%20dancer",
    );
  });

  it("opens the unfiltered feed for an empty query", async () => {
    const user = userEvent.setup();
    render(<TalentHeaderSearch />);

    await user.type(screen.getByRole("searchbox"), "   {Enter}");

    expect(push).toHaveBeenCalledWith("/home/opportunities");
  });
});
