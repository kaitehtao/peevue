-- Observations live on the moderated review. No new grants or public table.
alter table public.community_reviews
  add column if not exists room_details jsonb
  constraint room_details_bounded_object check (
    room_details is null or
    (jsonb_typeof(room_details) = 'object' and octet_length(room_details::text) <= 12288)
  );
