import { createHash } from "node:crypto";

export function g5ProofEscape(value: string): string {
  return value.replace("'", "''");
}

export function g5ProofHash(password: string): string {
  return createHash("md5").update(password).digest("hex");
}
