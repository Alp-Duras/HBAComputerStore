import type { RequestHandler } from 'express';
import type { z } from 'zod';
import type { ValidationIssue } from '@bha/shared';
import { AppError } from '../errors/app-error';

interface Schemas {
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
}

function toIssues(error: z.ZodError, prefix?: string): ValidationIssue[] {
  return error.issues.map((issue) => {
    const path = issue.path.map(String).join('.');
    return {
      path: prefix ? (path ? `${prefix}.${path}` : prefix) : path,
      message:
        issue.code === 'unrecognized_keys'
          ? `Unknown field: ${issue.keys.join(', ')}.`
          : issue.message,
    };
  });
}

/**
 * Validates body, query and params with shared zod schemas. Parsed values are stored on
 * `res.locals.input` (Express 5 makes `req.query` read-only), so controllers read typed input.
 */
export function validate(schemas: Schemas): RequestHandler {
  return (req, res, next) => {
    const issues: ValidationIssue[] = [];
    const input: { body?: unknown; query?: unknown; params?: unknown } = {};
    for (const part of ['params', 'query', 'body'] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const raw = part === 'body' ? (req.body ?? {}) : req[part];
      const result = schema.safeParse(raw);
      if (result.success) input[part] = result.data;
      else issues.push(...toIssues(result.error, part === 'body' ? undefined : part));
    }
    if (issues.length > 0) {
      next(new AppError('VALIDATION_ERROR', 'Some fields need attention.', { details: issues }));
      return;
    }
    res.locals.input = input;
    next();
  };
}

/** Typed access to the validated input stored by `validate`. */
export function inputOf<T>(
  res: { locals: Record<string, unknown> },
  part: 'body' | 'query' | 'params',
): T {
  return (res.locals.input as Record<string, unknown>)[part] as T;
}
