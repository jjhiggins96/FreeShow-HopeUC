import { describe, expect, it } from "vitest"
import { getYouTubeVideoId } from "./playerHelper"

describe("getYouTubeVideoId", () => {
    it.each(["https://www.youtube.com/watch?v=X-AJdKty74M", "https://www.youtube.com/watch?app=desktop&v=X-AJdKty74M&t=82s", "https://www.youtube.com/live/X-AJdKty74M?si=abc", "https://m.youtube.com/watch?v=X-AJdKty74M", "https://youtu.be/X-AJdKty74M?si=abc", "https://www.youtube.com/shorts/X-AJdKty74M", "https://www.youtube-nocookie.com/embed/X-AJdKty74M", " youtube.com/live/X-AJdKty74M "])("finds the video in %s", (url) => expect(getYouTubeVideoId(url)).toBe("X-AJdKty74M"))

    it.each(["https://www.youtube.com/@hopeuc/live", "https://www.youtube.com/playlist?list=PL1234567890", "https://www.youtube.com/embed/live_stream?channel=UC123", "https://www.youtube.com/watch?v=short", "https://notyoutube.com/watch?v=X-AJdKty74M", "https://example.com/?v=X-AJdKty74M", "https://hopeuc.com", ""])("leaves %s as a website", (url) => expect(getYouTubeVideoId(url)).toBe(""))
})
