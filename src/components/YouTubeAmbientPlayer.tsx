import React, { useEffect, useRef } from 'react';

interface YouTubeAmbientPlayerProps {
  url: string;
  shouldPlay: boolean;
  volume: number;
}

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  setVolume: (vol: number) => void;
  loadVideoById: (opts: { videoId: string; startSeconds?: number }) => void;
  getPlayerState: () => number;
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement | string,
        opts: {
          height?: string | number;
          width?: string | number;
          videoId: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayerInstance }) => void;
          };
        }
      ) => YTPlayerInstance;
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(tag);
  });
  return ytApiPromise;
}

export function parseYouTubeUrl(rawUrl: string): { videoId: string | null; startSeconds: number } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { videoId: null, startSeconds: 0 };

  let videoId: string | null = null;
  let startSeconds = 0;

  try {
    const u = new URL(trimmed);
    if (u.hostname.includes('youtu.be')) {
      videoId = u.pathname.replace(/^\//, '').split('/')[0] || null;
    } else if (u.searchParams.has('v')) {
      videoId = u.searchParams.get('v');
    } else if (u.pathname.includes('/embed/')) {
      videoId = u.pathname.split('/embed/')[1]?.split('/')[0] || null;
    }

    const tParam = u.searchParams.get('t') || u.searchParams.get('start') || '';
    if (tParam) {
      const m = tParam.match(/(\d+)/);
      if (m) startSeconds = Number(m[1]) || 0;
    }
  } catch {
    if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
      videoId = trimmed;
    }
  }

  return { videoId, startSeconds };
}

export const YouTubeAmbientPlayer: React.FC<YouTubeAmbientPlayerProps> = ({
  url,
  shouldPlay,
  volume,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const readyRef = useRef(false);
  const currentVideoRef = useRef<string | null>(null);
  const shouldPlayRef = useRef(shouldPlay);
  const volumeRef = useRef(volume);
  shouldPlayRef.current = shouldPlay;
  volumeRef.current = volume;

  const { videoId, startSeconds } = parseYouTubeUrl(url);

  useEffect(() => {
    let cancelled = false;
    if (!videoId) {
      if (playerRef.current && readyRef.current) {
        try {
          playerRef.current.pauseVideo();
        } catch {
          // ignore
        }
      }
      return;
    }

    loadYouTubeApi().then(() => {
      if (cancelled || !mountRef.current || !window.YT?.Player) return;

      if (!playerRef.current) {
        currentVideoRef.current = videoId;
        playerRef.current = new window.YT.Player(mountRef.current, {
          width: 200,
          height: 200,
          videoId,
          playerVars: {
            autoplay: shouldPlayRef.current ? 1 : 0,
            controls: 0,
            loop: 1,
            playlist: videoId,
            start: startSeconds,
            rel: 0,
          },
          events: {
            onReady: (ev) => {
              readyRef.current = true;
              ev.target.setVolume(volumeRef.current);
              if (shouldPlayRef.current) {
                ev.target.playVideo();
              } else {
                ev.target.pauseVideo();
              }
            },
          },
        });
      } else if (readyRef.current && currentVideoRef.current !== videoId) {
        currentVideoRef.current = videoId;
        playerRef.current.loadVideoById({ videoId, startSeconds });
        playerRef.current.setVolume(volumeRef.current);
        if (!shouldPlayRef.current) {
          window.setTimeout(() => {
            if (!shouldPlayRef.current) playerRef.current?.pauseVideo();
          }, 250);
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [videoId, startSeconds]);

  // Play / Pause cleanly on phase transitions (resumes where it left off)
  useEffect(() => {
    if (!playerRef.current || !readyRef.current) return;
    try {
      if (shouldPlay && videoId) {
        playerRef.current.playVideo();
      } else {
        playerRef.current.pauseVideo();
      }
    } catch {
      // ignore
    }
  }, [shouldPlay, videoId]);

  // Sync volume slider
  useEffect(() => {
    if (!playerRef.current || !readyRef.current) return;
    try {
      playerRef.current.setVolume(volume);
    } catch {
      // ignore
    }
  }, [volume]);

  // Retry playback once on first user click if browser blocked initial autoplay
  useEffect(() => {
    let unlocked = false;
    const onFirstClick = () => {
      if (unlocked) return;
      if (shouldPlayRef.current && playerRef.current && readyRef.current) {
        try {
          if (playerRef.current.getPlayerState() !== 1) {
            playerRef.current.playVideo();
          }
          unlocked = true;
          window.removeEventListener('pointerdown', onFirstClick);
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener('pointerdown', onFirstClick, { passive: true });
    return () => window.removeEventListener('pointerdown', onFirstClick);
  }, []);

  useEffect(() => {
    return () => {
      try {
        playerRef.current?.destroy();
      } catch {
        // ignore
      }
      playerRef.current = null;
      readyRef.current = false;
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        bottom: 0,
        right: 0,
        width: 1,
        height: 1,
        opacity: 0.01,
        pointerEvents: 'none',
        overflow: 'hidden',
        zIndex: -1,
      }}
    >
      <div ref={mountRef} />
    </div>
  );
};
