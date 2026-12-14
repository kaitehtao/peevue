import { z } from "zod";

export const standing = z.enum(["standard", "trusted", "paused"]);
export const contributorChange = z.object({
  member: z.string().uuid(),
  expected: standing,
  next: standing,
}).strict();

export function contributorStatus(user?: {app_metadata?: Record<string, unknown>} | null) {
  const state = standing.safeParse(user?.app_metadata?.peevue_standing);
  return state.success ? state.data : "standard";
}
