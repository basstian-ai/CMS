"use client";
import { useEffect, useRef, useState } from "react";
import type { ContentItem } from "../../../lib/types";

export type LocalDraft = {
  value: ContentItem;
  version: number;
  reason: string;
  when: string;
  manualPath: boolean;
  changed: (keyof ContentItem)[];
};

export function useLocalDraft(
  key: string,
  draft: LocalDraft,
  dirty: boolean,
  restore: (draft: LocalDraft) => void,
) {
  const [ready, setReady] = useState(false);
  const [recovered, setRecovered] = useState(false);
  const [older, setOlder] = useState<LocalDraft>();
  const committed = useRef(false);
  const restoreInitial = useRef(restore);
  const initialVersion = useRef(draft.version);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(key);
      if (raw) {
        const saved: LocalDraft = JSON.parse(raw);
        if (saved.value && typeof saved.value.title === "string") {
          if (saved.version === initialVersion.current) {
            restoreInitial.current(saved);
            setRecovered(true);
          } else setOlder(saved);
        }
      }
    } catch {
      /* Browser storage is optional. Navigation warnings still work. */
    }
    setReady(true);
  }, [key]);

  useEffect(() => {
    if (!ready || older || committed.current) return;
    try {
      if (dirty) sessionStorage.setItem(key, JSON.stringify(draft));
      else sessionStorage.removeItem(key);
    } catch {
      /* Saving in the CMS remains available. */
    }
  }, [ready, older, key, dirty, draft]);

  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      if (committed.current) return;
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function forget() {
    committed.current = true;
    try {
      sessionStorage.removeItem(key);
    } catch {
      /* Storage disabled. */
    }
  }
  function guard(e: { preventDefault(): void }) {
    if (
      dirty &&
      !committed.current &&
      !window.confirm("Du har ulagrede endringer. Vil du forlate redigeringen?")
    )
      e.preventDefault();
  }
  return {
    ready,
    recovered,
    older,
    clearOlder: () => setOlder(undefined),
    reset: () => {
      setOlder(undefined);
      setRecovered(false);
    },
    forget,
    guard,
  };
}
