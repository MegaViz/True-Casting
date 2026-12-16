/**
 * Offensive-language matcher: an Aho-Corasick automaton over WORD and
 * SUBSTRING terms plus a list of REGEX terms. Text is normalised (NFKC,
 * lower-case, zero-width removed, common leetspeak folded) before matching,
 * so "b@d", "B A D" style evasions of SUBSTRING terms are caught.
 */
import { normaliseText } from "./contact-masker";

export type TermMatchKind = "WORD" | "SUBSTRING" | "REGEX";
export type TermSeverity = "LOW" | "HIGH";

export interface OffensiveTermInput {
  term: string;
  match: TermMatchKind;
  severity: TermSeverity;
}

export interface OffensiveHit {
  term: string;
  severity: TermSeverity;
}

interface Node {
  next: Map<string, number>;
  fail: number;
  outputs: number[];
}

const LEET: Record<string, string> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "@": "a",
  $: "s",
  "!": "i",
};

export function foldForMatching(text: string): string {
  return [...normaliseText(text).toLowerCase()]
    .map((char) => LEET[char] ?? char)
    .join("");
}

const isWordChar = (char: string | undefined) =>
  !!char && /[\p{L}\p{M}\p{N}]/u.test(char);

export class OffensiveMatcher {
  private readonly nodes: Node[] = [{ next: new Map(), fail: 0, outputs: [] }];
  private readonly terms: (OffensiveTermInput & { folded: string })[] = [];
  private readonly regexes: { regex: RegExp; term: OffensiveTermInput }[] = [];

  constructor(terms: OffensiveTermInput[]) {
    for (const term of terms) {
      if (term.match === "REGEX") {
        try {
          this.regexes.push({ regex: new RegExp(term.term, "iu"), term });
        } catch {
          // Invalid patterns are ignored; the admin API validates them on save.
        }
        continue;
      }
      const folded = foldForMatching(term.term).trim();
      if (!folded) continue;
      this.insert(folded, this.terms.length);
      this.terms.push({ ...term, folded });
    }
    this.buildFailureLinks();
  }

  private insert(word: string, index: number): void {
    let state = 0;
    for (const char of word) {
      let next = this.nodes[state]!.next.get(char);
      if (next === undefined) {
        next = this.nodes.length;
        this.nodes.push({ next: new Map(), fail: 0, outputs: [] });
        this.nodes[state]!.next.set(char, next);
      }
      state = next;
    }
    this.nodes[state]!.outputs.push(index);
  }

  private buildFailureLinks(): void {
    const queue: number[] = [];
    for (const child of this.nodes[0]!.next.values()) queue.push(child);
    while (queue.length > 0) {
      const state = queue.shift()!;
      for (const [char, child] of this.nodes[state]!.next) {
        queue.push(child);
        let fail = this.nodes[state]!.fail;
        while (fail !== 0 && !this.nodes[fail]!.next.has(char))
          fail = this.nodes[fail]!.fail;
        const candidate = this.nodes[fail]!.next.get(char);
        this.nodes[child]!.fail =
          candidate !== undefined && candidate !== child ? candidate : 0;
        this.nodes[child]!.outputs.push(
          ...this.nodes[this.nodes[child]!.fail]!.outputs,
        );
      }
    }
  }

  /** Distinct terms found in the text (highest severity first). */
  find(text: string): OffensiveHit[] {
    const folded = foldForMatching(text);
    const chars = [...folded];
    const found = new Map<string, OffensiveHit>();
    let state = 0;
    chars.forEach((char, position) => {
      while (state !== 0 && !this.nodes[state]!.next.has(char))
        state = this.nodes[state]!.fail;
      state = this.nodes[state]!.next.get(char) ?? 0;
      for (const index of this.nodes[state]!.outputs) {
        const term = this.terms[index]!;
        const length = [...term.folded].length;
        const start = position - length + 1;
        if (
          term.match === "WORD" &&
          (isWordChar(chars[start - 1]) || isWordChar(chars[position + 1]))
        )
          continue;
        found.set(term.term, { term: term.term, severity: term.severity });
      }
    });
    for (const { regex, term } of this.regexes) {
      if (regex.test(folded))
        found.set(term.term, { term: term.term, severity: term.severity });
    }
    return [...found.values()].sort((a, b) =>
      a.severity === b.severity ? 0 : a.severity === "HIGH" ? -1 : 1,
    );
  }
}
