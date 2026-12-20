import {
  INDIA_STATES_AND_DISTRICTS,
  resolveIndiaCities,
  STATIC_INDIA_CITIES,
} from "@/lib/india-districts";

describe("india-districts static fallback", () => {
  it("contains all 36 Indian states and union territories with their districts", () => {
    expect(INDIA_STATES_AND_DISTRICTS).toHaveLength(36);
    const byState = new Map<string, Set<string>>();
    for (const city of STATIC_INDIA_CITIES) {
      const set = byState.get(city.stateCode) ?? new Set<string>();
      set.add(city.label);
      byState.set(city.stateCode, set);
    }
    expect(byState.size).toBe(36);
    for (const { stateCode, districts } of INDIA_STATES_AND_DISTRICTS) {
      const set = byState.get(stateCode);
      expect(set).toBeDefined();
      for (const d of districts) {
        expect(set?.has(d)).toBe(true);
      }
    }
  });

  it("falls back to static cities when backend cities are empty", () => {
    expect(resolveIndiaCities([])).toBe(STATIC_INDIA_CITIES);
    const custom = [
      { id: 99, label: "Hyderabad", state: "Telangana", stateCode: "36" },
    ];
    expect(resolveIndiaCities(custom)).toBe(custom);
  });
});
