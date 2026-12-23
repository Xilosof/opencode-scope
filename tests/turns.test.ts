import assert from "node:assert/strict"
import { test } from "node:test"
import { answerRows, turnsOf, walkTo } from "../src/lib/turns.ts"
import { agent, text, tool, user } from "./fixtures.ts"

const messages = [
  user("u1", "  hello\nworld"),
  agent("a1", text("# **Title**\nbody")),
  user("u2", "run it"),
  agent("a2", tool("t1", "bash")),
  agent("a3", tool("t2", "bash", "error")),
  agent("a4", text("Started"), tool("t3", "read")),
  agent("a5", tool("t4", "read")),
  agent("a6", text("Finished")),
]

test("collects each message with its answers, calls and errors", () => {
  const [first, second] = turnsOf(messages)
  assert.equal(first.text, "hello")
  assert.deepEqual(first.answers.map((answer) => answer.text), ["Title"])
  assert.deepEqual([second.tools, second.errors], [4, 1])
  assert.deepEqual(second.answers.map(({ text, message, step }) => [text, message, step]), [
    ["Started", "a4", 0],
    ["Finished", "a6", 1],
  ])
})

test("steps skip messages without text, where OpenCode's command does not stop", () => {
  const turns = turnsOf(messages)
  assert.deepEqual(walkTo(1, turns.length, turns[1].answers[0]), ["session.messages_last_user", "session.message.next"])
  assert.deepEqual(walkTo(0, turns.length), ["session.messages_last_user", "session.message.user.previous"])
})

test("answer modes", () => {
  const [, turn] = turnsOf(messages)
  const rows = (mode: Parameters<typeof answerRows>[1]) => answerRows(turn, mode).map(({ answer, count }) => [answer.text, count])
  assert.deepEqual(rows("all"), [["Started", undefined], ["Finished", undefined]])
  assert.deepEqual(rows("last"), [["Finished", undefined]])
  assert.deepEqual(rows("count"), [["Finished", 2]])
  assert.deepEqual(rows("off"), [])
})
