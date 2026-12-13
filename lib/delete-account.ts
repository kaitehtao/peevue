import type { SupabaseClient } from "@supabase/supabase-js";

// Only inspect a bearer token already verified by Auth.getUser. A token refresh
// changes iat, but must not count as a new interactive login.
export function freshLogin(
  verifiedToken: string,
  id: string,
  now = Date.now(),
) {
  try {
    const payload = verifiedToken
      .split(".")[1]
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    const claims = JSON.parse(
      atob(payload.padEnd(Math.ceil(payload.length / 4) * 4, "=")),
    );
    return (
      claims.sub === id &&
      Array.isArray(claims.amr) &&
      claims.amr.some(
        ({ method, timestamp }: { method: string; timestamp: number }) =>
          ["password", "oauth", "otp", "id_token"].includes(method) &&
          Number.isInteger(timestamp) &&
          timestamp * 1000 <= now + 30000 &&
          now - timestamp * 1000 <= 900000,
      )
    );
  } catch {
    return false;
  }
}

function checked<T extends { error: unknown; data: unknown }>(
  result: T,
): NonNullable<T["data"]> {
  if (result.error) throw result.error;
  return result.data as NonNullable<T["data"]>;
}

// Retry from the first remaining row after a partial failure. Keep storage
// references until their objects are gone, and the Auth identity until last.
export async function deleteOwnAccount(db: SupabaseClient, id: string) {
  const remove = async (bucket: string, keys: string[]) => {
    const unique = [...new Set(keys)];
    if (unique.some((k) => !/^[0-9a-f-]{36}\.jpg$/i.test(k)))
      throw new Error("Unexpected photo key");
    for (let i = 0; i < unique.length; i += 100)
      checked(await db.storage.from(bucket).remove(unique.slice(i, i + 100)));
  };
  checked(
    await db.auth.admin.updateUserById(id, {
      app_metadata: { peevue_deleting: true },
    }),
  );
  for (;;) {
    const rows = checked(
      await db
        .from("community_reviews")
        .select("id,photo_keys,updated_at")
        .eq("user_id", id)
        .limit(40),
    );
    if (!rows.length) break;
    const ids = rows.map((r) => r.id);
    await remove(
      "review-photos",
      rows.flatMap((r) => r.photo_keys),
    );
    for (;;) {
      const history = checked(
        await db
          .from("review_revisions")
          .select("id,previous_content")
          .in("review_id", ids)
          .limit(80),
      );
      if (!history.length) break;
      await remove(
        "review-photos",
        history.flatMap((r) => r.previous_content.photo_keys ?? []),
      );
      checked(
        await db
          .from("review_revisions")
          .delete()
          .in("review_id", ids)
          .in(
            "id",
            history.map((r) => r.id),
          ),
      );
    }
    checked(await db.from("moderation_events").delete().in("review_id", ids));
    // Skip a concurrently changed review so its new keys are collected on the next pass.
    checked(
      await db
        .from("community_reviews")
        .delete()
        .eq("user_id", id)
        .in("id", ids)
        .or(
          rows
            .map(
              (r) =>
                "and(id.eq." + r.id + ",updated_at.eq." + r.updated_at + ")",
            )
            .join(","),
        ),
    );
  }
  const [profile] = checked(
    await db
      .from("member_profiles")
      .select("avatar_key")
      .eq("user_id", id)
      .limit(1),
  );
  if (profile?.avatar_key) await remove("profile-photos", [profile.avatar_key]);
  checked(await db.from("member_reports").delete().eq("reporter", id));
  // Reports must be removed before the profile cascade can delete messages.
  for (;;) {
    const messages = checked(
      await db
        .from("member_messages")
        .select("id")
        .or("sender.eq." + id + ",recipient.eq." + id)
        .limit(80),
    );
    if (!messages.length) break;
    const ids = messages.map((m) => m.id);
    checked(await db.from("member_reports").delete().in("message_id", ids));
    checked(
      await db
        .from("member_messages")
        .delete()
        .in("id", ids)
        .or("sender.eq." + id + ",recipient.eq." + id),
    );
  }
  checked(
    await db
      .from("request_quotas")
      .delete()
      .or("key.like.*:" + id + ",key.like.message-pair:" + id + ":*"),
  );
  // Auth removal cascades to the profile, blocks, follows and admin membership.
  checked(await db.auth.admin.deleteUser(id));
}
