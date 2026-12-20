import { beforeEach, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import {
  MemberChatDrawer,
  TeamThread,
} from "@/components/common/support/team-chat";

const mockSend = jest.fn(async (_input: unknown) => undefined);
const mockRead = jest.fn();
const mockHistory = jest.fn((_id: string, _staff: boolean) => ({
  messages: [
    {
      id: "1",
      text: "Welcome",
      fromStaff: true,
      createdAt: "2026-12-17T00:00:00Z",
    },
  ],
  hasNextPage: false,
}));
jest.mock("@/services/support", () => ({
  useTeamMessages: (id: string, staff: boolean) => mockHistory(id, staff),
  useSendSupportMessage: () => ({ mutateAsync: mockSend }),
  useMarkSupportRead: () => ({ mutate: mockRead }),
}));
beforeEach(() => {
  jest.clearAllMocks();
  Element.prototype.scrollIntoView = jest.fn();
});
it("shows a verified team conversation and sends a member reply", async () => {
  render(<TeamThread id="member-a" base="/home/chat" />);
  expect(screen.getByText("Team Broadcasting")).toBeInTheDocument();
  expect(screen.getByText("Verified team")).toBeInTheDocument();
  expect(screen.getByText("Welcome")).toBeInTheDocument();
  expect(mockHistory).toHaveBeenCalledWith("member-a", false);
  expect(mockRead).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Thanks" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Send" }));
  await waitFor(() =>
    expect(mockSend).toHaveBeenCalledWith({
      text: "Thanks",
      clientMsgId: expect.any(String),
    }),
  );
});
it("opens the selected recipient's staff drawer without sending", () => {
  render(
    <MemberChatDrawer
      member={{ id: "member-b", name: "Ananya Rao" }}
      onClose={() => undefined}
    />,
  );
  expect(
    screen.getByRole("dialog", { name: "Message Ananya Rao" }),
  ).toBeInTheDocument();
  expect(mockHistory).toHaveBeenCalledWith("member-b", true);
  expect(mockSend).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
});
