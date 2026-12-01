"use client";

import { useState } from "react";
import type { LibraryFile } from "../../../lib/cms/media-library";

const pageSize = 12;

export function Gallery({ files, value, choose }: {
  files: LibraryFile[];
  value?: string;
  choose?: (file: LibraryFile) => void;
}) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(0);
  const term = query.trim().toLocaleLowerCase("nb");
  const matches = files.filter(file => file.type.startsWith(type) &&
    (file.label + " " + file.url.split("/").pop()).toLocaleLowerCase("nb").includes(term));
  const pages = Math.ceil(matches.length / pageSize);
  const current = Math.min(page, Math.max(0, pages - 1));
  const start = current * pageSize;
  return (
    <div className="bk-gallery">
      <div className="bk-gallery-tools">
        <label>Søk i biblioteket
          <input type="search" placeholder="Søk etter navn eller filnavn" value={query}
            onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }}
            onChange={e => { setQuery(e.target.value); setPage(0); }} />
        </label>
        {!choose && <label>Filtype
          <select value={type} onChange={e => { setType(e.target.value); setPage(0); }}>
            <option value="">Alle filer</option><option value="image/">Bilder</option><option value="audio/">Lyd</option>
          </select>
        </label>}
      </div>
      <small role="status">{matches.length ? `Viser ${start + 1}–${Math.min(start + pageSize, matches.length)} av ${matches.length}` :
        files.length ? "Ingen treff. Prøv et annet søk eller filter." : "Ingen tilgjengelige filer ennå."}</small>
      <div className="bk-gallery-grid">
        {matches.slice(start, start + pageSize).map(file => {
          const card = <>
            {file.type.startsWith("image/") ? <img src={file.url} alt="" loading="lazy" /> : <span className="bk-audio-tile">♫ MP3</span>}
            <span>{file.label}</span>
          </>;
          return choose ?
            <button key={file.url} type="button" className="bk-file-tile" aria-pressed={value === file.url} onClick={() => choose(file)}>{card}</button> :
            <a key={file.url} className="bk-file-tile" href={file.url} target="_blank" rel="noreferrer">{card}</a>;
        })}
      </div>
      {pages > 1 && <div className="bk-controls">
        <button className="bk-secondary" type="button" disabled={!current} onClick={() => setPage(current - 1)}>Forrige</button>
        <span>Side {current + 1} av {pages}</span>
        <button className="bk-secondary" type="button" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}>Neste</button>
      </div>}
    </div>
  );
}
