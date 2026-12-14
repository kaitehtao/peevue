import { z } from "zod";

export const reportInput = z.object({
  kind: z.enum(["review", "member"]),
  target: z.string().uuid(),
  reason: z.enum([
    "Privacy or people in photo", "Harassment or hate", "Sexual content",
    "Child safety", "Spam or misleading content", "Other unsafe content",
  ]),
}).strict();

// Keep reports anonymous. Collapse repeated reports of the same issue.
export const reportTable = `CREATE TABLE IF NOT EXISTS content_reports (
  kind TEXT NOT NULL, target TEXT NOT NULL, reason TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (kind, target, reason)
)`;
export const addReport = `INSERT INTO content_reports(kind,target,reason)
  VALUES (?,?,?) ON CONFLICT(kind,target,reason) DO NOTHING`;
export const listReports = `SELECT kind,target,reason,created_at FROM content_reports
  ORDER BY created_at DESC LIMIT 200`;
