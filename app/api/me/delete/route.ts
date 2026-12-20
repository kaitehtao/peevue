import {
  ApiError,
  boundedBody,
  failure,
  json,
  sameOrigin,
  service,
  user,
} from "@/lib/supabase-server";
import {eraseFacilityAccount} from "@/lib/facility-store";
import { deleteOwnAccount, freshLogin } from "@/lib/delete-account";

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const who = await user(request, true, true);
    const confirmation = (await (await boundedBody(request, 512))
      .json()
      .catch(() => null)) as {
      confirmation?: unknown;
      account?: unknown;
    } | null;
    if (
      !who ||
      confirmation?.confirmation !== "DELETE" ||
      confirmation?.account !== who.id
    )
      throw new ApiError(
        400,
        "Confirm the signed-in account before deleting it.",
      );
    if (!freshLogin(request.headers.get("authorization")!.slice(7), who.id))
      throw new ApiError(
        401,
        "For security, sign out and sign back in, then confirm deletion within 15 minutes.",
      );
    await eraseFacilityAccount(who.id);
    await deleteOwnAccount(service(), who.id);
    return json({ deleted: true });
  } catch (e) {
    if (e instanceof ApiError) return failure(e);
    return json(
      {
        error:
          "Deletion could not finish. Some data may already be removed. Retry deletion to finish.",
      },
      503,
    );
  }
}
