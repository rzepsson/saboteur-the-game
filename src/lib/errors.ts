import { ConvexError } from "convex/values";

// Server functions throw ConvexError("SOME_CODE"). Production Convex hides the
// message of a plain Error, so the code has to travel in ConvexError.data.
export function errorCode(err: unknown): string | null {
  if (err instanceof ConvexError && typeof err.data === "string") return err.data;
  return null;
}
