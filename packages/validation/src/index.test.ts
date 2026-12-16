import {
  date,
  email,
  indianMobile,
  number,
  password,
  personName,
  url,
  validateField,
  validateForm,
} from "./index";

describe("rules", () => {
  it("email", () => {
    expect(email()("a@b.co")).toBeUndefined();
    expect(email()("a@b")).toBe("Please enter a valid email address.");
    expect(email()("a b@c.com")).toBeDefined();
  });

  it("indian mobile accepts +91 / 0 prefixes and spaces", () => {
    for (const ok of ["9876543210", "+91 98765 43210", "098765-43210"])
      expect(indianMobile()(ok)).toBeUndefined();
    for (const bad of ["12345", "5876543210", "98765432100"])
      expect(indianMobile()(bad)).toBeDefined();
  });

  it("password mirrors the API policy, one hint at a time", () => {
    expect(password()("short")).toMatch(/at least 8/);
    expect(password()("lowercase1!")).toMatch(/uppercase/);
    expect(password()("Uppercase!")).toMatch(/number/);
    expect(password()("Uppercase1")).toMatch(/symbol/);
    expect(password()("Uppercase1!")).toBeUndefined();
  });

  it("names allow any script and common punctuation", () => {
    expect(personName()("Ravi Kumar")).toBeUndefined();
    expect(personName()("O'Neil-Smith Jr.")).toBeUndefined();
    expect(personName()("రవి")).toBeUndefined();
    expect(personName()("R2D2")).toBeDefined();
    expect(personName()("A")).toBeDefined();
  });

  it("url accepts bare domains and rejects other protocols", () => {
    expect(url()("example.com")).toBeUndefined();
    expect(url()("https://insta.gram/me")).toBeUndefined();
    expect(url()("javascript:alert(1)")).toBeDefined();
    expect(url()("not a link")).toBeDefined();
    expect(url()("localhost")).toBeDefined();
  });

  it("number bounds", () => {
    const rule = number("Budget", { min: 1, max: 100, integer: true });
    expect(rule("50")).toBeUndefined();
    expect(rule("1,00")).toBeUndefined();
    expect(rule("0")).toMatch(/at least 1/);
    expect(rule("2.5")).toMatch(/whole/);
    expect(rule("abc")).toMatch(/must be a number/);
  });

  it("date bounds", () => {
    expect(date("Date of birth", { notFuture: true })("2999-01-01")).toMatch(
      /future/,
    );
    expect(date("Deadline", { notPast: true })("2000-01-01")).toMatch(/past/);
    expect(date("Deadline")("nope")).toBe("Enter a valid deadline.");
  });
});

describe("validateField / validateForm", () => {
  it("required blank fails, optional blank passes, rules run otherwise", () => {
    expect(validateField({ label: "Email", required: true }, "  ")).toBe(
      "Email is required.",
    );
    expect(validateField({ label: "Website", rules: [url()] }, "")).toBe(
      undefined,
    );
    expect(validateField({ label: "Website", rules: [url()] }, "x")).toMatch(
      /valid link/,
    );
    expect(validateField({ label: "Terms", required: true }, false)).toBe(
      "Terms is required.",
    );
    expect(validateField({ label: "Roles", required: true }, [])).toBe(
      "Roles is required.",
    );
  });

  it("collects only failing fields", () => {
    const errors = validateForm(
      {
        email: { label: "Email", required: true, rules: [email()] },
        note: { label: "Note" },
      },
      { email: "bad", note: "" },
    );
    expect(errors).toEqual({ email: "Please enter a valid email address." });
  });
});
