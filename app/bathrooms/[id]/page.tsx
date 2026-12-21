import { RoomSummary } from "@/components/community/room-summary";
import { roomSummary } from "@/lib/room-details";
import { roomMatch } from "@/lib/facility";
import { facilityData } from "@/lib/facility-store";
import { hoursLabel } from "@/lib/facility";
import { PhotoGallery } from "@/components/community/photo-gallery";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Header, Footer } from "@/components/community/header";
import { publicDirectory } from "@/lib/public-directory";
import { jsonLd, siteUrl } from "@/lib/seo";
type Props = { params: Promise<{ id: string }> };
async function listing(id: string) {
  const data = await publicDirectory();
  id = data.roots.get(id) ?? id;
  const venue = data.venues.find((v) => v.id === id);
  if (!venue) notFound();
  return {
    ...data,
    venue,
    reviews: data.reviews.filter((r) => r.venue_id === id),
    bathrooms: data.bathrooms.filter((b) => b.venue_id === id),
  };
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const { venue } = await listing(id);
  return {
    title: `${venue.name} Bathroom Reviews | PEEVUE`,
    description: `Read bathroom cleanliness reviews and view restroom photos at ${venue.name} at ${venue.address}. Check individual bathroom locations and access restrictions.`,
    alternates: { canonical: siteUrl + "/bathrooms/" + venue.id },
  };
}
export default async function Property({ params }: Props) {
  const { id } = await params;
  const { venue, reviews, bathrooms, roots } = await listing(id);
  const { profiles, replies, cleaned } = await facilityData(roots);
  const f = profiles.get(venue.id);
  return (
    <>
      <Header />
      <main className="portal">
        <p>
          <a href="/" className="inline-link">
            Find a restroom
          </a>
        </p>
        <h1>{venue.name}: bathroom reviews</h1>
        <p>
          {venue.type} · {venue.area}
        </p>
        <p>{venue.address}</p>
        <p>{f?.description}</p>
        <p>
          {f?.closed ? "Reported closed" : hoursLabel(f)} ·{" "}
          {f?.confirmed.join(" · ")}
        </p>
        {cleaned.has(venue.id) && (
          <p>Cleaning reported {cleaned.get(venue.id)?.slice(0, 16)} UTC</p>
        )}
        <a className="inline-link" href={"/?place=" + venue.id}>
          View on PEEVUE, correct details or claim this facility
        </a>
        <p>
          <strong>Access: {venue.access}.</strong> Confirm access and hours with
          the property. This listing does not grant permission to enter.
        </p>
        {venue.yelp_url && (
          <p>
            <a
              href={venue.yelp_url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-link"
            >
              Property profile on Yelp ↗
            </a>
          </p>
        )}
        <h2>Bathroom cleanliness and locations</h2>
        <p>
          {reviews.length} community{" "}
          {reviews.length === 1 ? "review" : "reviews"} ·{" "}
          {(reviews.reduce((n, r) => n + r.rating, 0) / reviews.length).toFixed(
            1,
          )}
          /5 average cleanliness across reviewed bathrooms. Conditions can
          change between visits.
        </p>
        {bathrooms.map((b) => (
          <section key={b.id} className="moderation-card">
            <h2>
              {b.location} · {b.gender}
            </h2>
            {(() => {
              const data=roomSummary(reviews.filter(r=>r.bathroom_id===b.id));
              return <RoomSummary data={data} hours={roomMatch([],data.facts,data.schedule,b.gender).hoursLabel}/>;
            })()}
            {reviews
              .filter((r) => r.bathroom_id === b.id)
              .map((r) => (
                <article className="review" key={r.id}>
                  <h3>{r.rating}/5 cleanliness</h3>
                  <p>
                    Reviewed by {r.display_name} · Visited {r.visited}
                  </p>
                  <p className="review-text">{r.body}</p>
                  {replies.has(r.id) && (
                    <p>Verified manager · {replies.get(r.id)}</p>
                  )}
                  <PhotoGallery
                    photos={r.photo_keys.map(
                      (key: string) => "/api/photos/" + key,
                    )}
                    label={`Bathroom at ${venue.name}, ${b.location}, ${b.gender}`}
                  />
                </article>
              ))}
          </section>
        ))}
        <p>
          <a className="primary" href={"/?review=" + venue.id}>
            Write a review or add photos here
          </a>{" "}
          <a className="inline-link" href="/account">
            Manage your reviews
          </a>
        </p>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLd({
              "@context": "https://schema.org",
              "@type": "WebPage",
              name: venue.name + " bathroom reviews",
              url: siteUrl + "/bathrooms/" + venue.id,
              breadcrumb: {
                "@type": "BreadcrumbList",
                itemListElement: [
                  {
                    "@type": "ListItem",
                    position: 1,
                    name: "Find a restroom",
                    item: siteUrl + "/",
                  },
                  {
                    "@type": "ListItem",
                    position: 2,
                    name: venue.name,
                    item: siteUrl + "/bathrooms/" + venue.id,
                  },
                ],
              },
            }),
          }}
        />
      </main>
      <Footer />
    </>
  );
}
