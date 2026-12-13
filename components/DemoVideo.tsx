"use client";
import { useState } from "react";

/**
 * The submission video, embedded on the landing page (#13). Nothing is loaded from the player
 * until the visitor presses play: the poster is a still served by this site, and the frame uses YouTube's
 * no-cookie host. The link underneath works without scripts and for anyone who prefers YouTube.
 */
export function DemoVideo({ id, title, length, poster }: { id: string; title: string; length: string; poster: string }) {
  const [playing, setPlaying] = useState(false);
  return (
    <figure className="demo-video">
      <div className="demo-frame">
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&cc_load_policy=1`}
            title={title}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
        ) : (
          <button type="button" className="demo-poster" onClick={() => setPlaying(true)} aria-label={`Play: ${title} (${length})`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={poster} alt="" loading="lazy" />
            <span className="demo-play" aria-hidden="true" />
            <span className="demo-length">{length}</span>
          </button>
        )}
      </div>
      <figcaption>
        {title}, with sound and English captions. <a href={`https://youtu.be/${id}`} target="_blank" rel="noreferrer">Watch on YouTube</a>
      </figcaption>
    </figure>
  );
}
