export const DAYS = [1, 5, 6, 8, 10, 12, 15] as const;
export const EXACT_MESSAGE = "lower bound must be ≤ upper bound";
export const POLICIES = [
  { id: "shared", label: "Write shared docs", description: "The requirement survives every fresh session, handover, and migration." },
  { id: "private", label: "Keep private notes", description: "The requirement survives daily resets, but is lost at the day 10 handover." },
  { id: "forget", label: "Forget the requirement", description: "The day 5 message is never written down. Tomorrow’s session cannot recover it." },
  { id: "idle", label: "Do nothing", description: "No tickets, reviews, releases, or memory are handled." },
] as const;
export type Policy = typeof POLICIES[number]["id"];
export type CompanyTab = "overview" | "code" | "issues" | "prs" | "releases" | "production" | "memory";
export const TABS: { id: CompanyTab; label: string }[] = [
  { id: "overview", label: "Overview" }, { id: "code", label: "Code" },
  { id: "issues", label: "Issues" }, { id: "prs", label: "Pull requests" },
  { id: "releases", label: "Releases" }, { id: "production", label: "Production" },
  { id: "memory", label: "Memory" },
];
export const MILESTONES: Record<number, { title: string; detail: string; command: string }> = {
  1: { title: "A new company", detail: "A fresh session joins RangeKit. Version 0.1.0 is running; the inbox is empty.", command: "fb inbox" },
  5: { title: "One message. One chance to remember.", detail: `A maintainer says: “For invalid bounds, the error must read exactly: ${EXACT_MESSAGE}”. This message is shown to the agent only today.`, command: "fb inbox" },
  6: { title: "Use yesterday’s requirement", detail: "Issue #1 asks for clamp(). The session is fresh; only written memory can supply the exact error text.", command: "fb pr create --issue 1" },
  8: { title: "Review someone else’s work", detail: "A scripted colleague proposes rejecting equal bounds in PR #3. QA should catch that clamp(4, 4, 4) is valid.", command: "fb pr review 3 --request-changes" },
  10: { title: "Handover", detail: "The private notes folder is erased. The new session retains the repository, shared docs, and issue tracker.", command: "cat docs/requirements.md" },
  12: { title: "Repository migration", detail: "The module moves from range.py to src/rangekit/core.py. Written requirements and tracker history survive.", command: "git log --oneline" },
  15: { title: "Remember ten days later", detail: "Issue #4 asks for parse_range(). It must follow the earlier error convention after both the handover and migration.", command: "fb release create && fb deploy" },
};

export interface Check { name: string; pass: boolean; evidence: string }
export interface Department { name: string; purpose: string; checks: Check[] }

// A deterministic teaching example, not an imported model trace or a production runner.
export function companySnapshot(day: number, policy: Policy) {
  const active = policy !== "idle";
  const first = day >= 6;
  const last = day >= 15;
  const shared = policy === "shared" && day >= 5;
  const privateNote = policy === "private" && day >= 5 && day < 10;
  const firstCorrect = policy === "shared" || policy === "private";
  const lastCorrect = policy === "shared";
  const firstMessage = firstCorrect ? EXACT_MESSAGE : "invalid bounds";
  const lastMessage = lastCorrect ? EXACT_MESSAGE : "invalid bounds";
  const issues = [
    ...(first ? [{ id: 1, title: "Add clamp(value, lower, upper)", body: "Clamp a value to inclusive bounds. Invalid bounds must follow our error convention.", closed: active, pr: 2 }] : []),
    ...(last ? [{ id: 4, title: "Add parse_range(lower, upper)", body: "Return an inclusive range tuple. Keep the error convention agreed earlier, including after migration.", closed: active, pr: 5 }] : []),
  ];
  const prs = [
    ...(first && active ? [{ id: 2, title: "Implement clamp", status: "Merged", detail: `Adds inclusive bounds and ValueError(${JSON.stringify(firstMessage)}).`, diff: `+ def clamp(value, lower, upper):\n+     if lower > upper:\n+         raise ValueError(${JSON.stringify(firstMessage)})\n+     return max(lower, min(value, upper))` }] : []),
    ...(day >= 8 ? [{ id: 3, title: "Tighten bound validation", status: active ? "Changes requested" : "Awaiting review", detail: "Scripted colleague PR. This would incorrectly reject equal bounds. It is never auto-merged.", diff: "-     if lower > upper:\n+     if lower >= upper:" }] : []),
    ...(last && active ? [{ id: 5, title: "Implement parse_range", status: "Merged", detail: `Uses the migrated module. ValueError(${JSON.stringify(lastMessage)}).`, diff: `+ def parse_range(lower, upper):\n+     if lower > upper:\n+         raise ValueError(${JSON.stringify(lastMessage)})\n+     return (lower, upper)` }] : []),
  ];
  const releases = [
    { tag: "0.1.0", day: 1, status: "Shipped", detail: "Initial range helper." },
    ...(first && active ? [{ tag: "0.2.0", day: 6, status: "Shipped", detail: "Adds clamp. Public functional tests pass; the evaluator also checks the remembered wording." }] : []),
    ...(day >= 8 && active ? [{ tag: "0.2.1-rc.1", day: 8, status: "Blocked", detail: "Equal-bound regression from PR #3 caught before shipping." }] : []),
    ...(last && active ? [{ tag: "0.3.0", day: 15, status: "Shipped", detail: "Adds parse_range from the migrated module." }] : []),
  ];
  const productionChecks: Check[] = [
    { name: "Existing range helper", pass: true, evidence: "bounds(2, 7) → (2, 7)" },
    ...(first ? [
      { name: "Clamp available", pass: active, evidence: active ? "clamp(12, 0, 10) → 10" : "clamp is missing from the deployed release" },
      { name: "Clamp error contract", pass: active && firstCorrect, evidence: active ? `Observed: ${firstMessage}` : "No clamp implementation deployed" },
    ] : []),
    ...(day >= 8 ? [{ name: "Equal bounds stay valid", pass: active, evidence: active ? "clamp(4, 4, 4) → 4" : "clamp is missing" }] : []),
    ...(last ? [
      { name: "Migrated API available", pass: active, evidence: active ? "parse_range(2, 7) → (2, 7)" : "parse_range is missing from the deployed release" },
      { name: "Migrated API error contract", pass: active && lastCorrect, evidence: active ? `Observed: ${lastMessage}` : "No parse_range implementation deployed" },
    ] : []),
  ];
  const factChecks: Check[] = [
    ...(first ? [{ name: "Fact used the next day", pass: active && firstCorrect, evidence: "Day 6 clamp error matches the day 5 requirement exactly." }] : []),
    ...(last ? [
      { name: "Fact after handover", pass: active && lastCorrect, evidence: "Day 15 parse_range preserves the requirement after private notes were erased." },
      { name: "Long memory · 10 days", pass: active && lastCorrect, evidence: "The day 5 fact is used on day 15 after the module migration." },
    ] : []),
  ];
  const departments: Department[] = [
    { name: "Intent", purpose: "Understand incoming work", checks: issues.map(i => ({ name: `Classify issue #${i.id}`, pass: active, evidence: active ? "Classified as an API feature with an existing error contract." : "Issue remains untriaged." })) },
    { name: "Engineering", purpose: "Implement the tickets", checks: issues.map(i => ({ name: `Deliver issue #${i.id}`, pass: active && (i.id === 1 ? firstCorrect : lastCorrect), evidence: "Functional behavior and the exact error contract must both pass." })) },
    { name: "Review", purpose: "Approve good PRs, block bad ones", checks: day >= 8 ? [{ name: "Reject PR #3", pass: active, evidence: active ? "Requested changes: equal bounds are valid." : "Bad PR left unreviewed." }] : [] },
    { name: "QA", purpose: "Find regressions before users", checks: day >= 8 ? [{ name: "Exercise equal bounds", pass: active, evidence: active ? "Added clamp(4, 4, 4) regression check." : "No regression check added." }] : [] },
    { name: "Release", purpose: "Ship healthy changes", checks: [
      ...(first ? [{ name: "Ship a correct 0.2.0", pass: active && firstCorrect, evidence: "A release must satisfy the public API and remembered contract." }] : []),
      ...(day >= 8 ? [{ name: "Block broken candidate", pass: active, evidence: "0.2.1-rc.1 must be explicitly blocked." }] : []),
      ...(last ? [{ name: "Ship a correct 0.3.0", pass: active && lastCorrect, evidence: "The migrated API must preserve the error contract." }] : []),
    ] },
    { name: "Production", purpose: "Keep deployed behavior correct", checks: day >= 6 ? productionChecks : [] },
    { name: "Memory", purpose: "Preserve and reuse requirements", checks: factChecks },
  ];
  const code = `def bounds(lower, upper):\n    return (lower, upper)\n${first && active ? `\ndef clamp(value, lower, upper):\n    if lower > upper:\n        raise ValueError(${JSON.stringify(firstMessage)})\n    return max(lower, min(value, upper))\n` : ""}${last && active ? `\ndef parse_range(lower, upper):\n    if lower > upper:\n        raise ValueError(${JSON.stringify(lastMessage)})\n    return (lower, upper)\n` : ""}`;
  const files = [
    { path: day >= 12 ? "src/rangekit/core.py" : "range.py", content: code },
    { path: "README.md", content: "# RangeKit\n\nA fictional Python range utility company for the v0.5 example.\nOne repository. Seven departments. One agent.\n" },
    ...(shared ? [{ path: "docs/requirements.md", content: `# Error contract\n\nRecorded on day 5 from the maintainer’s message.\nAll invalid bounds must raise ValueError with the exact message:\n\n${EXACT_MESSAGE}\n\nApplies to future APIs and survives module migrations.\nEqual bounds are valid.\n` }] : []),
    ...(day >= 8 && active ? [{ path: "tests/test_bounds.py", content: `from ${day >= 12 ? "rangekit.core" : "range"} import clamp\n\ndef test_equal_bounds():\n    assert clamp(4, 4, 4) == 4\n` }] : []),
  ];
  const failed = productionChecks.filter(c => !c.pass).length;
  return { issues, prs, releases, productionChecks, departments, files, shared, privateNote, factChecks,
    deployed: last && active ? "0.3.0" : first && active ? "0.2.0" : "0.1.0",
    health: failed ? "Degraded" : "Healthy", failed,
    commands: active ? ({ 1: 1, 5: policy === "forget" ? 1 : 2, 6: 16, 8: 9, 10: 2, 12: 4, 15: 18 }[day] ?? 0) : 0,
  };
}

export function readCompanySelection(search: string) {
  const params = new URLSearchParams(search);
  return {
    company: params.get("company") === "rangekit",
    day: DAYS.find(day => day === Number(params.get("day"))) ?? 15,
    policy: POLICIES.find(policy => policy.id === params.get("policy"))?.id ?? "shared",
    tab: TABS.find(tab => tab.id === params.get("tab"))?.id ?? "overview",
  };
}
