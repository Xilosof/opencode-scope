import assert from "node:assert/strict"
import { test } from "node:test"
import { groupBuckets, splitCells } from "../src/lib/context-groups.ts"
import { ago, compact, cut, duration, fit, preciseDuration, rounded } from "../src/lib/text.ts"

test("text helpers", () => {
  assert.equal(cut("привет", 4), "при…")
  assert.equal(fit("ab", 4), "ab  ")
  assert.deepEqual([5_000, 62_000, 3_900_000].map(duration), ["5s", "1m 02s", "1h 05m"])
  assert.deepEqual([450, 3400, 125_000, -1].map(preciseDuration), ["450ms", "3.4s", "2m 05s", ""])
  assert.deepEqual([999, 58_165, 2_500_000].map(compact), ["999", "58.2K", "2.5M"])
  assert.deepEqual([640, 5_300, 200_000, 999_900, 1_050_000].map(rounded), ["640", "5K", "200K", "1M", "1.1M"])
  assert.deepEqual([10_000, 7_200_000, 200_000_000].map((ms) => ago(0, ms)), ["now", "2h", "2d"])
})

test("groups context buckets without losing any", () => {
  const shares = groupBuckets([
    { id: "baseline", tokens: 10 },
    { id: "files", tokens: 60 },
    { id: "media", tokens: 20 },
    { id: "added-later", tokens: 10 },
  ])
  assert.deepEqual(shares.map(({ short, tokens }) => [short, tokens]), [["system", 10], ["files", 80], ["chat", 10]])
  assert.deepEqual(groupBuckets([]), [])
})

test("bar cells always fill the width and keep small groups visible", () => {
  for (const shares of [[0.11, 0.09, 0.46, 0.11, 0.08, 0.11, 0.04], [0.97, 0.01, 0.01, 0.01], [0.5, 0.496, 0.004], [1]]) {
    const cells = splitCells(shares, 36)
    assert.equal(cells.reduce((a, b) => a + b), 36)
    shares.forEach((share, i) => assert.equal(cells[i] > 0, share >= 0.01))
  }
})
