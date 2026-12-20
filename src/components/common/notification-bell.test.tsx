import { describe, expect, it, jest } from "@jest/globals";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock("@/services/notifications", () => ({
  useUnreadCount: () => ({ data: { notifications: 2 }, refetch: jest.fn() }),
  useNotifications: () => ({
    items: [
      {
        id: "n1",
        type: "company.rejected",
        title: "Verification not approved",
        body: "Please upload a valid GST certificate.",
        deepLink: "truecasting://company/verification",
        read: false,
        createdAt: "2026-12-08T10:00:00.000Z",
      },
      {
        id: "n2",
        type: "company.verified",
        title: "Verification approved",
        body: "Your business is verified.",
        deepLink: "truecasting://company/verification",
        read: false,
        createdAt: "2026-12-08T10:00:00.000Z",
      },
    ],
    isLoading: false,
    error: null,
    isRefetching: false,
    hasNextPage: false,
    isFetchingNextPage: false,
    refetch: jest.fn(),
    fetchNextPage: jest.fn(),
  }),
  useMarkNotificationsRead: () => ({
    mutate: jest.fn(),
    reset: jest.fn(),
    isPending: false,
    isError: false,
    variables: undefined,
  }),
  webPathForDeepLink: () => "/company/onboarding/verification",
}));

import { NotificationBell } from "@/components/common/notification-bell";

describe("NotificationBell", () => {
  it("uses destructive styling for rejected verification notices and success for approved ones", async () => {
    const user = userEvent.setup();
    render(<NotificationBell area="company" />);

    await user.click(
      screen.getByRole("button", { name: "Notifications, 2 unread" }),
    );

    const rejectedButton = screen.getByRole("button", {
      name: /^Unread: Verification not approved/,
    });
    const approvedButton = screen.getByRole("button", {
      name: /^Unread: Verification approved/,
    });

    expect(rejectedButton.innerHTML).toContain("text-destructive");
    expect(approvedButton.innerHTML).toContain("text-success");
  });
});
