"use client";
/**
 * Music for the flow stage (#109): one control for every view, off until the reader turns it on.
 * The picker switches soundtracks; the music keeps playing when the reader changes view.
 * A finished track hands over to the next one in the list, cycling round (no single-track repeat).
 */
import { useEffect, useRef, useState } from "react";
import { TRACKS, TRACK_KEY, nextTrack, pickTrack, type Track } from "../lib/client/soundtrack.ts";

function storedTrack(): string | null {
  try {
    return window.localStorage.getItem(TRACK_KEY);
  } catch {
    return null;
  }
}

function storeTrack(id: string) {
  try {
    window.localStorage.setItem(TRACK_KEY, id);
  } catch {
    // Private mode or storage disabled: the choice lasts for this page only.
  }
}

export function SoundControl() {
  const [available, setAvailable] = useState<Track[]>([]);
  const [track, setTrack] = useState<Track | null>(null);
  const [playing, setPlaying] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);

  // Offer only the tracks the server actually has.
  useEffect(() => {
    let live = true;
    Promise.all(
      TRACKS.map((t) =>
        fetch(t.src, { method: "HEAD" })
          .then((r) => (r.ok ? t : null))
          .catch(() => null),
      ),
    ).then((found) => {
      if (!live) return;
      const have = found.filter((t): t is Track => t !== null);
      setAvailable(have);
      setTrack(pickTrack(have, storedTrack()));
    });
    return () => {
      live = false;
    };
  }, []);

  // Stop when the stage unmounts (the reader leaves the page).
  useEffect(
    () => () => {
      audio.current?.pause();
      audio.current = null;
    },
    [],
  );

  if (!track) return null;

  const start = (t: Track) => {
    audio.current?.pause();
    const a = new Audio(t.src);
    a.volume = 0.55;
    // Playlist (SC-045-05): when a track finishes, play the next one in the list, cycling round.
    a.onended = () => {
      if (audio.current !== a) return;
      const n = nextTrack(available, t.id);
      if (!n) return;
      setTrack(n);
      storeTrack(n.id);
      start(n);
    };
    audio.current = a;
    a.play()
      .then(() => setPlaying(true))
      .catch(() => setPlaying(false));
  };

  const toggle = () => {
    if (playing) {
      audio.current?.pause();
      setPlaying(false);
    } else if (audio.current && audio.current.src.endsWith(track.src)) {
      audio.current.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    } else {
      start(track);
    }
  };

  const choose = (id: string) => {
    const t = available.find((x) => x.id === id);
    if (!t || t.id === track.id) return;
    setTrack(t);
    storeTrack(t.id);
    if (playing) start(t);
    else {
      audio.current?.pause();
      audio.current = null;
    }
  };

  return (
    <div className="sound-control">
      <button type="button" className="sound-toggle" onClick={toggle} aria-pressed={playing} aria-label={playing ? "Turn the music off" : "Turn the music on"}>
        {playing ? "♪ Sound on" : "♪ Sound off"}
      </button>
      {available.length > 1 && (
        <select className="sound-track" aria-label="Soundtrack" value={track.id} onChange={(e) => choose(e.target.value)}>
          {available.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
