"use client";

import { useCallback, useState } from "react";
import { z, type ZodType } from "zod";
import { ApiError } from "./api-client";

export type FieldErrors = Record<string, string | undefined>;

/**
 * Shared form-validation logic: validates with the same zod schema the API uses (instant
 * Polish messages next to fields) and maps server-side field errors onto the same fields.
 */
export function useFormErrors() {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const validate = useCallback(<T extends ZodType>(schema: T, values: unknown): z.output<T> | null => {
    const result = schema.safeParse(values);
    if (result.success) {
      setFieldErrors({});
      setFormError(null);
      return result.data;
    }
    const flattened = z.flattenError(result.error);
    setFieldErrors(Object.fromEntries(Object.entries(flattened.fieldErrors).map(([k, v]) => [k, (v as string[] | undefined)?.[0]])));
    setFormError(flattened.formErrors[0] ?? null);
    return null;
  }, []);

  /** Validates a single field (on blur) without touching the others. */
  const validateField = useCallback(<T extends ZodType>(schema: T, values: unknown, field: string) => {
    const result = schema.safeParse(values);
    const message = result.success ? undefined : z.flattenError(result.error).fieldErrors[field as never]?.[0];
    setFieldErrors((current) => ({ ...current, [field]: message }));
  }, []);

  const handleApiError = useCallback((error: unknown) => {
    if (error instanceof ApiError) {
      const entries = Object.entries(error.fieldErrors);
      setFieldErrors(Object.fromEntries(entries.map(([k, v]) => [k, v[0]])));
      setFormError(entries.length > 0 && error.code === "VALIDATION_ERROR" ? null : error.message);
    } else {
      setFormError("Coś poszło nie tak. Spróbuj ponownie.");
    }
  }, []);

  const clear = useCallback(() => {
    setFieldErrors({});
    setFormError(null);
  }, []);

  return { fieldErrors, formError, validate, validateField, handleApiError, clear, setFormError };
}
