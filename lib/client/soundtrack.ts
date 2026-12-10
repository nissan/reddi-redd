/**
 * Soundtracks for the flow stage (#109). Owner-supplied originals, served from public/audio.
 * Since #106 the music is not tied to any Assemble checkpoint, so it can play under every view.
 * Sound is always off on a new visit; only the chosen track is remembered.
 */
export type Track = { id: string; label: string; src: string };

export const TRACKS: readonly Track[] = [
  { id: "song", label: "Reddi Assemble", src: "/audio/assemble-song.mp3" },
  { id: "alt", label: "Reddi Assemble (alt take)", src: "/audio/assemble-alt.mp3" },
  { id: "instrumental", label: "Reddi Assemble (instrumental)", src: "/audio/assemble.mp3" },
];

/** localStorage key for the chosen track id. */
export const TRACK_KEY = "reddi-redd.soundtrack";

/**
 * The track to select: the stored id if that track is available, otherwise the first available one.
 * Returns null when no track is available (the control is then hidden).
 */
export function pickTrack(available: readonly Track[], stored: string | null): Track | null {
  return available.find((t) => t.id === stored) ?? available[0] ?? null;
}

/**
 * The track to play after `current` finishes (SC-045-05): the next available one in list order,
 * wrapping to the first after the last. A current track that is no longer available restarts the list.
 */
export function nextTrack(available: readonly Track[], current: string): Track | null {
  if (available.length === 0) return null;
  const i = available.findIndex((t) => t.id === current);
  return available[(i + 1) % available.length] ?? null;
}
