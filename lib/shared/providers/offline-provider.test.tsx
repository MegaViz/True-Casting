import { describe, expect, it } from "@jest/globals";
import { act, render, screen } from "@testing-library/react";
import {
  OfflineProvider,
  useOfflineContext,
} from "@/lib/shared/providers/offline-provider";

function Status() {
  const { isOnline } = useOfflineContext();
  return <p>{isOnline ? "online" : "offline"}</p>;
}

describe("OfflineProvider", () => {
  it("follows the browser's online and offline events", () => {
    render(
      <OfflineProvider options={{ enableConnectivityCheck: false }}>
        <Status />
      </OfflineProvider>,
    );
    expect(screen.getByText("online")).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event("offline"));
    });
    expect(screen.getByText("offline")).toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event("online"));
    });
    expect(screen.getByText("online")).toBeInTheDocument();
  });

  it("refuses to be read outside the provider", () => {
    expect(() => render(<Status />)).toThrow(
      "useOfflineContext must be used within an OfflineProvider",
    );
  });
});
