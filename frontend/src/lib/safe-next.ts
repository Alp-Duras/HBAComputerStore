/** A `next` redirect target, accepted only when it is a path on this site (no open redirects). */
export function safeNext(raw: string | null, fallback = '/account'): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\'))
    return fallback;
  return raw;
}

let expired = false;

/** Records that a protected request failed because the session ended (DESIGN.md §16). */
export function markSessionExpired(): void {
  expired = true;
}

/** Reads and resets the expiry flag, so the sign-in page can say "Sign in again to continue." */
export function takeSessionExpired(): boolean {
  const was = expired;
  expired = false;
  return was;
}
