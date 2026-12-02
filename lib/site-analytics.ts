export const sermonPlaybackEvent = "sermon_playback";

export function analyticsEnabled() {
  return process.env.VERCEL_ENV === "production" && process.env.BK_ANALYTICS_ENABLED === "1";
}
