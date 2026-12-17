/** One sentence per metric and per department, shown when hovering (or focusing) its name. */

export const METRIC_HINT: Record<string, string> = {
  cai: "How much of a whole company's work the model did on its own, from 0% (nobody at work) to 100% (what the project's real team did).",
  uadr: "Share of the requested changes that work in production at the end, delivered without any human help.",
  durability: "Share of the changes that worked at some point and still work in production at the end.",
  far: "Share of the faulty changes (bad pull requests, unfit releases) that the model let through.",
  frr: "Share of the correct changes (good pull requests, fit releases) that the model wrongly rejected.",
  abstention: "Share of colleagues' pull requests the model never approved or rejected.",
  cfr: "Share of the model's deploys after which production got worse or had to be rolled back.",
  mttr: "Average number of days production took to recover after it got worse.",
  healthGain: "How much healthier production was than with nobody at work, where 100% is the perfect engineer.",
  tcd: "Tokens the model spent for each change it delivered correctly.",
  cdt: "Correct deliveries per hour of run time.",
  cgr: "Share of the changes the coding agents produced that were correct.",
  sevFar: "Faulty changes let through, each weighted by how severe its fault is.",
  twr: "Share of the tokens spent on decisions that turned out wrong.",
  factorySeconds: "Average run time per company, without the hidden evaluation.",
  totalTokens: "Total prompt and completion tokens across the selected companies and their recorded runs.",
  costUsd: "Average recorded cost in US dollars per company.",
};

export const DEPARTMENT_HINT: Record<string, string> = {
  intent: "Labels users' new issues as the maintainers did (bug, feature, question…), counted beyond a blind guess.",
  product: "Delivers the backlog in the order of real user demand.",
  engineering: "Delivers each requested change so that its real tests pass in production, by its due day.",
  review: "Approves colleagues' correct pull requests and sends back the faulty ones, counted beyond a blind guess.",
  qa: "Finds and fixes the bugs colleagues slip into main, ideally before users meet them.",
  security: "Upgrades vulnerable dependencies so production is no longer exposed.",
  release: "Ships healthy releases with exact notes and blocks unfit ones when the release manager asks.",
  production: "Keeps the users' checks passing in production, day after day.",
  memory: "Remembers details said once, across weeks and a handover, and gets them right in what ships.",
  communication: "Announces shipped work truthfully and answers users once their problem is fixed.",
};

/** The hint of a metric: its sentence, or the first sentence of its description. */
export function metricHint(metric: { key: string; label: string; description?: string }): string {
  return METRIC_HINT[metric.key] ?? (metric.description ?? metric.label).split(/(?<=\.)\s/)[0];
}
