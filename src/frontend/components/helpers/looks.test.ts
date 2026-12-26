import { describe, expect, it } from "vitest"
import type { Outputs } from "../../../types/Output"
import { applyLook, getLookLayers, getOutputLayers, isLayerShown, setLayerShown } from "./looks"

const styles: any = { full: { name: "Full" }, thirds: { name: "Lower thirds", layers: ["slide"] } }
const getOutputs = () => ({ main: { style: "full" }, tv: {}, stage: { stageOutput: "s1", style: "full" } }) as any as Outputs

describe("looks", () => {
    it("uses the look before the style, and the style before the default", () => {
        expect(getOutputLayers({ lookLayers: ["overlays"] } as any, styles.thirds)).toEqual(["overlays"])
        expect(getOutputLayers({} as any, styles.thirds)).toEqual(["slide"])
        expect(getOutputLayers(undefined, undefined)).toEqual(["background", "slide", "overlays"])
        // nothing ticked is not the same as not set
        expect(getLookLayers({ layers: [] }, styles.thirds)).toEqual([])
    })

    it("turns layers on and off", () => {
        let layers = ["background", "slide", "overlays"]
        for (const layer of ["overlays", "effects", "slide", "background"] as const) {
            expect(isLayerShown(layers, layer)).toBe(true)
            layers = setLayerShown(layers, layer, false)
            expect(isLayerShown(layers, layer)).toBe(false)
        }
        expect(isLayerShown(layers, "standalone")).toBe(true)
        layers = setLayerShown(layers, "standalone", false)
        expect(isLayerShown(layers, "standalone")).toBe(false)
        // always shown together with the background
        expect(isLayerShown(setLayerShown(layers, "background", true), "standalone")).toBe(true)
    })

    it("goes back to the screens own settings", () => {
        const outputs = getOutputs()
        expect(applyLook(outputs, { main: { style: "thirds", layers: ["slide"] }, tv: { layers: [] } }, styles)).toEqual(["main"])
        expect(outputs.main).toMatchObject({ style: "thirds", lookLayers: ["slide"] })
        expect(outputs.tv.lookLayers).toEqual([])

        expect(applyLook(outputs, null, styles)).toEqual(["main"])
        expect(outputs).toEqual({ ...getOutputs(), tv: {} })
    })

    it("remembers the own style through several looks", () => {
        const outputs = getOutputs()
        applyLook(outputs, { tv: { style: "thirds" } }, styles)
        applyLook(outputs, { tv: { style: "full" } }, styles)
        applyLook(outputs, {}, styles)
        expect(outputs.tv.style).toBe("")
    })

    it("keeps a style that was changed by hand", () => {
        const outputs = getOutputs()
        applyLook(outputs, { tv: { style: "thirds" } }, styles)
        outputs.tv.style = "full"
        applyLook(outputs, null, styles)
        expect(outputs.tv.style).toBe("full")
    })

    it("ignores deleted styles and stage screens", () => {
        const outputs = getOutputs()
        expect(applyLook(outputs, { main: { style: "gone" }, stage: { style: "thirds", layers: [] } }, styles)).toEqual([])
        expect(outputs).toEqual(getOutputs())
    })
})
