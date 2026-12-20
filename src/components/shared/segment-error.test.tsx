import { describe, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SegmentError } from "@/components/shared/segment-error";

describe("SegmentError", () => {
  it("shows a plain message, hides crash details and retries", async () => {
    const retry = jest.fn();
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    render(
      <SegmentError error={new TypeError("x is undefined")} retry={retry} />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "This page could not be shown",
    );
    expect(screen.queryByText(/x is undefined/)).not.toBeInTheDocument();

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });
});
