/** place a menu by its button: not cut off by the column, and scrolls when there is more than there is room for */
export function getMenuPosition(button: HTMLElement, minSpace = 250) {
    const GAP = 4
    const box = button.getBoundingClientRect()
    const below = window.innerHeight - box.bottom
    const upwards = below < minSpace && box.top > below
    return `left: ${box.left}px;width: ${box.width}px;max-height: ${(upwards ? box.top : below) - GAP * 3}px;` + (upwards ? `bottom: ${window.innerHeight - box.top + GAP}px;` : `top: ${box.bottom + GAP}px;`)
}
