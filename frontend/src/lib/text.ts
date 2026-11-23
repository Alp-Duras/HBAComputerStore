/** A sentence-case label used mid-sentence: "Video cards" → "video cards", "CPUs" stays "CPUs". */
export function inSentence(label: string): string {
  return /^[A-Z][a-z]/.test(label) ? label.charAt(0).toLowerCase() + label.slice(1) : label;
}
