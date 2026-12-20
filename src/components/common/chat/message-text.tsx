/**
 * Renders a message body as plain text, turning the API's contact masks
 * ("[number hidden]", "[email hidden]", …) into chips. Never renders HTML.
 */
const MASK = /\[(number|email|link|handle) hidden\]/g;

export function splitMasked(text: string): { text: string; masked: boolean }[] {
  const parts: { text: string; masked: boolean }[] = [];
  let last = 0;
  for (const match of text.matchAll(MASK)) {
    const index = match.index ?? 0;
    if (index > last)
      parts.push({ text: text.slice(last, index), masked: false });
    parts.push({ text: `${match[1]} hidden`, masked: true });
    last = index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), masked: false });
  return parts;
}

export function MessageText({ text }: { text: string }) {
  return (
    <span className="whitespace-pre-wrap break-words">
      {splitMasked(text).map((part, index) =>
        part.masked ? (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: stable split of one string
            key={index}
            className="mx-0.5 inline-flex items-center rounded-full bg-black/10 px-1.5 text-[11px] font-medium dark:bg-white/15"
            title="Contact details are hidden until the platform reveals them"
          >
            {part.text}
          </span>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: stable split of one string
          <span key={index}>{part.text}</span>
        ),
      )}
    </span>
  );
}
