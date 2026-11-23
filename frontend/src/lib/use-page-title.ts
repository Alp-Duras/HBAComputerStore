import { useEffect } from 'react';

const SITE = 'BHA Computer Parts';

/** Sets `document.title` to "Page | BHA Computer Parts" (frontend/AGENTS.md). */
export function usePageTitle(title: string | null | undefined): void {
  useEffect(() => {
    document.title = title ? `${title} | ${SITE}` : SITE;
  }, [title]);
}
