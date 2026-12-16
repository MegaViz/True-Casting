import { httpUrl } from "./common.dto";

describe("httpUrl", () => {
  test.each([
    "javascript:alert(document.domain)//x",
    "data:text/html,<script>alert(1)</script>",
    "ftp://brand.in/file",
    "https://localhost",
    "https://127.0.0.1",
  ])("rejects %s", (value) => {
    expect(httpUrl.safeParse(value).success).toBe(false);
  });

  test.each([
    "https://brand.in",
    "http://brand.in/a?b=1",
    "https://brand.in:8443/x",
  ])("accepts %s", (value) => {
    expect(httpUrl.safeParse(value).success).toBe(true);
  });
});
