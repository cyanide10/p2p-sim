import type { ReactNode } from "react";

/**
 * The strip above every report: one sentence on what the numbers are, and the
 * actions that apply to the whole report (copy as JSON, open the editor).
 */
export function ReportToolbar({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="report-toolbar">
      <p>{children}</p>
      {actions && <div className="report-toolbar-actions">{actions}</div>}
    </div>
  );
}
