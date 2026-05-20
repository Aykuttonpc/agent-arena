import { isAbsolute, relative, resolve, sep } from "node:path";
import { CageViolationError } from "./errors.ts";

// Ajandan gelen yollar repo kokunun icinde kalmali. .git yazimi ayrica bloklu:
// .git/hooks altina dosya, kafesi atlayip kod calistirma yolu acardi.
export function resolveRepoPath(repoRoot: string, relativePath: string): string {
  if (isAbsolute(relativePath)) {
    throw new CageViolationError(`Mutlak yol reddedildi: ${relativePath}`);
  }
  const root = resolve(repoRoot);
  const target = resolve(root, relativePath);
  const rel = relative(root, target);

  if (rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new CageViolationError(`Repo disina cikan yol reddedildi: ${relativePath}`);
  }
  const [firstSegment] = rel.split(sep);
  if (firstSegment === ".git") {
    throw new CageViolationError(`.git dizinine erisim reddedildi: ${relativePath}`);
  }
  return target;
}
