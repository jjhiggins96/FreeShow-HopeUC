/** what one screen shows in a look: anything not set follows the style of the screen */
export interface LookOutput {
    layers?: string[]
    style?: string
}

export interface Look {
    name: string
    outputs: { [outputId: string]: LookOutput }
}

export interface Looks {
    [id: string]: Look
}
