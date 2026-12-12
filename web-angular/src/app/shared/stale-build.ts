/** Échec de chargement d'un morceau de l'application (messages de Chrome, Firefox et Safari). */
export function isStaleBuildError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /dynamically imported module|Importing a module script failed|not a valid JavaScript MIME type/i.test(message);
}
