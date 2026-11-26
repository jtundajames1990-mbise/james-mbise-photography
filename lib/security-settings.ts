import { useEffect, useState } from "react";

export type SecurityPreferences = {
  overlay: boolean;
  overlayText: string;
  overlayOpacity: number;
};

const DEFAULTS: SecurityPreferences = {
  overlay: false,
  overlayText: "© James Mbise Photographer",
  overlayOpacity: 16,
};

let cache: Promise<SecurityPreferences> | null = null;

async function load(): Promise<SecurityPreferences> {
  try {
    const response = await fetch("/functions/v1/app/api/site/security", {
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return DEFAULTS;
    const body = (await response.json()) as { watermark?: Partial<SecurityPreferences> & { overlayText?: string; overlayOpacity?: number } };
    const mark = body?.watermark;
    if (!mark) return DEFAULTS;
    return {
      overlay: mark.overlay === true,
      overlayText: typeof mark.overlayText === "string" ? mark.overlayText : DEFAULTS.overlayText,
      overlayOpacity: typeof mark.overlayOpacity === "number" ? mark.overlayOpacity : DEFAULTS.overlayOpacity,
    };
  } catch {
    return DEFAULTS;
  }
}

export function useSecurityPreferences() {
  const [preferences, setPreferences] = useState<SecurityPreferences>(DEFAULTS);
  useEffect(() => {
    let live = true;
    cache ??= load();
    void cache.then((value) => {
      if (live) setPreferences(value);
    });
    return () => {
      live = false;
    };
  }, []);
  return preferences;
}
