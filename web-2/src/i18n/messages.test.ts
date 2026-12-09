import { describe, expect, it } from "vitest"

import en from "../../messages/en.json"
import hi from "../../messages/hi.json"

import { LOCALES } from "./config"

const catalogs = { en, hi }

/** Every leaf key as a dotted path: `common.languages.hi`. */
function keys(messages: object, prefix = ""): string[] {
  return Object.entries(messages).flatMap(([key, value]) =>
    value && typeof value === "object"
      ? keys(value, `${prefix}${key}.`)
      : [`${prefix}${key}`]
  )
}

describe("message catalogs", () => {
  it("exist for every locale", () => {
    expect(Object.keys(catalogs).sort()).toEqual([...LOCALES].sort())
  })

  it.each(["hi"] as const)("have the same keys in %s and English", (locale) => {
    expect(keys(catalogs[locale]).sort()).toEqual(keys(en).sort())
  })

  it.each(["hi"] as const)("keep every {placeholder} in %s", (locale) => {
    const value = (messages: object, path: string) =>
      path
        .split(".")
        .reduce<unknown>(
          (node, key) => (node as Record<string, unknown>)[key],
          messages
        ) as string
    const args = (text: string) =>
      // `{name}` and ICU arguments (`{count, plural, …}`), once each.
      [...new Set([...text.matchAll(/\{(\w+)[,}]/g)].map((m) => m[1]))].sort()
    for (const path of keys(en)) {
      expect(args(value(catalogs[locale], path)), path).toEqual(
        args(value(en, path))
      )
    }
  })

  it.each(["hi"] as const)(
    "translate every English sentence in %s",
    (locale) => {
      // Text that stays Latin on purpose: a language's own name, a school
      // address (slugs are ASCII), sample input.
      const latinOnPurpose = new Set([
        // UPI is the payment system's own name.
        "dashboard.finance.channels.upi",
        "fees.channels.upi",
        "canteen.wallets.upi",
        // An accession number format, the same in every language.
        "library.accessionPlaceholder",
        // An example web address, the same in every language.
        "domainsScreen.hostnamePlaceholder",
        "fees.log.byMode.upi",
        "common.languages.en",
        "findSchool.addressPlaceholder",
        "findSchool.emailPlaceholder",
        "signup.slugPlaceholder",
        "signup.emailPlaceholder",
        "signup.schoolNamePlaceholder",
        "auth.login.emailPlaceholder",
        "auth.forgot.emailPlaceholder",
        "onboarding.profile.emailPlaceholder",
        // EIIN is the board's own acronym, written in Latin letters.
        "onboarding.profile.eiin",
        "onboarding.finish.details.eiin",
        // Sample input for the home page's English fields (each has a Bangla twin).
        "settings.homePage.hero.taglinePlaceholder",
        "settings.homePage.facts.labelPlaceholder",
        "settings.homePage.highlights.titlePlaceholder",
        "settings.homePage.admission.notePlaceholder",
      ])
      const at = (messages: object, path: string) =>
        path
          .split(".")
          .reduce<unknown>(
            (node, key) => (node as Record<string, unknown>)[key],
            messages
          ) as string
      const untranslated = keys(en).filter((path) => {
        const english = at(en, path)
        return (
          !latinOnPurpose.has(path) &&
          at(catalogs[locale], path) === english &&
          /[A-Za-z]{3,}/.test(english.replace(/\{[^}]*\}/g, ""))
        )
      })
      expect(untranslated).toEqual([])
    }
  )

  it("have no empty strings", () => {
    const empty = (messages: object) =>
      keys(messages).filter((path) => {
        const value = path
          .split(".")
          .reduce<unknown>(
            (node, key) => (node as Record<string, unknown>)[key],
            messages
          )
        return typeof value !== "string" || value.trim() === ""
      })
    for (const messages of Object.values(catalogs)) {
      expect(empty(messages)).toEqual([])
    }
  })
})
