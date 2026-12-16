import { generateKeyPairSync } from "node:crypto";
import { createPushSender } from "./index";

it("routes Android tokens through FCM, shares the access token, and reports unregistered devices", async () => {
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const sender = createPushSender({
    project: "project-local",
    email: "fcm@example.test",
    key: privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
  });
  const fetch = jest
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (url, request) => {
      if (String(url).endsWith("/token"))
        return Response.json({
          access_token: "provider-test-token",
          expires_in: 3600,
        });
      const payload = JSON.parse(String(request?.body));
      if (payload.message.token === "expired")
        return Response.json(
          { error: { details: [{ errorCode: "UNREGISTERED" }] } },
          { status: 404 },
        );
      expect(payload.message).toMatchObject({
        token: "valid",
        data: { deepLink: "truecasting://profile" },
      });
      return Response.json({ name: "test-message" });
    });
  try {
    await expect(
      sender.send(
        [
          { token: "valid", platform: "ANDROID" },
          { token: "expired", platform: "ANDROID" },
          { token: "apns", platform: "IOS" },
        ],
        {
          title: "Update",
          body: "Profile saved",
          deepLink: "truecasting://profile",
        },
      ),
    ).resolves.toEqual({ status: "SENT", invalidTokens: ["expired"] });
    expect(fetch).toHaveBeenCalledTimes(3);
  } finally {
    fetch.mockRestore();
  }
});
