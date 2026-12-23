// What fills the context. OpenCode reports 15 buckets (SessionContextUsage.BucketID); the bar shows 7 groups.
// The order is fixed: first what every session starts with, then what grows with work.

export type Group = { short: string; name: string; color: string; buckets: readonly string[] }
export type Share = Group & { tokens: number; share: number }

const GROUPS: readonly Group[] = [
  { short: "system", name: "System & tools", color: "#737aa2", buckets: ["baseline", "cm_catalog", "mcp"] },
  { short: "skills", name: "Skills & instructions", color: "#e0af68", buckets: ["skills", "agents_global", "agents_local"] },
  { short: "files", name: "Files", color: "#9ece6a", buckets: ["files", "media"] },
  { short: "shell", name: "Commands", color: "#7aa2f7", buckets: ["shell", "codemode"] },
  { short: "agents", name: "Subagents", color: "#2ac3de", buckets: ["agents"] },
  { short: "think", name: "Thinking", color: "#ff79c6", buckets: ["reasoning"] },
  { short: "chat", name: "Chat", color: "#c0caf5", buckets: ["chat", "compaction", "notices"] },
]
const KNOWN = new Set(GROUPS.flatMap((group) => group.buckets))

export function groupBuckets(buckets: readonly { id: string; tokens: number }[]): Share[] {
  const total = buckets.reduce((sum, bucket) => sum + bucket.tokens, 0)
  if (total <= 0) return []
  return GROUPS.map((group) => {
    // A bucket this version does not know goes to the last group, so the shares still add up.
    const mine = buckets.filter(({ id }) => group.buckets.includes(id) || (group.short === "chat" && !KNOWN.has(id)))
    const tokens = mine.reduce((sum, bucket) => sum + bucket.tokens, 0)
    return { ...group, tokens, share: tokens / total }
  }).filter((group) => group.tokens > 0)
}

/** Cells of a bar per group. They add up to `width`, and every group from 1% on gets at least one. */
export function splitCells(shares: readonly number[], width: number): number[] {
  const cells = shares.map((share) => (share >= 0.01 ? Math.max(1, Math.floor(share * width)) : 0))
  let rest = width - cells.reduce((sum, value) => sum + value, 0)
  while (rest !== 0) {
    const sign = Math.sign(rest)
    // Give to whoever is owed most, take from whoever got too much.
    const candidates = shares
      .map((share, i) => ({ i, owed: share * width - cells[i] }))
      .filter(({ i }) => (sign > 0 ? cells[i] > 0 : cells[i] > 1))
      .sort((a, b) => sign * (b.owed - a.owed))
    if (candidates.length === 0) break
    cells[candidates[0].i] += sign
    rest -= sign
  }
  return cells
}

export const percent = (share: number) => (share < 0.01 ? "<1%" : `${Math.round(share * 100)}%`)
