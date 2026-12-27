/**
 * Shared helpers for the digital signage module. These are pure/client-safe
 * and used by both the admin panel and the public screen player.
 */

/** A device is treated as online only if it heartbeated within this window. */
export const SIGNAGE_ONLINE_WINDOW_MS = 90_000;

/** Pairing codes avoid ambiguous characters (0/O, 1/I) so staff can type them. */
const PAIRING_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Generates a 6-character, human-typable pairing code. */
export function makePairingCode(): string {
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    code += PAIRING_ALPHABET.charAt(
      Math.floor(Math.random() * PAIRING_ALPHABET.length),
    );
  }
  return code;
}

/**
 * A device is "live" only when it reports itself online AND its last heartbeat
 * is recent — this prevents a screen that was closed from showing as online.
 */
export function isSignageDeviceOnline(
  isOnline: boolean | null | undefined,
  lastSeenAt: string | null | undefined,
): boolean {
  if (!isOnline || !lastSeenAt) return false;
  const seen = new Date(lastSeenAt).getTime();
  if (Number.isNaN(seen)) return false;
  return Date.now() - seen <= SIGNAGE_ONLINE_WINDOW_MS;
}

/** Public URL a physical screen should open to start playing. */
export function signagePlayerUrl(origin: string, code: string): string {
  return `${origin.replace(/\/+$/, "")}/screen/${encodeURIComponent(code)}`;
}

export type SignageSlide = {
  id: string;
  name: string;
  mediaType: "image" | "video";
  url: string | null;
  durationSeconds: number;
};

export type SignagePlayerConfig = {
  device: {
    id: string;
    name: string;
    location: string | null;
    orientation: "landscape" | "portrait";
  };
  slides: SignageSlide[];
};
