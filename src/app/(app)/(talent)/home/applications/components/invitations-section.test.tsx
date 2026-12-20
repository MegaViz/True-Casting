import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { InvitationsSection } from "@/app/(app)/(talent)/home/applications/components/invitations-section";

const mutateAsync = jest.fn().mockResolvedValue({});
jest.mock("next/navigation", () => ({ useRouter: () => ({}) }));
jest.mock("@/services/invitations", () => ({
  useInvitationAction: () => ({ mutateAsync }),
  useMyInvitations: () => ({
    items: [
      {
        id: "invite",
        status: "PENDING",
        expiresAt: "2099-01-01",
        listing: { id: "listing", title: "Film", company: { name: "Studio" } },
      },
    ],
  }),
}));

it("only declines after explicit confirmation", async () => {
  mutateAsync.mockClear();
  mutateAsync.mockResolvedValue({});
  render(<InvitationsSection />);
  const open = screen.getByRole("button", { name: "Decline" });
  fireEvent.click(open);
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(mutateAsync).not.toHaveBeenCalled();
  fireEvent.click(open);
  const dialog = await screen.findByRole("dialog");
  await act(async () => {
    fireEvent.click(within(dialog).getByRole("button", { name: "Decline" }));
  });
  expect(mutateAsync).toHaveBeenCalledTimes(1);
  expect(mutateAsync).toHaveBeenCalledWith("decline");
});

it("keeps confirmation open and shows error when decline fails", async () => {
  mutateAsync.mockClear();
  mutateAsync.mockRejectedValueOnce(new Error("Request failed"));
  render(<InvitationsSection />);
  fireEvent.click(screen.getByRole("button", { name: "Decline" }));
  const dialog = await screen.findByRole("dialog");
  await act(async () => {
    fireEvent.click(within(dialog).getByRole("button", { name: "Decline" }));
  });
  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "Request failed",
  );
  expect(screen.getByRole("dialog")).toBeInTheDocument();
});
