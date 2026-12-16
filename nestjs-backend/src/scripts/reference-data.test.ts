import { INDIA_STATES_AND_DISTRICTS } from "./india-districts";
import { CITIES } from "./reference-data";

describe("India states and districts reference data", () => {
  it("covers all 36 Indian states and union territories with unique GST state codes", () => {
    expect(INDIA_STATES_AND_DISTRICTS).toHaveLength(36);
    const codes = new Set(INDIA_STATES_AND_DISTRICTS.map((s) => s.stateCode));
    expect(codes.size).toBe(36);

    const seededStates = new Map<string, string>();
    for (const [, state, stateCode] of CITIES) {
      expect(stateCode).toMatch(/^\d{2}$/);
      expect(state.length).toBeLessThanOrEqual(64);
      seededStates.set(stateCode, state);
    }
    expect(seededStates.size).toBe(36);
  });

  it("includes every district for every state without duplicates", () => {
    const seen = new Set<string>();
    const byState = new Map<string, Set<string>>();

    for (const [name, , stateCode] of CITIES) {
      const key = `${stateCode}::${name.toLowerCase()}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);

      const list = byState.get(stateCode) ?? new Set<string>();
      list.add(name.toLowerCase());
      byState.set(stateCode, list);
    }

    for (const { stateCode, districts } of INDIA_STATES_AND_DISTRICTS) {
      const seeded = byState.get(stateCode);
      expect(seeded).toBeDefined();
      for (const district of districts) {
        expect(seeded?.has(district.toLowerCase())).toBe(true);
      }
    }
  });
});
