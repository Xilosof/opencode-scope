// Finds which on-screen line summarises which run of tool calls. Mirrors OpenCode's own grouping
// (packages/tui/src/routes/session: rows.ts and activity-summary.ts), because the summary line has no slot or id.
import { canonical, isActive, itemsOf, nestedCalls, reasoningText, type Item, type Part } from "./activity.ts"
import { size } from "./text.ts"

/** message: id of the message the run starts in. order: that message's index. labels: texts OpenCode may show. */
export type Run = { message: string; order: number; items: Item[]; labels: string[] }
export type Placement = { run: Run; x: number; y: number; width: number }

/** OpenCode's text for a run, e.g. "3 commands, 1 edit", or "Running command…" until something finishes. */
export function summaryLabel(parts: readonly Part[], instructions: number, closed: boolean) {
  const counts: Record<string, number> = { command: 0, edit: 0, thought: 0, read: 0, tool: 0, instruction: instructions }
  for (const entry of parts) {
    const { part } = entry
    const active = isActive(entry, closed)
    if (part.type === "reasoning") {
      if (!active && reasoningText(part)) counts.thought++
      continue
    }
    const name = canonical(part.name)
    if (name === "execute") {
      const finished = nestedCalls(part).filter((call) => call.status !== "running")
      for (const call of finished) counts[canonical(call.tool) === "read" ? "read" : "tool"]++
      if (finished.length === 0 && !active) counts.tool++
      continue
    }
    if (active) continue
    if (name === "shell") counts.command++
    else if (name === "read") counts.read++
    else if (name === "edit" || name === "write" || name === "patch") counts.edit++
    else counts.tool++
  }
  const label = Object.entries(counts)
    .filter(([, count]) => count > 0)
    .map(([name, count]) => `${count} ${name}${count === 1 ? "" : "s"}`)
    .join(", ")
  if (label) return label
  const current = parts.find((entry) => isActive(entry, closed))?.part
  if (!current) return ""
  if (current.type === "reasoning") return "Thinking…"
  const name = canonical(current.name)
  const noun = name === "shell" ? "command" : name === "execute" ? "code" : name
  return `${current.state?.status === "streaming" ? "Preparing" : "Running"} ${noun}…`
}

/** Splits a session into runs of tool calls and thoughts the way OpenCode groups them into one line. */
export function buildRuns(messages: readonly any[]): Run[] {
  const runs: Run[] = []
  let parts: Part[] = []
  let instructions = new Set<string>()
  const close = () => {
    const items = itemsOf(parts)
    if (items.length > 0) {
      const labels = [true, false].map((closed) => summaryLabel(parts, instructions.size, closed)).filter(Boolean)
      const { message } = parts[0]
      runs.push({ message: message.id, order: messages.indexOf(message), items, labels: [...new Set(labels)] })
    }
    parts = []
    instructions = new Set()
  }
  for (const message of messages) {
    if (message.type !== "assistant") {
      if (message.type === "synthetic" && !message.description?.trim()) continue
      const paths = message.type === "synthetic" ? message.metadata?.instruction?.paths : undefined
      if (!Array.isArray(paths) || paths.length === 0) {
        close()
        continue
      }
      for (const path of paths) if (typeof path === "string") instructions.add(path)
      continue
    }
    const ordinals: Record<string, number> = { text: 0, reasoning: 0 }
    for (const part of message.content ?? []) {
      const partID = part.type === "tool" ? part.id : `${part.type}:${ordinals[part.type]++}`
      if (part.type !== "tool" && !String(part.text ?? "").trim()) continue
      if (part.type === "text" || (part.type === "tool" && String(part.name).toLowerCase() === "question")) close()
      else if (part.type === "tool" || part.type === "reasoning")
        parts.push({ message, part, id: `${message.id}:${partID}` })
    }
    const terminal = (message.finish && !["tool-calls", "unknown"].includes(message.finish)) || message.error
    if (terminal || message.retry) close()
  }
  close()
  return runs
}

// "<icon> 3 commands, 1 edit" or "<icon> Running command…"
const COUNT = String.raw`\d+ (?:command|edit|thought|read|tool|instruction)s?`
const SUMMARY = new RegExp(
  String.raw`(?:^| )\S ((?:${COUNT})(?:, ${COUNT})*|(?:Running|Preparing) [^ …]+…|Thinking…)(?= |$)`,
)

/**
 * Places runs on the screen. `rows` are the mounted transcript rows; `order` maps a row id to its message's index.
 * The row decides which run a line belongs to: two runs can have the same text.
 */
export function locate(input: {
  lines: readonly string[]
  runs: readonly Run[]
  rows: readonly { id: string; y: number }[]
  order: (id: string) => number | undefined
  maxWidth: number
}): Placement[] {
  const { lines, runs, rows, order, maxWidth } = input
  const runAt = (y: number, label: string) => {
    const at = rows.findIndex((row) => row.y === y)
    // Not a row's first line: this is inside an expanded group.
    if (at < 0) return
    const own = runs.find((run) => run.message === rows[at].id)
    if (own) return own
    // The row has no message id of its own, so it continues the message above it.
    for (let i = at - 1; i >= 0; i--) {
      const from = order(rows[i].id)
      if (from === undefined) continue
      const after = runs.filter((run) => run.order >= from)
      return after.find((run) => run.labels.includes(label)) ?? after[0]
    }
  }
  return lines.flatMap((line, y): Placement[] => {
    const match = SUMMARY.exec(line)
    if (!match) return []
    const label = match[1]
    const at = match.index + match[0].length - label.length
    const run = runAt(y, label)
    if (!run) return []
    // The strip may also use the blank space after the text, minus one cell.
    let end = at + label.length
    while (end < line.length && line[end] === " ") end++
    return [{ run, x: size(line.slice(0, at - 2)), y, width: Math.min(maxWidth, size(line.slice(at - 2, end)) - 1) }]
  })
}
