"use client";
import { useContext, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { track } from "@vercel/analytics";
import { sermonPlaybackEvent } from "@/lib/site-analytics";
import { PublicAnalyticsEnabled } from "./analytics";

export function AudioPlayer({
  url,
  title,
  english = false,
  compact = false,
  trackPlayback = false,
}: {
  url: string;
  title: string;
  english?: boolean;
  compact?: boolean;
  trackPlayback?: boolean;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const analytics = useContext(PublicAnalyticsEnabled);
  const trackedUrl = useRef<string | null>(null);
  const [open, setOpen] = useState(!compact);
  const [failed, setFailed] = useState(false);
  function play() {
    const player = audio.current;
    if (!player) return;
    if (!open) flushSync(() => setOpen(true));
    player.focus();
    if (failed) player.load();
    setFailed(false);
    void player.play().catch((error: unknown) => {
      // A listener can pause while the request is still in flight.
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setFailed(true);
    });
  }
  return (
    <div className={"bk-audio" + (compact ? " compact" : "")}>
      {!open && (
        <button
          type="button"
          className="bk-play"
          aria-label={(english ? "Play " : "Spill av ") + title}
          onClick={play}
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M4 2.1v11.8L14 8z" />
          </svg>
        </button>
      )}
      <audio
        ref={audio}
        hidden={!open}
        controls
        tabIndex={open ? 0 : -1}
        preload="none"
        src={url}
        aria-label={title}
        onError={() => setFailed(true)}
        onPlaying={() => {
          if (!analytics || !trackPlayback || trackedUrl.current === url) return;
          trackedUrl.current = url;
          track(sermonPlaybackEvent);
        }}
        onEnded={() => { trackedUrl.current = null; }}
      />
      {failed && (
        <div className="bk-player-error">
          <p role="status">
            {english
              ? "The recording could not be loaded. Please try again later if the audio server is unavailable."
              : "Lydopptaket kunne ikke lastes. Hvis lydserveren er utilgjengelig, kan du prøve igjen senere."}
          </p>
          <button type="button" onClick={play}>
            {english ? "Try again" : "Prøv igjen"}
          </button>
          {compact && (
            <a href={url}>{english ? "Open audio file" : "Åpne lydfilen"}</a>
          )}
        </div>
      )}
    </div>
  );
}
