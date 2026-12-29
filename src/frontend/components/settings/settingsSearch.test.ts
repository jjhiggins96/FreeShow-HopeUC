import fs from "fs"
import path from "path"
import { describe, expect, it } from "vitest"
import { settingsTabs } from "../../../types/Tabs"
import { searchSettings } from "./settingsSearch"

const strings = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../../../public/lang/en.json"), "utf8"))
const translate = (id: string) => {
    const [group, key] = id.split(".")
    const text = strings[group]?.[key]
    if (typeof text !== "string") throw new Error(`Missing text: ${id}`)
    return text
}
const search = (value: string) => searchSettings(settingsTabs, value, translate)

describe("searchSettings", () => {
    it("lists all pages without a search", () => {
        expect(search(" ").map((a) => a.tab)).toEqual(settingsTabs)
    })

    it("finds pages by name first", () => {
        expect(search("scre")[0].tab).toBe("display_settings")
    })

    it("finds what is on a page", () => {
        expect(search("language")).toEqual([{ tab: "general", found: ["Language"] }])
        expect(search("remoteshow")).toEqual([{ tab: "connection", found: ["RemoteShow"] }])
        // no content provider can be connected
        expect(search("planning")).toEqual([])
        expect(search("nothing like this")).toEqual([])
    })
})
