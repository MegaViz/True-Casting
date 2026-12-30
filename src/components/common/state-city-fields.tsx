"use client";

/** State then City pickers: the city list narrows to the chosen state. Renders two grid cells. */
import { useMemo, useState } from "react";
import { Field } from "@/components/common/page-parts";
import { Combobox } from "@/components/ui/combobox";
import { resolveIndiaCities } from "@truecasting/shared/india-districts";

type CatalogCity = {
  id: number;
  label: string;
  state: string;
  stateCode: string;
};

export function StateCityFields({
  id,
  cities,
  value,
  onChange,
  error,
  required = true,
}: {
  id: string;
  cities: CatalogCity[];
  /** Selected city id as a string, "" when none. */
  value: string;
  onChange: (cityId: string) => void;
  error?: string;
  required?: boolean;
}) {
  const effectiveCities = useMemo(() => resolveIndiaCities(cities), [cities]);
  const selected = effectiveCities.find((c) => String(c.id) === value);
  const [picked, setPicked] = useState("");
  const stateCode = selected?.stateCode || picked;

  const states = useMemo(() => {
    const seen = new Map<string, string>();
    for (const c of effectiveCities) seen.set(c.stateCode, c.state);
    return [...seen]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([code, label]) => ({ value: code, label }));
  }, [effectiveCities]);

  const stateCities = useMemo(
    () =>
      effectiveCities
        .filter((c) => c.stateCode === stateCode)
        .sort((a, b) => a.label.localeCompare(b.label))
        .map((c) => ({ value: String(c.id), label: c.label })),
    [effectiveCities, stateCode],
  );

  return (
    <>
      <Field
        id={`${id}-state`}
        label="State"
        required={required}
        error={error && !stateCode ? "Choose a state" : undefined}
      >
        <Combobox
          id={`${id}-state`}
          value={stateCode}
          onValueChange={(code) => {
            setPicked(code);
            if (selected && selected.stateCode !== code) onChange("");
          }}
          options={states}
          placeholder="Select your state"
          searchPlaceholder="Search state…"
          invalid={!!error && !stateCode}
        />
      </Field>
      <Field
        id={`${id}-city`}
        label="City / District"
        error={error}
        required={required}
      >
        <Combobox
          id={`${id}-city`}
          value={value}
          onValueChange={onChange}
          options={stateCities}
          placeholder={
            stateCode ? "Select your city or district" : "Select a state first"
          }
          searchPlaceholder="Search city or district…"
          emptyText="No districts found for this state"
          disabled={!stateCode}
          invalid={!!error}
        />
      </Field>
    </>
  );
}

/** For filter bars: optional state that narrows the city options. */
export function useStateFilter(cities: CatalogCity[], cityValue: string) {
  const effectiveCities = useMemo(() => resolveIndiaCities(cities), [cities]);
  const [picked, setPicked] = useState("");
  const stateCode =
    effectiveCities.find((c) => String(c.id) === cityValue)?.stateCode ||
    picked;
  const states = useMemo(() => {
    const seen = new Map<string, string>();
    for (const c of effectiveCities) seen.set(c.stateCode, c.state);
    return [...seen]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([value, label]) => ({ value, label }));
  }, [effectiveCities]);
  const filteredCities = useMemo(() => {
    const list = stateCode
      ? effectiveCities.filter((c) => c.stateCode === stateCode)
      : effectiveCities;
    return [...list].sort((a, b) => a.label.localeCompare(b.label));
  }, [effectiveCities, stateCode]);
  return {
    states,
    stateCode,
    setStateCode: setPicked,
    cities: filteredCities,
  };
}
