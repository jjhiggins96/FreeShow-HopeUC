import type { Themes } from "../../../../types/Settings"

export const defaultThemes: { [key: string]: Themes } = {
    default: {
        name: "default",
        default: true,
        font: {
            family: "",
            size: "1em"
        },
        colors: {
            primary: "#141414",
            "primary-lighter": "#242424",
            "primary-darker": "#0a0a0a",
            "primary-darkest": "#000000",
            text: "#ffffff",
            textInvert: "#000000",
            "secondary-text": "#000000",
            secondary: "#ffffff",
            "secondary-opacity": "rgba(255, 255, 255, 0.4)",
            hover: "rgb(255 255 255 / 0.08)",
            focus: "rgb(255 255 255 / 0.16)"
        }
    },
    light: {
        name: "light",
        default: true,
        font: {
            family: "",
            size: "1em"
        },
        colors: {
            primary: "#DADDE2",
            "primary-lighter": "#B0B5C0",
            "primary-darker": "#E8EAED",
            "primary-darkest": "#EFF2F6",
            text: "#333748",
            textInvert: "#f0f0ff",
            "secondary-text": "#131313",
            secondary: "#F0008C",
            "secondary-opacity": "rgb(230 52 156 / 0.5)",
            hover: "rgb(0 0 0 / 0.05)",
            focus: "rgb(0 0 0 / 0.1)"
        }
    },
    blue: {
        name: "Blue",
        font: {
            family: "Trebuchet MS",
            size: "1em"
        },
        colors: {
            primary: "#323743",
            "primary-lighter": "#454C5E",
            "primary-darker": "#23242F",
            "primary-darkest": "#191929",
            text: "#F0F6FF",
            textInvert: "#404154",
            "secondary-text": "#F0F6FF",
            secondary: "#338BFF",
            "secondary-opacity": "rgba(51, 139, 255, 0.5)",
            hover: "rgb(255 255 255 / 0.05)",
            focus: "rgb(255 255 255 / 0.1)"
        }
    },
    charcoal: {
        name: "Charcoal",
        font: {
            family: "",
            size: "1em"
        },
        colors: {
            primary: "#292929",
            "primary-lighter": "#303030",
            "primary-darker": "#1e1e1e",
            "primary-darkest": "#121212",
            text: "#d0d0d0",
            textInvert: "#131313",
            "secondary-text": "#808080",
            secondary: "#8f8f8f",
            "secondary-opacity": "rgb(143 143 143 / 0.5)",
            hover: "rgb(208 208 208 / 0.05)",
            focus: "rgb(208 208 208 / 0.1)"
        }
    }
}

// built-in themes that were removed: dropped from saved settings, and a removed selected theme falls back to "default"
export const removedThemes = ["dark", "white", "black", "sea", "aqua", "papyrus", "terminal"]
