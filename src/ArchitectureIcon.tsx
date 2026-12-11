export function ArchitectureIcon({ architecture }: { architecture: string }) {
  if (architecture !== "self-test" && architecture !== "tester-agent") return <span>{architecture}</span>;

  const isSelfTest = architecture === "self-test";
  return (
    <svg
      className={`architecture-icon ${isSelfTest ? "self-test" : "tester-agent"}`}
      viewBox="0 0 32 32"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={isSelfTest ? "Self-test" : "Tester-agent"}
    >
      {isSelfTest ? (
        <>
          <rect x="3" y="5" width="26" height="22" rx="2" />
          <path d="M3 11h26M8 16l3 3-3 3M15 23l3-8M21 20l3 3 4-7" />
        </>
      ) : (
        <>
          <rect x="1" y="3" width="14" height="13" rx="2" />
          <rect x="17" y="16" width="14" height="13" rx="2" />
          <path d="M1 7h14M5 10l2 2-2 2M10 10h2M17 20h14M21 24l2 2 5-5M8 19v5h6M11 21l3 3-3 3" />
        </>
      )}
    </svg>
  );
}
