// Showcase (demo) accounts
// ------------------------
// The seeded Nigerian SME showcase accounts used for demonstration and the
// guided evaluation sessions (Chapter Four). Only these accounts are ever
// exposed publicly (e.g. via /api/showcase-accounts); accounts registered by
// real users are never listed, in line with NFR-04 and the Nigeria Data
// Protection Act, 2023.

export const SHOWCASE_PASSWORD = "Showcase2026!";

export const SHOWCASE_EMAILS: ReadonlySet<string> = new Set([
  "demo@adaezestores.ng",
  "adaeze@adaezestores.ng",
  "chidi@chidicorner.ng",
  "aminu@kanotextiles.ng",
  "ifeoma@ifeomabakes.ng",
  "danladi@danladiagro.ng",
  "bolu@bolufashion.ng",
  "deji@dejiauto.ng",
  "grace@gracepharm.ng",
  "nnamdi@nnamdimaterials.ng",
  "amina@aminacosmetics.ng",
  "barakat@barakatfoods.ng",
  "segun@abeokutacrafts.ng",
]);

export function isShowcaseEmail(email: string): boolean {
  return SHOWCASE_EMAILS.has(email.toLowerCase().trim());
}
