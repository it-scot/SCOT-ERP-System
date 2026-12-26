"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Playful chubby orange cat lying on its side batting a maroon yarn ball —
 * anchored at the bottom of the dark navy sidebar (with a compact peeking
 * variant when the desktop sidebar is collapsed).
 */
export function SidebarCatMascot({ collapsed }: { collapsed: boolean }) {
  const [purrCount, setPurrCount] = useState(0);
  const uid = useId();
  const furMiniId = `${uid}-fur-mini`;
  const yarnMiniId = `${uid}-yarn-mini`;
  const furId = `${uid}-fur`;
  const furDeepId = `${uid}-fur-deep`;
  const yarnId = `${uid}-yarn`;

  return (
    <div
      className={cn(
        "shrink-0 select-none border-t border-white/[0.06] bg-gradient-to-t from-black/20 to-transparent",
        collapsed ? "px-2 py-2.5" : "px-3 pt-2 pb-2.5",
      )}
    >
      <button
        type="button"
        onClick={() => setPurrCount((c) => c + 1)}
        title="Playful campus cat — click to say hi!"
        aria-label="Playful campus cat animation"
        className={cn(
          "cat-mascot-interactive group relative flex w-full items-center justify-center overflow-hidden rounded-xl transition-colors hover:bg-white/[0.04] focus:outline-none focus-visible:ring-1 focus-visible:ring-gold/50 cursor-pointer",
          collapsed ? "h-12" : "h-[78px]",
        )}
      >
        {/* Happy floating heart burst on click */}
        {purrCount > 0 && (
          <span
            key={purrCount}
            aria-hidden="true"
            className="cat-heart pointer-events-none absolute top-2 left-1/2 z-10 text-xs text-rose-400 drop-shadow"
          >
            ♥
          </span>
        )}

        {collapsed ? (
          /* Compact collapsed-rail peeking cat + tiny yarn ball */
          <svg
            viewBox="0 0 64 52"
            className="h-11 w-12 overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={furMiniId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#fbbf24" />
                <stop offset="55%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#d97706" />
              </linearGradient>
              <radialGradient id={yarnMiniId} cx="35%" cy="32%" r="68%">
                <stop offset="0%" stopColor="#9f1239" />
                <stop offset="65%" stopColor="#6b102c" />
                <stop offset="100%" stopColor="#450a1e" />
              </radialGradient>
            </defs>

            <ellipse cx="34" cy="46" rx="22" ry="3.2" fill="#020617" opacity="0.45" />

            {/* Ears */}
            <path d="M21 20 L18 8 L30 15 Z" fill="#f59e0b" stroke="#b45309" strokeWidth="1.2" strokeLinejoin="round" />
            <path d="M21.8 18 L20.4 11.5 L27.5 15.6 Z" fill="#fed7aa" />
            <path d="M47 20 L50 8 L38 15 Z" fill="#f59e0b" stroke="#b45309" strokeWidth="1.2" strokeLinejoin="round" />
            <path d="M46.2 18 L47.6 11.5 L40.5 15.6 Z" fill="#fed7aa" />

            {/* Head */}
            <ellipse cx="34" cy="30" rx="18" ry="15" fill={`url(#${furMiniId})`} />
            {/* Forehead tabby stripes */}
            <path d="M31 16.5 L31 20.5 M34 15.8 L34 21 M37 16.5 L37 20.5" stroke="#c26a0a" strokeWidth="1.4" strokeLinecap="round" opacity="0.65" />

            {/* Eyes */}
            <g className="cat-eye">
              <circle cx="27.5" cy="28.5" r="5" fill="#ffffff" stroke="#b45309" strokeWidth="0.7" />
              <circle cx="40.5" cy="28.5" r="5" fill="#ffffff" stroke="#b45309" strokeWidth="0.7" />
              <g className="cat-pupil">
                <circle cx="26.5" cy="29.2" r="1.7" fill="#1e1b24" />
                <circle cx="39.5" cy="29.2" r="1.7" fill="#1e1b24" />
                <circle cx="25.9" cy="28.5" r="0.6" fill="#ffffff" />
                <circle cx="38.9" cy="28.5" r="0.6" fill="#ffffff" />
              </g>
            </g>

            {/* Pink nose & :3 mouth */}
            <polygon points="32,33.5 36,33.5 34,36" fill="#f472b6" />
            <path d="M34 36 Q32 39 29.8 37.8 M34 36 Q36 39 38.2 37.8" fill="none" stroke="#451a03" strokeWidth="1.3" strokeLinecap="round" />

            {/* Tiny bouncing maroon yarn ball */}
            <g className="cat-yarn-wrap">
              <g className="cat-yarn-ball">
                <circle cx="14" cy="39" r="7.5" fill={`url(#${yarnMiniId})`} />
                <path d="M8.5 36 Q14 33 19.5 37 M8 40.5 Q14 44 20 39.5 M11 32.5 Q14.5 39 11.5 45.5" fill="none" stroke="#be123c" strokeWidth="0.95" strokeLinecap="round" opacity="0.55" />
              </g>
            </g>
          </svg>
        ) : (
          /* Full lying-on-side orange cat playfully batting the burgundy yarn ball */
          <svg
            viewBox="0 0 220 92"
            className="h-[74px] w-[206px] overflow-visible"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id={furId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#fbbf24" />
                <stop offset="52%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#e08206" />
              </linearGradient>
              <linearGradient id={furDeepId} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#d97706" />
              </linearGradient>
              <radialGradient id={yarnId} cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#9f1239" />
                <stop offset="58%" stopColor="#6b102c" />
                <stop offset="100%" stopColor="#450a1e" />
              </radialGradient>
            </defs>

            {/* Ground shadows */}
            <ellipse cx="133" cy="83" rx="64" ry="5.5" fill="#020617" opacity="0.42" />
            <ellipse className="cat-yarn-shadow" cx="56" cy="82" rx="13" ry="3.2" fill="#020617" />

            {/* Playful trailing yarn thread */}
            <path
              d="M12 79 C22 74, 28 84, 42 78"
              fill="none"
              stroke="#881337"
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.7"
            />

            {/* Plump swishing orange tail on the right */}
            <g className="cat-tail">
              <path
                d="M179 71 C193 72, 204 62, 208 48 C210 42, 204 38, 199 42 C194 47, 192 58, 178 61 Z"
                fill={`url(#${furId})`}
                stroke="#c26a0a"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </g>

            {/* Far hind leg sticking up happily on top-right of the chubby belly */}
            <g className="cat-hind">
              <path
                d="M144 34 C146 18, 162 16, 170 28 C174 23, 182 25, 181 34 C179 42, 168 44, 152 43 Z"
                fill={`url(#${furDeepId})`}
                stroke="#c26a0a"
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
              <path
                d="M150 32 C158 35, 166 39, 172 44"
                fill="none"
                stroke="#b45309"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </g>

            {/* Main lying chubby orange cat body + head */}
            <g className="cat-breathe">
              {/* Top ear (peeking left, lying sideways) */}
              <g className="cat-ear">
                <path
                  d="M84 41 L74 33 L89 35 Z"
                  fill="#fbbf24"
                  stroke="#c26a0a"
                  strokeWidth="1.1"
                  strokeLinejoin="round"
                />
                <path d="M84.5 39.5 L78.5 35.2 L87.5 36.2 Z" fill="#fed7aa" />
              </g>

              {/* Bottom ear */}
              <path
                d="M83 68 L73 74 L89 74 Z"
                fill="#f59e0b"
                stroke="#c26a0a"
                strokeWidth="1.1"
                strokeLinejoin="round"
              />
              <path d="M84 69.5 L78 72.8 L87.5 72.8 Z" fill="#fed7aa" />

              {/* Plump horizontal cat silhouette */}
              <path
                d="M108 30 L162 30 C180 30, 188 42, 188 56 C188 71, 178 81, 162 81 L104 81 C86 81, 77 70, 77 56 C77 41, 88 30, 108 30 Z"
                fill={`url(#${furId})`}
              />

              {/* Subtle back tabby stripes */}
              <path
                d="M126 30.5 Q124 38 128 42 M138 30.5 Q136 39 140 43 M150 31 Q148 37 152 40"
                fill="none"
                stroke="#c26a0a"
                strokeWidth="2"
                strokeLinecap="round"
                opacity="0.4"
              />

              {/* Near-side folded hind haunch & bottom hind paw */}
              <path
                d="M141 79 C142 61, 157 52, 174 56 C182 58, 185 67, 182 79"
                fill="none"
                stroke="#b45309"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
              <path
                d="M174 63 L174 80"
                fill="none"
                stroke="#b45309"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
              {/* Little curled back toe peeking near tail */}
              <path
                d="M181 74 C187 72, 191 66, 188 61 C185 57, 180 61, 180 68 Z"
                fill={`url(#${furId})`}
                stroke="#c26a0a"
                strokeWidth="1.1"
              />

              {/* Big bright round white eyes (stacked vertically because cat lies on side) */}
              <g className="cat-eye">
                <circle cx="91" cy="46.5" r="8.2" fill="#ffffff" stroke="#b45309" strokeWidth="0.9" />
                <circle cx="91" cy="65.5" r="8.2" fill="#ffffff" stroke="#b45309" strokeWidth="0.9" />
                <g className="cat-pupil">
                  <circle cx="88.4" cy="46.8" r="2.1" fill="#1e1b24" />
                  <circle cx="88.4" cy="65.8" r="2.1" fill="#1e1b24" />
                  <circle cx="87.6" cy="45.8" r="0.7" fill="#ffffff" />
                  <circle cx="87.6" cy="64.8" r="0.7" fill="#ffffff" />
                </g>
              </g>

              {/* Cute pink triangular nose & sideways :3 mouth */}
              <polygon points="97,56 101.5,53.2 101.5,58.8" fill="#f472b6" />
              <path
                d="M101.5 56 L105.2 56 M105.2 56 Q108.5 53.5 107.2 50.8 M105.2 56 Q108.5 58.5 107.2 61.2"
                fill="none"
                stroke="#451a03"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Delicate whiskers */}
              <path
                d="M101 44 L106 39 M104 46 L109 44 M101 68 L106 73 M104 66 L109 68"
                stroke="#9a3412"
                strokeWidth="0.9"
                strokeLinecap="round"
                opacity="0.5"
              />

              {/* Upper front paw (playfully swatting the yarn ball) */}
              <g className="cat-paw-top">
                <path
                  d="M106 26 C113 26, 117 34, 114 41 C111 45, 104 42, 102 35 C100 29, 102 26, 106 26 Z"
                  fill={`url(#${furId})`}
                  stroke="#b45309"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </g>

              {/* Lower front paw (scooping the yarn ball back) */}
              <g className="cat-paw-bottom">
                <path
                  d="M99 72 C106 71, 111 76, 108 81 C105 84, 97 83, 94 79 C91 75, 94 72, 99 72 Z"
                  fill={`url(#${furId})`}
                  stroke="#b45309"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </g>
            </g>

            {/* Burgundy / maroon yarn ball rolling & bouncing */}
            <g className="cat-yarn-wrap">
              <g className="cat-yarn-ball">
                <circle cx="58" cy="68" r="12.5" fill={`url(#${yarnId})`} />
                {/* Curved yarn strand details */}
                <path
                  d="M47 64 Q58 58 69 65 M46.5 70.5 Q58 77 69.5 69.5 M52 57 Q58 68 53 79.5 M61 56 Q65 68 59 80"
                  fill="none"
                  stroke="#be123c"
                  strokeWidth="1.25"
                  strokeLinecap="round"
                  opacity="0.58"
                />
                {/* Soft specular highlight */}
                <ellipse
                  cx="53.5"
                  cy="62.5"
                  rx="3.2"
                  ry="1.8"
                  transform="rotate(-28 53.5 62.5)"
                  fill="#fda4af"
                  opacity="0.22"
                />
              </g>
            </g>
          </svg>
        )}
      </button>
    </div>
  );
}
