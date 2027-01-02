import type { Arrangement, CornerPin, OutputColor } from "./ScreenLayout"
import type { Cropping, Resolution } from "./Settings"
import type { OutBackground, OutScene, OutSlide, OutTransition } from "./Show"
import type { OutVisuals } from "./Visuals"

export interface Outputs {
    [key: string]: Output
}

export interface Output {
    id?: string
    hideFromPreview?: boolean
    stageOutput?: string
    enabled: boolean
    active: boolean
    name: string
    color: string
    bounds: { x: number; y: number; width: number; height: number }
    boundsLocked?: boolean
    cropping?: Cropping
    blending?: { left: number; right: number; rotate: number; opacity: number; centered: boolean; offset: number }
    screen: string | null
    /** the screen is spread over more outputs than this one */
    arrangement?: Arrangement
    /** not connected yet, so it is only shown in the app */
    placeholder?: boolean
    /** name of the (first) output, when it is not a display */
    outputName?: string
    colorAdjust?: OutputColor
    cornerPin?: CornerPin
    /** shown behind everything instead of the background of the theme */
    screenColor?: { enabled: boolean; color: string }
    alwaysOnTop?: boolean
    transparent?: boolean
    ndi?: boolean
    ndiData?: any
    omt?: boolean
    omtData?: any
    blackmagic?: boolean
    blackmagicData?: any
    webrtc?: boolean
    webrtcData?: { url?: string; token?: string; streaming?: boolean; startedAt?: number; fps?: string | number; bitrate?: string | number }
    rtmp?: boolean
    rtmpData?: RtmpData
    forcedResolution?: Resolution
    invisible?: boolean
    taskbar?: boolean
    style?: string
    /** set by the live look: used instead of the layers of the style */
    lookLayers?: string[]
    /** set when the live look has changed the style, so it can be changed back */
    lookStyle?: { applied: string; base: string }
    show?: any
    out?: OutData
}

export interface SyncedOutputs {
    [id: string]: string
}

// RTMP
export interface RtmpDestination {
    id: string
    url: string
    key: string
    enabled: boolean
    /** url is a file path: the encoded stream is recorded there instead of being sent */
    file?: boolean
}
export interface RtmpData {
    streaming?: boolean
    startedAt?: number
    fps?: string | number
    bitrate?: string | number
    rateControl?: "cbr" | "vbr"
    encoder?: string
    destinations?: RtmpDestination[]
    url?: string // deprecated, only used in v1.6.4
    key?: string // deprecated, only used in v1.6.4
}
export type RtmpDestinationState = "idle" | "connecting" | "live" | "reconnecting" | "error"
export interface RtmpStatus {
    /**
     * `restarts`/`lastIssue` persist for the whole stream rather than clearing on recovery: a
     * destination that keeps dropping and reconnecting reads as healthy from `state` alone.
     */
    [destinationId: string]: { state: RtmpDestinationState; error?: string; restarts?: number; lastIssue?: string }
}
export interface StreamStats {
    fps: number
    bitrate: number
}

/** shown in the corner of each display */
export interface OutputStatsData {
    graphicsMemoryMB: number
}

export interface OutData {
    refresh?: number
    background?: null | OutBackground
    visuals?: null | OutVisuals
    slide?: null | OutSlide
    effects?: string[]
    overlays?: string[]
    transition?: null | OutTransition
    scene?: null | OutScene
    /** the words are always shown, e.g. in a small picture of a slide (see areWordsHidden) */
    showWords?: boolean
}

export interface Animation {
    actions: AnimationAction[]
    repeat?: boolean
    easing?: string
}

export interface AnimationAction {
    type: "change" | "set" | "wait"
    id?: "background" | "text" | "item"
    key?: string
    extension?: string
    value?: number
    duration: number
}
