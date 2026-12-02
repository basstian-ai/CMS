import type { ReactNode } from "react";
import styles from "./page-help.module.css";

export function PageHelp({ label = "Hjelp på denne siden", children }: {
  label?: string;
  children: ReactNode;
}) {
  return (
    <details className={styles.help}>
      <summary>{label}</summary>
      <div className={styles.content}>{children}</div>
    </details>
  );
}
