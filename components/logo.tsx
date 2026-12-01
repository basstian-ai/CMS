import type { Site } from "../lib/types";

export function Logo({ site }: { site: Site }) {
  return (
    <img
      className={site === "skole" ? "bk-logo school-logo" : "bk-logo"}
      src={
        site === "skole"
          ? "/brand/kulturskolen-logo.webp"
          : "/brand/bykirken-logo.webp"
      }
      alt={site === "skole" ? "Bykirken Kulturskole" : "Bykirken"}
      width={site === "skole" ? 500 : 510}
      height={site === "skole" ? 168 : 141}
    />
  );
}
