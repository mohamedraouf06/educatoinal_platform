import "dotenv/config";
import { createHash } from "node:crypto";

const BUNNY_STREAM_LIBRARY_ID = process.env.BUNNY_STREAM_LIBRARY_ID;
const BUNNY_STREAM_API_KEY = process.env.BUNNY_STREAM_API_KEY;
const BUNNY_STREAM_TOKEN_AUTH_KEY = process.env.BUNNY_STREAM_TOKEN_AUTH_KEY;

const BUNNY_API_BASE = "https://video.bunnycdn.com/library";

function assertBunnyConfigured() {
  if (!BUNNY_STREAM_LIBRARY_ID || !BUNNY_STREAM_API_KEY) {
    throw new Error(
      "Bunny Stream is not configured. Please set BUNNY_STREAM_LIBRARY_ID and BUNNY_STREAM_API_KEY in .env",
    );
  }
}

export async function createBunnyVideo(title) {
  assertBunnyConfigured();

  const res = await fetch(
    `${BUNNY_API_BASE}/${BUNNY_STREAM_LIBRARY_ID}/videos`,
    {
      method: "POST",
      headers: {
        AccessKey: BUNNY_STREAM_API_KEY,
        "Content-Type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({ title }),
    },
  );

  if (!res.ok) {
    const errorBody = await res.text();
    throw new Error(`Bunny createVideo failed (${res.status}): ${errorBody}`);
  }

  const data = await res.json();
  return data.guid;
}

export async function uploadVideoToBunny(videoId, fileBuffer) {
  assertBunnyConfigured();

  const res = await fetch(
    `${BUNNY_API_BASE}/${BUNNY_STREAM_LIBRARY_ID}/videos/${videoId}`,
    {
      method: "PUT",
      headers: {
        AccessKey: BUNNY_STREAM_API_KEY,
        "Content-Type": "application/octet-stream",
      },
      body: fileBuffer,
    },
  );

  if (!res.ok) {
    const errorBody = await res.text();
    await deleteBunnyVideo(videoId).catch(() => {});
    throw new Error(`Bunny uploadVideo failed (${res.status}): ${errorBody}`);
  }

  return true;
}

export async function deleteBunnyVideo(videoId) {
  assertBunnyConfigured();

  const res = await fetch(
    `${BUNNY_API_BASE}/${BUNNY_STREAM_LIBRARY_ID}/videos/${videoId}`,
    {
      method: "DELETE",
      headers: { AccessKey: BUNNY_STREAM_API_KEY },
    },
  );

  if (!res.ok) {
    console.warn(
      `⚠️ Bunny deleteVideo returned ${res.status} for video ${videoId}`,
    );
  }
}

export async function getBunnyVideoInfo(videoId) {
  assertBunnyConfigured();

  const res = await fetch(`${BUNNY_API_BASE}/${BUNNY_STREAM_LIBRARY_ID}/videos/${videoId}`, {
    method: "GET",
    headers: { AccessKey: BUNNY_STREAM_API_KEY, accept: "application/json" },
  });

  if (!res.ok) {
    throw new Error(`Bunny getVideo failed (${res.status})`);
  }

  const data = await res.json();
  let status = "processing";
  if (data.status === 4) status = "ready";
  else if (data.status === 5 || data.status === 6) status = "error";

  return {
    status,
    encodeProgress: typeof data.encodeProgress === "number" ? data.encodeProgress : 0,
  };
}

export async function getBunnyVideoStatus(videoId) {
  const { status } = await getBunnyVideoInfo(videoId);
  return status;
}

export function getSignedVideoUrl(videoId, expiresInSeconds = 3600) {
  if (!BUNNY_STREAM_LIBRARY_ID) {
    throw new Error("BUNNY_STREAM_LIBRARY_ID is not configured in .env");
  }

  if (!BUNNY_STREAM_TOKEN_AUTH_KEY) {
    return `https://iframe.mediadelivery.net/embed/${BUNNY_STREAM_LIBRARY_ID}/${videoId}`;
  }

  const expires = Math.floor(Date.now() / 1000) + expiresInSeconds;
  const hashableBase = `${BUNNY_STREAM_TOKEN_AUTH_KEY}${videoId}${expires}`;
  const token = createHash("sha256").update(hashableBase).digest("hex");

  return `https://iframe.mediadelivery.net/embed/${BUNNY_STREAM_LIBRARY_ID}/${videoId}?token=${token}&expires=${expires}`;
}

export function withSignedVideoUrl(lesson) {
  if (!lesson.videoUrl) return lesson;
  try {
    return {
      ...lesson,
      videoUrl: getSignedVideoUrl(lesson.videoUrl),
    };
  } catch (err) {
    console.warn(
      `⚠️ Could not build signed Bunny URL for lesson ${lesson._id}:`,
      err.message,
    );
    return { ...lesson, videoUrl: null };
  }
}
