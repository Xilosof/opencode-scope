import assert from "node:assert/strict"
import { test } from "node:test"
import { detailOf, sessionItems } from "../src/lib/activity.ts"
import { agent, text, thought, tool, user } from "./fixtures.ts"

test("lists calls and thoughts in order, with status and error", () => {
  const items = sessionItems([
    agent("a1", thought("**Plan**\nmore"), tool("t1", "bash", "completed", { input: { command: "git status" } })),
    agent("a2", text("hi"), tool("t2", "grep", "error", { error: { message: "no matches" } }), tool("t3", "edit", "running")),
  ])
  assert.deepEqual(
    items.map(({ kind, status, name, detail, error }) => [kind, status, name, detail, error]),
    [
      ["think", "done", "thinking", "Plan", undefined],
      ["shell", "done", "shell", "git status", undefined],
      ["search", "error", "grep", "", "no matches"],
      ["edit", "active", "edit", "", undefined],
    ],
  )
})

test("an execute call shows the calls its script made", () => {
  const toolCalls = [
    { tool: "read", status: "completed", input: { path: "a.ts" } },
    { tool: "webfetch", status: "running" },
  ]
  const items = sessionItems([agent("a1", tool("t1", "execute", "running", { metadata: { toolCalls } }))])
  assert.deepEqual(items.map(({ kind, status }) => [kind, status]), [["read", "done"], ["web", "active"]])
})

test("lastTurn keeps only the answer to the latest user message", () => {
  const messages = [user("u1", "one"), agent("a1", tool("t1", "read")), user("u2", "two"), agent("a2", tool("t2", "edit"))]
  assert.deepEqual(sessionItems(messages, true).map((item) => item.kind), ["edit"])
  assert.equal(sessionItems(messages).length, 2)
})

test("picks the telling part of an input", () => {
  assert.equal(detailOf({ timeout: 5, command: "ls" }), "ls")
  assert.equal(detailOf({ other: "value" }), "value")
  assert.equal(detailOf(undefined), "")
})
