import assert from "node:assert/strict"
import { test } from "node:test"
import { resolve, SETTINGS, step, type Setting } from "../src/settings.ts"

test("every setting is consistent", () => {
  const all = SETTINGS as readonly Setting[]
  assert.equal(new Set(all.map((setting) => setting.key)).size, all.length)
  for (const { key, choices, default: value, needs } of all) {
    assert.ok(choices.some((choice) => choice.value === value), `${key}: the default is a choice`)
    if (needs) assert.equal(typeof all.find((other) => other.key === needs)?.default, "boolean", `${key}: needs a switch`)
  }
})

test("saved choice, then cli.json options, then default", () => {
  assert.equal(resolve("minimapStyle", { minimapStyle: "tree" }, { minimapStyle: "slim" }), "tree")
  assert.equal(resolve("minimapStyle", {}, { minimapStyle: "slim" }), "slim")
  assert.equal(resolve("minimapStyle", {}), "rail")
  assert.equal(resolve("minimapStyle", { minimapStyle: "gone" }, { minimapStyle: 7 }), "rail")
  assert.equal(resolve("minimap", { minimap: false }), false)
})

test("stepping wraps around in both directions", () => {
  assert.equal(step("icons", "plain", 1), "nerd")
  assert.equal(step("scrollGlide", 30, -1), 120)
  assert.equal(step("minimap", true, 1), false)
})
