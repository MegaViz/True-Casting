import { createUseFieldErrors, email } from "@truecasting/validation";

/** Tiny stand-in for React state: each call to render() reuses stored slots. */
function harness() {
  const slots: unknown[] = [];
  let i = 0;
  const useState = (<S>(initial: S) => {
    const slot = i++;
    if (!(slot in slots)) slots[slot] = initial;
    const set = (next: S | ((p: S) => S)) => {
      slots[slot] =
        typeof next === "function"
          ? (next as (p: S) => S)(slots[slot] as S)
          : next;
    };
    return [slots[slot] as S, set];
  }) as Parameters<typeof createUseFieldErrors>[0];
  const hook = createUseFieldErrors(useState);
  const spec = { email: { label: "Email", required: true, rules: [email()] } };
  return (values: { email: string }) => {
    i = 0;
    return hook(spec, values);
  };
}

describe("useFieldErrors", () => {
  it("hides errors until blur, then tracks every keystroke", () => {
    const render = harness();
    let form = render({ email: "a" });
    expect(form.errors.email).toBeUndefined();
    form.touch("email");
    form = render({ email: "a" });
    expect(form.errors.email).toBe("Please enter a valid email address.");
    form = render({ email: "a@b.co" });
    expect(form.errors.email).toBeUndefined();
  });

  it("validate() reveals everything and reports validity", () => {
    const render = harness();
    const form = render({ email: "" });
    expect(form.validate()).toBe(false);
    expect(render({ email: "" }).errors.email).toBe("Email is required.");
    expect(form.required("email")).toBe(true);
  });

  it("server errors stick until the field changes", () => {
    const render = harness();
    const form = render({ email: "taken@x.co" });
    expect(form.setServerErrors({ "body.email": "Already used." })).toBe(true);
    expect(render({ email: "taken@x.co" }).errors.email).toBe("Already used.");
    expect(render({ email: "new@x.co" }).errors.email).toBeUndefined();
  });
});
