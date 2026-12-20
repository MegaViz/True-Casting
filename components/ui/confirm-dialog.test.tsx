import { describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

describe("ConfirmDialog", () => {
  it("renders details as plain text without a bordered card box", () => {
    render(
      <ConfirmDialog
        open
        onOpenChange={() => undefined}
        title="Approve company verification?"
        description="Confirm verification approval for TestCo."
        tone="success"
        details={
          <div>
            <p>Ready to approve TestCo</p>
            <p>The company will be marked verified.</p>
          </div>
        }
        onConfirm={() => undefined}
      />,
    );

    const headline = screen.getByText("Ready to approve TestCo");
    const wrapper = headline.closest("div")?.parentElement;
    expect(wrapper).not.toBeNull();
    expect(wrapper?.className).not.toContain("border");
    expect(wrapper?.className).not.toContain("bg-emerald");
  });

  it("preserves reason text when onConfirm rejects", async () => {
    const onConfirm = jest.fn(async () => {
      throw new Error("Server error");
    });

    render(
      <ConfirmDialog
        open
        onOpenChange={() => undefined}
        title="Reject company verification?"
        reason={{ label: "Reason", minLength: 3 }}
        confirmLabel="Reject"
        onConfirm={onConfirm}
      />,
    );

    const textarea = screen.getByLabelText(/Reason/);
    fireEvent.change(textarea, { target: { value: "Document unreadable" } });
    fireEvent.click(screen.getByRole("button", { name: "Reject" }));

    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    expect((textarea as HTMLTextAreaElement).value).toBe("Document unreadable");
  });
});
