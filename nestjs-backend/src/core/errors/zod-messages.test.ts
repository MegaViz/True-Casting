import { z } from "zod";
import { fieldLabel, installZodMessages } from "./zod-messages";

installZodMessages();

const first = (schema: z.ZodType, value: unknown) => {
  const result = schema.safeParse(value);
  return result.success ? undefined : result.error.issues[0]?.message;
};

describe("friendly zod messages", () => {
  const schema = z.object({
    displayName: z.string().min(3).max(5),
    email: z.email(),
    tags: z.array(z.string()).min(1),
    kind: z.enum(["A", "B"]),
    age: z.number().int().min(18),
    custom: z.string().min(2, "Keep me").optional(),
  });

  it("names the field and says what to do", () => {
    expect(first(schema.pick({ displayName: true }), {})).toBe(
      "Display name is required.",
    );
    expect(
      first(schema.pick({ displayName: true }), { displayName: "ab" }),
    ).toBe("Display name must be at least 3 characters.");
    expect(
      first(schema.pick({ displayName: true }), { displayName: "abcdef" }),
    ).toBe("Display name can be at most 5 characters.");
    expect(first(schema.pick({ email: true }), { email: "x" })).toBe(
      "Please enter a valid email address.",
    );
    expect(first(schema.pick({ tags: true }), { tags: [] })).toBe(
      "Choose at least 1 for tags.",
    );
    expect(first(schema.pick({ kind: true }), { kind: "C" })).toBe(
      "Choose one of the available options for kind.",
    );
    expect(first(schema.pick({ age: true }), { age: 3 })).toBe(
      "Age must be at least 18.",
    );
  });

  it("keeps messages a schema sets itself", () => {
    expect(first(schema.pick({ custom: true }), { custom: "x" })).toBe(
      "Keep me",
    );
  });

  it("labels nested paths by their last named key", () => {
    expect(fieldLabel(["links", 0, "profile_url"])).toBe("Profile url");
    expect(fieldLabel([])).toBe("This field");
  });
});
