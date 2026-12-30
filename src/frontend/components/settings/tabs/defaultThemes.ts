import type { Themes } from "../../../../types/Settings"

// The app has one look: charcoal with white text.
// The color of toggles & dropdowns is --control in public/global.css
export const defaultThemes: { [key: string]: Themes } = {
    default: {
        name: "default",
        default: true,
        font: {
            family: "",
            size: "1em"
        },
        colors: {
            primary: "#292929",
            "primary-lighter": "#3a3a3a",
            "primary-darker": "#1e1e1e",
            "primary-darkest": "#121212",
            text: "#ffffff",
            textInvert: "#131313",
            "secondary-text": "#131313",
            secondary: "#ffffff",
            "secondary-opacity": "rgba(255, 255, 255, 0.4)",
            hover: "rgb(255 255 255 / 0.08)",
            focus: "rgb(255 255 255 / 0.16)"
        }
    }
}
