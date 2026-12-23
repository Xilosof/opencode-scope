import assert from "node:assert/strict"
import { test } from "node:test"
import { buildRuns, locate } from "../src/lib/runs.ts"
import { agent, text, thought, tool, user } from "./fixtures.ts"

const messages = [
  user("u1", "first"),
  agent("a1", thought("x"), tool("t1", "bash"), tool("t2", "read")),
  agent("a2", tool("t3", "grep"), text("done"), tool("t4", "bash", "streaming")),
  user("u2", "second"),
  agent("a3", thought("x"), tool("t5", "read"), tool("t6", "bash"), tool("t7", "glob")),
]

test("groups calls like OpenCode: a text or a user message ends a run", () => {
  const runs = buildRuns(messages)
  assert.deepEqual(
    runs.map((run) => [run.message, run.labels]),
    [
      ["a1", ["1 command, 1 thought, 1 read, 1 tool"]],
      ["a2", ["Preparing command…"]],
      ["a3", ["1 command, 1 thought, 1 read, 1 tool"]],
    ],
  )
  assert.deepEqual(runs[0].items.map((item) => item.kind), ["think", "shell", "read", "search"])
})

test("two runs with the same text are told apart by their rows", () => {
  const runs = buildRuns(messages)
  const order = (id: string) => {
    const index = messages.findIndex((message) => message.id === id.replace(/^session-part:([^:]+):.*/, "$1"))
    return index < 0 ? undefined : index
  }
  const label = "   + 1 command, 1 thought, 1 read, 1 tool          | side"
  const at = (rows: { id: string; y: number }[], lines: string[]) =>
    locate({ lines, runs, rows, order, maxWidth: 80 }).map(({ run, x, y }) => [run.message, x, y])

  assert.deepEqual(at([{ id: "u1", y: 0 }, { id: "a1", y: 2 }], ["first", "", label]), [["a1", 3, 2]])
  assert.deepEqual(at([{ id: "a3", y: 0 }], [label]), [["a3", 3, 0]])
  // No id of its own: the run continues the message above.
  assert.deepEqual(at([{ id: "session-part:a2:text:0", y: 0 }, { id: "box-9", y: 1 }], ["done", "   ⠋ Preparing command…"]), [["a2", 3, 1]])
  // Not the first line of any row, as inside an expanded group.
  assert.deepEqual(at([{ id: "a1", y: 0 }], ["", label]), [])
})
