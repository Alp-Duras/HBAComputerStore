import type { FieldErrors, FieldValues, Resolver, UseFormSetError, Path } from 'react-hook-form';
import type { z } from 'zod';
import { ApiError } from '../api/apiClient';
import type { ErrorSummaryItem } from '../components/ErrorSummary';

/** Sets `value` at a dotted path in a nested object. */
function setPath(target: Record<string, unknown>, path: (string | number)[], value: unknown): void {
  let node = target;
  path.forEach((key, i) => {
    const k = String(key);
    if (i === path.length - 1) {
      if (node[k] === undefined) node[k] = value;
      return;
    }
    node[k] ??= {};
    node = node[k] as Record<string, unknown>;
  });
}

/**
 * A react-hook-form resolver for the shared zod schemas, so client rules equal server rules
 * (ADR-016). It returns the schema's parsed (transformed) values on success.
 */
export function zodResolver<In extends FieldValues, Out extends FieldValues>(
  // Form values are plain strings; the schema decides what they become, so its input is unknown.
  schema: z.ZodType<Out, unknown>,
): Resolver<In, unknown, Out> {
  return async (values) => {
    const result = await schema.safeParseAsync(values);
    if (result.success) return { values: result.data, errors: {} };
    const errors: Record<string, unknown> = {};
    for (const issue of result.error.issues) {
      const path = issue.path.length > 0 ? issue.path.map((p) => String(p)) : ['root'];
      setPath(errors, path, { type: issue.code, message: issue.message });
    }
    return { values: {}, errors: errors as FieldErrors<In> };
  };
}

export interface FormIssue {
  path: (string | number)[];
  message: string;
}

/** Parses with a schema and returns its value, or appends its issues under `prefix`. */
export function parseInto<T>(
  schema: z.ZodType<T>,
  value: unknown,
  issues: FormIssue[],
  prefix: (string | number)[] = [],
): T | undefined {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  for (const issue of result.error.issues) {
    issues.push({ path: [...prefix, ...issue.path.map((p) => String(p))], message: issue.message });
  }
  return undefined;
}

/**
 * A resolver for forms whose parts are validated conditionally (an optional address section):
 * `parse` collects every issue from the shared schemas, so all errors show at once.
 */
export function issuesResolver<In extends FieldValues, Out extends FieldValues>(
  parse: (values: In, issues: FormIssue[]) => Out | undefined,
): Resolver<In, unknown, Out> {
  return async (values) => {
    const issues: FormIssue[] = [];
    const out = parse(values, issues);
    if (issues.length === 0 && out) return { values: out, errors: {} };
    const errors: Record<string, unknown> = {};
    for (const issue of issues) {
      setPath(errors, issue.path.length > 0 ? issue.path : ['root'], {
        type: 'validation',
        message: issue.message,
      });
    }
    return { values: {}, errors: errors as FieldErrors<In> };
  };
}

/** Flattens react-hook-form errors into summary items linked to field ids (`prefix` + path). */
export function summaryItems(
  errors: FieldErrors,
  idFor: (path: string) => string = (path) => path.replace(/\./g, '-'),
): ErrorSummaryItem[] {
  const items: ErrorSummaryItem[] = [];
  const walk = (node: unknown, path: string[]) => {
    if (!node || typeof node !== 'object') return;
    const record = node as Record<string, unknown>;
    if (typeof record.message === 'string') {
      const joined = path.join('.');
      items.push({ fieldId: joined === 'root' ? null : idFor(joined), message: record.message });
      return;
    }
    for (const [key, child] of Object.entries(record)) {
      if (key === 'ref') continue;
      walk(child, [...path, key]);
    }
  };
  walk(errors, []);
  return items;
}

/**
 * Maps a failed API call onto the form: `details[].path` from VALIDATION_ERROR, USERNAME_TAKEN or
 * EMAIL_TAKEN become field errors; anything else becomes a form-level (`root`) error.
 */
export function applyServerErrors<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  knownFields: readonly string[],
): void {
  if (error instanceof ApiError) {
    let mapped = false;
    for (const detail of error.details as { path?: unknown; message?: unknown }[]) {
      if (typeof detail?.path === 'string' && typeof detail.message === 'string') {
        const field = knownFields.find(
          (f) => detail.path === f || String(detail.path).startsWith(`${f}.`),
        );
        if (field) {
          setError(detail.path as Path<T>, { type: 'server', message: detail.message });
          mapped = true;
        }
      }
    }
    if (!mapped) setError('root' as Path<T>, { type: 'server', message: error.message });
    return;
  }
  setError('root' as Path<T>, {
    type: 'server',
    message: 'Something went wrong on our side. Try again.',
  });
}
