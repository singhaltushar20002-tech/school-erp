import { afterEach, describe, expect, it } from "vitest"

import { randomId } from "./random-id"

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const original = crypto.randomUUID

describe("randomId", () => {
  afterEach(() => {
    Object.defineProperty(crypto, "randomUUID", {
      value: original,
      configurable: true,
    })
  })

  it("returns a v4 UUID", () => {
    expect(randomId()).toMatch(UUID)
  })

  it("works where crypto.randomUUID is missing (plain http)", () => {
    Object.defineProperty(crypto, "randomUUID", {
      value: undefined,
      configurable: true,
    })
    const a = randomId()
    expect(a).toMatch(UUID)
    expect(randomId()).not.toBe(a)
  })
})
