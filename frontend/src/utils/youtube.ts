const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

const YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
  "youtu.be",
  "www.youtu.be",
]);

export function extractYouTubeId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    // Allow pasting without protocol (e.g. "youtu.be/abc12345678")
    if (/^(www\.)?(youtube\.com|youtu\.be|m\.youtube\.com|music\.youtube\.com)\//i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return null;
    }
  }

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  if (!YOUTUBE_HOSTS.has(host)) return null;

  let id: string | null = null;

  if (host === "youtu.be" || host === "www.youtu.be") {
    const seg = url.pathname.split("/").filter(Boolean)[0];
    id = seg ?? null;
  } else {
    const vParam = url.searchParams.get("v");
    if (vParam) {
      id = vParam;
    } else {
      const segments = url.pathname.split("/").filter(Boolean);
      // /embed/<id>, /shorts/<id>, /live/<id>, /v/<id>
      if (
        segments.length >= 2 &&
        ["embed", "shorts", "live", "v"].includes(segments[0].toLowerCase())
      ) {
        id = segments[1];
      }
    }
  }

  return id && YOUTUBE_ID_REGEX.test(id) ? id : null;
}

export function isYouTubeUrl(input: string): boolean {
  return extractYouTubeId(input) !== null;
}

export function getYouTubeWatchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function getYouTubeEmbedUrl(videoId: string, autoPlay = false): string {
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0${autoPlay ? "&autoplay=1" : ""}`;
}

export function getYouTubeThumbnailUrl(
  videoId: string,
  quality: "hqdefault" | "mqdefault" | "maxresdefault" = "hqdefault"
): string {
  return `https://i.ytimg.com/vi/${videoId}/${quality}.jpg`;
}
