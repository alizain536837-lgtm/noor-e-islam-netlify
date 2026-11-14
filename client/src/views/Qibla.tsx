import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { loadQibla } from "../offline";
import { Card, ErrorState, GoldButton, Loading, SectionTitle, useApp } from "../shared";

/**
 * Qibla compass. The bearing comes from the Aladhan Qibla endpoint for the
 * user's real coordinates. When the device exposes a compass heading
 * (DeviceOrientation), the dial rotates live; otherwise the dial is static
 * with the bearing marked, plus calibration guidance — never a fake value.
 */
export function QiblaView() {
  const { prefs, savePrefs, go } = useApp();
  const [heading, setHeading] = useState<number | null>(null);
  const [sensorMsg, setSensorMsg] = useState<string>("");
  const [locMsg, setLocMsg] = useState<string>("");

  const lat = prefs.latitude ? Number(prefs.latitude) : null;
  const lng = prefs.longitude ? Number(prefs.longitude) : null;

  const qibla = useQuery({
    queryKey: ["qibla", lat, lng],
    queryFn: () => loadQibla(lat!, lng!),
    enabled: lat != null && lng != null && !Number.isNaN(lat) && !Number.isNaN(lng),
  });

  useEffect(() => {
    const handler = (e: DeviceOrientationEvent) => {
      const anyE = e as DeviceOrientationEvent & { webkitCompassHeading?: number };
      const h = anyE.webkitCompassHeading ?? (e.alpha != null ? 360 - e.alpha : null);
      if (h != null) setHeading(h);
    };
    window.addEventListener("deviceorientation", handler, true);
    window.addEventListener("deviceorientationabsolute", handler, true);
    return () => {
      window.removeEventListener("deviceorientation", handler, true);
      window.removeEventListener("deviceorientationabsolute", handler, true);
    };
  }, []);

  const enableCompass = async () => {
    const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
    if (DOE && typeof DOE.requestPermission === "function") {
      try {
        const res = await DOE.requestPermission();
        setSensorMsg(res === "granted" ? "Compass permission granted. Move your phone in a figure-8 to calibrate." : "Compass permission was not granted.");
      } catch {
        setSensorMsg("Compass permission could not be requested on this device.");
      }
    } else if ("DeviceOrientationEvent" in window) {
      setSensorMsg("Listening for compass heading… if the dial does not move, this device/browser does not provide a compass here — use the bearing below with any compass.");
    } else {
      setSensorMsg("This device does not expose a compass sensor. Use the bearing below with a physical compass or a compass app.");
    }
  };

  const useMyLocation = () => {
    if (!("geolocation" in navigator)) {
      setLocMsg("Geolocation is not available in this browser. Pick a city in Settings instead.");
      return;
    }
    setLocMsg("Requesting location…");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        savePrefs({
          ...prefs,
          latitude: String(pos.coords.latitude),
          longitude: String(pos.coords.longitude),
          useCoords: true,
          city: "My Location",
          country: "",
        });
        setLocMsg("Location saved. The Qibla bearing below is computed for your coordinates.");
      },
      () => setLocMsg("Location permission was denied. You can pick a city in Settings instead."),
      { timeout: 10000 },
    );
  };

  const bearing = qibla.data?.direction ?? null;
  // Dial rotation: qibla direction relative to device heading.
  const dialRotation = bearing != null ? bearing - (heading ?? 0) : 0;

  return (
    <div className="space-y-4">
      <Card>
        <SectionTitle>Qibla Direction</SectionTitle>
        {lat == null || lng == null ? (
          <div className="space-y-3 text-center">
            <p className="text-sm text-[var(--dim)]">
              The Qibla bearing needs your location. Use your device location, or choose a preset city in Settings
              (preset cities carry their coordinates).
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <GoldButton onClick={useMyLocation}>Use my location</GoldButton>
              <button type="button" onClick={() => go({ view: "settings" })} className="rounded-full border border-[var(--border)] px-4 py-2 text-sm text-[var(--text)]">
                Choose a city
              </button>
            </div>
            {locMsg && <p className="text-sm text-[var(--dim)]">{locMsg}</p>}
          </div>
        ) : (
          <>
            {qibla.isPending && <Loading />}
            {qibla.error && <ErrorState onRetry={() => qibla.refetch()} />}
            {bearing != null && (
              <div className="flex flex-col items-center gap-4">
                <div className="relative h-64 w-64" role="img" aria-label={`Qibla bearing ${bearing.toFixed(1)} degrees from north`}>
                  <div className="absolute inset-0 rounded-full border-2 border-[var(--accent)] bg-[var(--surface-2)]" />
                  {/* Cardinal ticks rotate with heading so N stays true */}
                  <div
                    className="absolute inset-0 transition-transform duration-300"
                    style={{ transform: `rotate(${-(heading ?? 0)}deg)` }}
                  >
                    <span className="absolute left-1/2 top-1 -translate-x-1/2 text-sm font-bold text-[var(--danger)]">N</span>
                    <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-sm font-bold text-[var(--dim)]">S</span>
                    <span className="absolute right-2 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--dim)]">E</span>
                    <span className="absolute left-2 top-1/2 -translate-y-1/2 text-sm font-bold text-[var(--dim)]">W</span>
                  </div>
                  {/* Qibla needle */}
                  <div
                    className="absolute inset-0 transition-transform duration-300"
                    style={{ transform: `rotate(${dialRotation}deg)` }}
                  >
                    <div className="absolute left-1/2 top-3 -translate-x-1/2 text-center">
                      <div className="text-3xl" aria-hidden>🕋</div>
                      <div className="mx-auto h-20 w-1 rounded bg-[var(--accent)]" />
                    </div>
                  </div>
                  <div className="absolute left-1/2 top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--accent)]" />
                </div>
                <div className="text-center">
                  <p className="font-display text-3xl font-bold text-[var(--accent-bright)]">{bearing.toFixed(1)}°</p>
                  <p className="text-sm text-[var(--dim)]">
                    Qibla bearing from {prefs.city || "your location"} ({lat.toFixed(4)}, {lng.toFixed(4)}) — measured clockwise from true north, computed by the Aladhan Qibla API.
                  </p>
                  <p className="mt-1 text-sm text-[var(--text)]">
                    {heading != null
                      ? `Device heading: ${heading.toFixed(0)}° — turn until the Kaaba marker points straight up.`
                      : "Live compass heading is not active yet — enable it below, or face the bearing above using any compass."}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <GoldButton onClick={enableCompass}>Enable device compass</GoldButton>
                  <button type="button" onClick={useMyLocation} className="rounded-full border border-[var(--border)] px-4 py-2 text-sm text-[var(--text)]">
                    Refresh my location
                  </button>
                </div>
                {sensorMsg && <p className="text-center text-sm text-[var(--dim)]">{sensorMsg}</p>}
                {locMsg && <p className="text-center text-sm text-[var(--dim)]">{locMsg}</p>}
              </div>
            )}
          </>
        )}
      </Card>

      <Card>
        <SectionTitle>Calibration</SectionTitle>
        <ul className="list-disc space-y-1 ps-5 text-sm text-[var(--dim)]">
          <li>Hold the phone flat and move it in a figure-8 motion a few times to calibrate the magnetometer.</li>
          <li>Keep away from metal objects, magnets, laptops and car dashboards, which distort compass readings.</li>
          <li>Outdoors and away from buildings gives the most accurate heading.</li>
          <li>The bearing shown is for the Great Mosque in Makkah (21.4225° N, 39.8262° E) from your coordinates.</li>
        </ul>
      </Card>
    </div>
  );
}
