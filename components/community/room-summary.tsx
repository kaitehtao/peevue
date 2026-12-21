import type { roomSummary } from "@/lib/room-details";
import { PhotoGallery } from "./photo-gallery";

export function RoomSummary({
  data,
  hours,
}: {
  data: ReturnType<typeof roomSummary>;
  hours?: string;
}) {
  return (
    <div className="roomInfo">
      <strong>{hours}</strong>
      <p>Last visit · {data.lastVisit || "Unknown"}</p>
      {!data.facts["Last cleaned (YYYY-MM-DD)"] && <p>Last cleaning unknown</p>}
      <p>{data.ratings.join(" • ")}</p>
      {data.lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {data.gallery.map((g) => (
        <details key={g.label}>
          <summary>
            {g.label} ({g.photos.length})
          </summary>
          <PhotoGallery label={g.label} photos={g.photos} />
        </details>
      ))}
    </div>
  );
}
