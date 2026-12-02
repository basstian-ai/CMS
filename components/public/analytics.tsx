"use client";

import { createContext, Suspense } from "react";
import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

export const PublicAnalyticsEnabled = createContext(false);

function stripUrlParameters(event: BeforeSendEvent) {
  const url = new URL(event.url, window.location.origin);
  url.search = "";
  url.hash = "";
  return { ...event, url: url.href };
}

export function PublicAnalytics({ children }: { children: React.ReactNode }) {
  return (
    <PublicAnalyticsEnabled.Provider value={true}>
      {children}
      <Suspense fallback={null}>
        <Analytics beforeSend={stripUrlParameters} />
      </Suspense>
    </PublicAnalyticsEnabled.Provider>
  );
}
