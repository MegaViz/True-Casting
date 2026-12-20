import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { NextRequest } from "next/server";
import { proxyToBackend } from "@/lib/server/backend-proxy";

jest.mock("@/lib/server/config", () => ({
  BACKEND_URL: "http://api.internal:5003",
}));

afterEach(() => jest.restoreAllMocks());

const call = (pathParts: string[]) =>
  proxyToBackend(new NextRequest("http://localhost:3000/api/v1/x"), {
    backendPathPrefix: "/api/v1",
    pathParts,
  });

describe("proxyToBackend path safety", () => {
  it.each([
    [["..", "..", "metrics"]],
    [["."]],
    [["listings", ".."]],
    [["a/b"]],
    [["a\\b"]],
    [[""]],
  ])("refuses %j with 404 and never calls the backend", async (parts) => {
    const fetchMock = jest.spyOn(globalThis, "fetch");
    const res = await call(parts);
    expect(res.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("forwards ordinary segments, encoded, under the API prefix", async () => {
    const fetchMock = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json({ success: true }));
    const res = await call(["listings", "a b", "..hidden"]);
    expect(res.status).toBe(200);
    const target = String(fetchMock.mock.calls[0]?.[0]);
    expect(new URL(target).pathname).toBe("/api/v1/listings/a%20b/..hidden");
  });
});
