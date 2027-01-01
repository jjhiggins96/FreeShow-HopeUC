// Shows keep the path of their media, so files that are moved in the app are remembered (special.movedMedia)

export type MediaMove = { from: string; to: string }

const MAX_MOVES = 1000

/** where a file is now, also when the folder it's in was moved or renamed, or it was moved many times */
export function followMoves(path: string, moves: MediaMove[]) {
    return moves.reduce((current, { from, to }) => {
        if (current === from) return to
        const isInside = current.startsWith(from) && ["/", "\\"].includes(current[from.length])
        return isInside ? to + current.slice(from.length) : current
    }, path)
}

/** the oldest are left out if there are too many */
export const addMoves = (moves: MediaMove[] | undefined, added: MediaMove[]) => [...(moves || []), ...added].slice(-MAX_MOVES)
