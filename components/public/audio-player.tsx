"use client";
import { useRef, useState } from "react";

export function AudioPlayer({
  url,
  title,
  english = false,
  compact = false,
}: {
  url: string;
  title: string;
  english?: boolean;
  compact?: boolean;
}) {
  const audio = useRef<HTMLAudioElement>(null);
  const [open, setOpen] = useState(!compact);
  const [failed, setFailed] = useState(false);
  return (
    <div className={"bk-audio" + (compact ? " compact" : "")}>
      {!open && (
        <button
          type="button"
          className="bk-play"
          aria-label={(english ? "Play " : "Spill av ") + title}
          onClick={() => {
            setOpen(true);
            void audio.current?.play().catch(() => setFailed(true));
          }}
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
        preload="none"
        src={url}
        aria-label={title}
        onError={() => setFailed(true)}
      />
      {failed && (
        <p role="status">
          {english ? "Unable to play here." : "Kunne ikke spille av her."}{" "}
          <a href={url}>{english ? "Open audio file" : "Åpne lydfilen"}</a>
        </p>
      )}
    </div>
  );
}
