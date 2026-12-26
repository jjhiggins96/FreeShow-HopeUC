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

    it("is not added on other systems, which keep the button in the window", () => {
        platform.isMac = false
        expect(findSettings(template({}))).toEqual([])
    })
})
