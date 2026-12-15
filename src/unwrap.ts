import type { Failure } from "./types.ts";

/** Turns a server function's `{ error }` result back into a rejected promise. */
export async function unwrap<T>(result: Promise<T | Failure>): Promise<T> {
  const value = await result;
  if (value && typeof value === "object" && "error" in value) throw new Error(String(value.error));
  return value as T;
}
