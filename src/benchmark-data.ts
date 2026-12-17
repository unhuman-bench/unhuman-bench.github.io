import publishedData from "./data/results.json";
import type { LeaderboardData } from "./types";

// Retired releases remain in the source archive, but are not selectable on the site.
export const benchmarkData: LeaderboardData = {
  benchmarks: (publishedData as LeaderboardData).benchmarks.map(benchmark => ({
    ...benchmark,
    versions: benchmark.versions.filter(version => version.id !== "v0.3"),
  })),
};
