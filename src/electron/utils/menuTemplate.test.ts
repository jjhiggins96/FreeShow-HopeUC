import { beforeEach, describe, expect, it, vi } from "vitest"

const platform = vi.hoisted(() => ({ isMac: true, isProd: true }))
const sendToMain = vi.hoisted(() => vi.fn())

vi.mock("electron", () => ({ app: { name: "Hope UC Studio" } }))
vi.mock("..", () => platform)
vi.mock("../IPC/main", () => ({ sendToMain }))
vi.mock("../IPC/responsesMain", () => ({ openURL: vi.fn() }))

import { template } from "./menuTemplate"

const findSettings = (menus: any[]) => menus.flatMap((menu) => menu.submenu.map((item: any) => ({ ...item, menu: menu.label }))).filter((item) => item.accelerator === "Cmd+,")

describe("menu bar", () => {
    beforeEach(() => {
        platform.isMac = true
        sendToMain.mockClear()
    })

    it("opens settings from the app menu on macOS", () => {
        const [settings, ...others] = findSettings(template({}))
        expect(others).toEqual([])
        expect(settings).toMatchObject({ menu: "Hope UC Studio", label: "Settings…" })

        settings.click()
        expect(sendToMain).toHaveBeenCalledWith("MENU", "open_settings")
    })

    it("is translated", () => {
        expect(findSettings(template({ menu: { settings: "Innstillinger" } } as any))[0].label).toBe("Innstillinger…")
    })

    it("has a menu for each settings page, next to the others", () => {
        const pages = { general: "General", display_settings: "Screens", styles: "Styles", audio: "Audio", connection: "Connection", files: "Storage", profiles: "Profiles", other: "Other" }
        const menus = template({ settings: { ...pages, looks: "Looks" } } as any)
        expect(menus.map((menu: any) => menu.label)).toEqual(["Hope UC Studio", "File", "Edit", "View", ...Object.values(pages), "Help"])

        menus.find((menu: any) => menu.label === "Screens").submenu[0].click()
        expect(sendToMain).toHaveBeenCalledWith("MENU", "open_settings_display_settings")
    })

    it("has Looks in the Screens menu", () => {
        const menus = template({ settings: { display_settings: "Screens", looks: "Looks", styles: "Styles" } } as any)
        const labels = (name: string) => menus.find((menu: any) => menu.label === name).submenu.map((item: any) => item.label)
        expect(labels("Screens")).toEqual(["Open", "Looks"])
        expect(labels("Styles")).toEqual(["Open"])

        menus.find((menu: any) => menu.label === "Screens").submenu[1].click()
        expect(sendToMain).toHaveBeenCalledWith("MENU", "open_settings_looks")
    })

    it("is not added on other systems, which keep the button in the window", () => {
        platform.isMac = false
        const menus = template({ settings: { general: "General" } } as any)
        expect(findSettings(menus)).toEqual([])
        expect(menus.map((menu: any) => menu.label)).toEqual(["File", "Edit", "View", "Help"])
    })
})
