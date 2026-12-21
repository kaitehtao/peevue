"use client";
import { useEffect, useRef, useState } from "react";
import type { Venue } from "@/lib/community";
import { routeTimes } from "@/lib/facility";

type AppleMap = { destroy(): void; showItems(items: unknown[]): void };
type MapKit = {
  init(config: {
    authorizationCallback: (accept: (value: string) => void) => void;
  }): void;
  Map: new (target: HTMLElement) => AppleMap;
  Coordinate: new (latitude: number, longitude: number) => object;
  MarkerAnnotation: new (
    coordinate: object,
    options: { title: string },
  ) => object;
  Directions: {
    Transport: { Automobile: string; Walking: string };
    new (): {
      eta(
        options: {
          origin: object;
          destinations: object[];
          transportType: string;
          departureDate: Date;
        },
        callback: (err: unknown, data?: { etas: unknown[] }) => void,
      ): number;
      cancel(id: number): void;
    };
  };
};
let loading: Promise<MapKit> | undefined;
function load(token: string) {
  if (!loading)
    loading = new Promise<MapKit>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://cdn.apple-mapkit.com/mk/5.x.x/mapkit.js";
      script.async = true;
      script.onerror = () => {
        loading = undefined;
        reject(new Error("Maps unavailable"));
      };
      script.onload = () => {
        try {
          const kit = (window as unknown as Window & { mapkit: MapKit }).mapkit;
          kit.init({ authorizationCallback: (accept) => accept(token) });
          resolve(kit);
        } catch (err) {
          loading = undefined;
          reject(err);
        }
      };
      document.head.appendChild(script);
    });
  return loading;
}

// The parent keys this component by the precise origin, destinations and mode.
// One deliberate opt-in starts one batch. A new query requires another tap.
export function AppleTimes(props: {
  origin: GeolocationCoordinates;
  places: Venue[];
  mode: string;
  token: string;
  done: (times: (number | null)[]) => void;
}) {
  const target = useRef<HTMLDivElement>(null);
  const [message, say] = useState("Checking routes with Apple Maps…");
  const [request] = useState(props);
  useEffect(() => {
    let stopped = false,
      map: AppleMap | undefined,
      cancel: (() => void) | undefined;
    function fail() {
      if (stopped) return;
      stopped = true;
      cancel?.();
      map?.destroy();
      map = undefined;
      say("Route times unavailable. Showing straight-line distances.");
    }
    const timer = setTimeout(fail, 12000);
    load(request.token)
      .then((kit) => {
        if (stopped || !target.current) return;
        map = new kit.Map(target.current);
        const start = new kit.Coordinate(
          request.origin.latitude,
          request.origin.longitude,
        );
        const destinations = request.places.map(
          (v) => new kit.Coordinate(v.latitude!, v.longitude!),
        );
        map.showItems([
          new kit.MarkerAnnotation(start, { title: "Starting point" }),
          ...destinations.map(
            (d, i) =>
              new kit.MarkerAnnotation(d, { title: request.places[i].name }),
          ),
        ]);
        const directions = new kit.Directions();
        const id = directions.eta(
          {
            origin: start,
            destinations,
            departureDate: new Date(),
            transportType:
              request.mode === "walking"
                ? kit.Directions.Transport.Walking
                : kit.Directions.Transport.Automobile,
          },
          (error, data) => {
            if (stopped) return;
            clearTimeout(timer);
            cancel = undefined;
            const values = routeTimes(data?.etas, destinations.length);
            if (error || !values) {
              fail();
              return;
            }
            say(
              values.some((v) => v !== null)
                ? "Estimated times from Apple Maps. Conditions can change."
                : "No routes returned for these places.",
            );
            request.done(values);
          },
        );
        cancel = () => directions.cancel(id);
      })
      .catch(fail);
    return () => {
      stopped = true;
      clearTimeout(timer);
      cancel?.();
      map?.destroy();
    };
  }, [request]);
  return (
    <>
      <p role="status">{message}</p>
      <div
        ref={target}
        aria-label="Apple Maps route comparison"
        style={{ height: 260, width: "100%" }}
      />
    </>
  );
}
