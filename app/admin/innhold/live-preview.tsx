"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { ContentItem } from "../../../lib/types";
import { previewDraft } from "./preview-action";

export function LivePreview({ item }: { item: ContentItem }) {
  const [open, setOpen] = useState(false);
  const [mobile, setMobile] = useState(true);
  const [frame, setFrame] = useState<HTMLBodyElement | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [availableWidth, setWidth] = useState(0);
  const width = mobile ? 390 : 1280;
  const scale = availableWidth ? Math.min(1, availableWidth / width) : 1;
  useEffect(() => {
    if (!open || !viewport.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, [open]);
  const [page, setPage] = useState<ReactNode>();
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!open) return;
    let current = true;
    setStatus("Oppdaterer forhåndsvisningen …");
    const timer = window.setTimeout(async () => {
      try {
        const result = await previewDraft(item);
        if (!current) return;
        setPage(result.page);
        setStatus(result.error ?? "");
      } catch {
        if (current) {
          setPage(null);
          setStatus("Kunne ikke laste forhåndsvisningen. Lukk og åpne den for å prøve igjen.");
        }
      }
    }, 350);
    return () => { current = false; window.clearTimeout(timer); };
  }, [item, open]);
  return <details onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Forhåndsvis mens du skriver</summary>
    {open && <>
      <div className="bk-controls" role="group" aria-label="Skjermbredde">
        <button type="button" aria-pressed={mobile} onClick={() => setMobile(true)}>Mobil</button>
        <button type="button" aria-pressed={!mobile} onClick={() => setMobile(false)}>Skrivebord</button>
      </div>
      <p role="status">{status}</p>
      <div ref={viewport} className="bk-draft-viewport" style={{ height: 640 * scale }}>
        <iframe title="Forhåndsvisning av utkast" width={width} height={640} style={{ transform: `scale(${scale})` }}
          sandbox="allow-same-origin" srcDoc="<!doctype html><html lang='nb'><head><meta charset='utf-8'></head><body></body></html>"
          onLoad={event => {
            const doc = event.currentTarget.contentDocument;
            if (!doc) return;
            doc.documentElement.dataset.site = item.site;
            for (const sheet of document.querySelectorAll('link[rel="stylesheet"], style')) {
              doc.head.append(sheet.cloneNode(true));
            }
            setFrame(doc.body as HTMLBodyElement);
          }} />
        {frame && createPortal(<div onClickCapture={event => {
          if ((event.target as Element).closest("a")) event.preventDefault();
        }}>{page}</div>, frame)}
      </div>
    </>}
  </details>;
}
