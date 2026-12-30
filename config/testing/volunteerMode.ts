import { expect, type ElectronApplication, type Page } from "@playwright/test"

// Volunteer mode is only turned on and off in the settings.

const clickMenu = (app: ElectronApplication, id: string) => app.evaluate(({ BrowserWindow }, data) => BrowserWindow.getAllWindows().forEach((w) => w.webContents.getURL().includes("index.html") && w.webContents.send("MAIN", { channel: "MENU", data })), id)

export const serviceOrder = (main: Page) => main.locator(".top button", { hasText: "Service order" })

export async function turnOnVolunteerMode(app: ElectronApplication, main: Page) {
    await clickMenu(app, "settings:general")
    await main.getByTestId("settings_window").locator("[role=switch]", { hasText: "Turn on volunteer mode" }).click()
    await expect(main.getByTestId("settings_window")).toHaveCount(0)
    await expect(serviceOrder(main)).toBeVisible()
}

export async function turnOffVolunteerMode(app: ElectronApplication, main: Page) {
    await clickMenu(app, "settings")
    await main.getByTestId("settings_window").getByText("Turn off volunteer mode").click()
    await expect(main.getByTestId("settings_window")).toHaveCount(0)
    await expect(serviceOrder(main)).toHaveCount(0)
}
