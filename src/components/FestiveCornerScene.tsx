import React, { useEffect, useRef, useState } from 'react';
import { playGiftUnwrapSound, playTreeChime } from '../utils/sound';
import { triggerFestiveBurst } from './SnowfallOverlay';

interface FestiveCornerSceneProps {
  enabled: boolean;
  soundEnabled: boolean;
}

const SANTA_MESSAGES = [
  'Ho Ho Ho! Keep solving!',
  'GATE 2027 Topper in the making!',
  'Santa brought +100% focus!',
  'Tap the tree for holiday magic!',
  'Every question = 1 gift closer!',
];

export const FestiveCornerScene: React.FC<FestiveCornerSceneProps> = ({
  enabled,
  soundEnabled,
}) => {
  const [phase, setPhase] = useState<'sleigh' | 'arrived'>('sleigh');
  const [sleighKey, setSleighKey] = useState(0);
  const [partyLights, setPartyLights] = useState(false);
  const [santaExcited, setSantaExcited] = useState(false);
  const [msgIndex, setMsgIndex] = useState(0);
  const [showBubble, setShowBubble] = useState(false);
  const sceneRef = useRef<HTMLDivElement | null>(null);

  // Run sleigh fly-in -> Santa arrival cycle on mount & periodically
  useEffect(() => {
    if (!enabled) return;

    setPhase('sleigh');
    setShowBubble(false);

    const arriveTimer = window.setTimeout(() => {
      setPhase('arrived');
      setShowBubble(true);
    }, 3400);

    const hideBubbleTimer = window.setTimeout(() => {
      setShowBubble(false);
    }, 8200);

    const loopTimer = window.setInterval(() => {
      setSleighKey((k) => k + 1);
      setPhase('sleigh');
      setShowBubble(false);
      window.setTimeout(() => {
        setPhase('arrived');
        setMsgIndex((m) => (m + 1) % SANTA_MESSAGES.length);
        setShowBubble(true);
      }, 3400);
      window.setTimeout(() => {
        setShowBubble(false);
      }, 8200);
    }, 26000);

    return () => {
      window.clearTimeout(arriveTimer);
      window.clearTimeout(hideBubbleTimer);
      window.clearInterval(loopTimer);
    };
  }, [enabled]);

  if (!enabled) return null;

  const handleTreeClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    playTreeChime(soundEnabled);
    const rect = e.currentTarget.getBoundingClientRect();
    triggerFestiveBurst({
      x: rect.left + rect.width * 0.5,
      y: rect.top + 28,
      count: 26,
      kind: 'sparkle',
    });
    setPartyLights(true);
    window.setTimeout(() => setPartyLights(false), 3200);
  };

  const handleSantaClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    playGiftUnwrapSound(soundEnabled);
    const rect = e.currentTarget.getBoundingClientRect();
    triggerFestiveBurst({
      x: rect.left + rect.width * 0.5,
      y: rect.top + 20,
      count: 28,
      kind: 'gift',
    });
    setSantaExcited(true);
    setMsgIndex((m) => (m + 1) % SANTA_MESSAGES.length);
    setShowBubble(true);
    window.setTimeout(() => setSantaExcited(false), 1200);
    window.setTimeout(() => setShowBubble(false), 4500);
  };

  return (
    <div ref={sceneRef} className="festive-corner-root" aria-hidden="false">
      {/* Stage 1: Santa's Sleigh & Rudolph flying across toward the corner tree */}
      {phase === 'sleigh' && (
        <div key={sleighKey} className="santa-sleigh-flight" aria-hidden="true">
          <div className="sleigh-trail">
            <span className="trail-spark s1" />
            <span className="trail-spark s2" />
            <span className="trail-spark s3" />
            <span className="trail-spark s4" />
          </div>
          <svg
            viewBox="0 0 210 78"
            className="santa-sleigh-svg"
            width="195"
            height="72"
            fill="none"
          >
            {/* Reins */}
            <path
              d="M72 42 Q108 36 135 42"
              stroke="#fbbf24"
              strokeWidth="1.6"
              strokeDasharray="3 2"
            />
            {/* Rudolph */}
            <g className="rudolph-bob">
              {/* Body */}
              <ellipse cx="154" cy="46" rx="16" ry="9" fill="#92400e" />
              {/* Legs */}
              <path
                d="M142 53 L137 66 M149 54 L147 67 M160 54 L164 66 M166 52 L173 63"
                stroke="#78350f"
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              {/* Neck & Head */}
              <path d="M164 42 L174 30 L185 32 L183 40 L169 47 Z" fill="#92400e" />
              {/* Antlers */}
              <path
                d="M174 30 L171 19 M171 24 L166 22 M177 29 L180 18 M179 23 L184 21"
                stroke="#d97706"
                strokeWidth="2"
                strokeLinecap="round"
              />
              {/* Glowing Red Nose */}
              <circle cx="187" cy="34" r="3.6" fill="#ef4444" className="rudolph-nose-glow" />
              <circle cx="186" cy="33" r="1.1" fill="#fecaca" />
              {/* Eye */}
              <circle cx="179" cy="33" r="1.3" fill="#1e293b" />
              {/* Collar & Bell */}
              <path d="M167 42 L173 46" stroke="#dc2626" strokeWidth="3" strokeLinecap="round" />
              <circle cx="172" cy="48" r="2.2" fill="#fbbf24" />
            </g>

            {/* Sleigh */}
            <g>
              {/* Runner */}
              <path
                d="M18 64 Q45 66 80 63 Q92 62 96 54"
                stroke="#fbbf24"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <path d="M32 64 L32 54 M68 63 L68 54" stroke="#fbbf24" strokeWidth="2.5" />
              {/* Sleigh Body */}
              <path
                d="M18 38 Q22 56 40 56 L78 56 Q88 56 88 42 L74 42 Q66 46 50 44 L26 34 Z"
                fill="#dc2626"
                stroke="#991b1b"
                strokeWidth="1.5"
              />
              {/* Gold Trim */}
              <path
                d="M20 38 L50 44 Q66 46 76 42"
                stroke="#fde047"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
              {/* Gift Sack in Sleigh */}
              <ellipse cx="36" cy="37" rx="11" ry="9" fill="#b45309" />
              <rect x="29" y="25" width="7" height="7" rx="1" fill="#22c55e" />
              <rect x="38" y="27" width="6" height="6" rx="1" fill="#38bdf8" />

              {/* Mini Santa in Sleigh */}
              <circle cx="62" cy="34" r="7" fill="#dc2626" />
              <circle cx="62" cy="24" r="5.5" fill="#fed7aa" />
              {/* Beard */}
              <path d="M57 25 Q62 33 67 25 Z" fill="#ffffff" />
              {/* Hat */}
              <path d="M56 22 Q62 12 70 19 L56 22 Z" fill="#dc2626" />
              <circle cx="71" cy="19" r="2.2" fill="#ffffff" />
              <rect x="56" y="20.5" width="12" height="2.6" rx="1.3" fill="#ffffff" />
            </g>
          </svg>
        </div>
      )}

      {/* Corner Scene Wrapper (Tree + Arrived Santa) */}
      <div className="festive-corner-stage">
        <div className="corner-ambient-glow" aria-hidden="true" />

        {/* Speech Bubble from Santa */}
        {phase === 'arrived' && showBubble && (
          <div className="santa-speech-bubble" role="status">
            <span>{SANTA_MESSAGES[msgIndex]}</span>
          </div>
        )}

        {/* Stage 2: Animated Santa Claus standing & waving next to the tree */}
        <button
          type="button"
          onClick={handleSantaClick}
          className={`corner-santa-btn ${phase === 'arrived' ? 'is-visible' : 'is-hidden'} ${
            santaExcited ? 'is-excited' : ''
          }`}
          title="Click Santa for a holiday boost!"
          aria-label="Interactive animated Santa Claus"
        >
          <svg viewBox="0 0 96 122" className="corner-santa-svg" width="84" height="108">
            {/* Ground shadow */}
            <ellipse cx="48" cy="115" rx="26" ry="5" fill="rgba(15,23,42,0.22)" />

            {/* Gift Sack behind Santa */}
            <g className="santa-sack">
              <ellipse cx="22" cy="86" rx="14" ry="18" fill="#b45309" />
              <path d="M16 70 Q22 64 28 70" stroke="#fbbf24" strokeWidth="2.5" fill="none" />
              <rect x="13" y="60" width="9" height="9" rx="1.5" fill="#22c55e" />
              <path d="M17.5 60 V69 M13 64.5 H22" stroke="#fde047" strokeWidth="1.5" />
            </g>

            {/* Boots */}
            <rect x="33" y="102" width="12" height="11" rx="4" fill="#1e293b" />
            <rect x="51" y="102" width="12" height="11" rx="4" fill="#1e293b" />

            {/* Red Coat / Body */}
            <path
              d="M28 66 Q26 102 34 104 L62 104 Q70 102 68 66 Q66 54 48 54 Q30 54 28 66 Z"
              fill="#dc2626"
            />
            {/* White Coat Trim */}
            <rect x="29" y="96" width="38" height="7" rx="3.5" fill="#ffffff" />
            <rect x="45" y="56" width="6" height="40" rx="3" fill="#ffffff" />

            {/* Black Belt & Gold Buckle */}
            <rect x="28" y="79" width="40" height="6" rx="2" fill="#1e293b" />
            <rect
              x="43"
              y="77.5"
              width="10"
              height="9"
              rx="2"
              fill="none"
              stroke="#fbbf24"
              strokeWidth="2.4"
            />

            {/* Left Arm (resting) */}
            <path
              d="M31 61 Q20 72 24 82"
              stroke="#dc2626"
              strokeWidth="9"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx="24" cy="83" r="4.5" fill="#ffffff" />

            {/* Right Arm (Waving!) */}
            <g className="santa-waving-arm">
              <path
                d="M65 62 Q78 52 80 38"
                stroke="#dc2626"
                strokeWidth="9"
                strokeLinecap="round"
                fill="none"
              />
              <circle cx="80" cy="36" r="5" fill="#ffffff" />
            </g>

            {/* Head */}
            <circle cx="48" cy="40" r="14" fill="#fed7aa" />
            {/* Rosy Cheeks */}
            <circle cx="39" cy="42" r="2.6" fill="#fda4af" opacity="0.8" />
            <circle cx="57" cy="42" r="2.6" fill="#fda4af" opacity="0.8" />
            {/* Eyes */}
            <circle cx="43" cy="37" r="1.8" fill="#1e293b" />
            <circle cx="53" cy="37" r="1.8" fill="#1e293b" />
            {/* Nose */}
            <circle cx="48" cy="40.5" r="2.5" fill="#f87171" />

            {/* Fluffy Beard & Mustache */}
            <path
              d="M34 42 Q34 62 48 63 Q62 62 62 42 Q55 46 48 45 Q41 46 34 42 Z"
              fill="#ffffff"
            />
            <path
              d="M40 43 Q44 47 48 44 Q52 47 56 43"
              stroke="#e2e8f0"
              strokeWidth="1.4"
              fill="none"
            />

            {/* Santa Hat */}
            <g className="santa-hat-bob">
              <path d="M33 32 Q46 10 66 25 Q57 29 59 32 Z" fill="#dc2626" />
              <rect x="32" y="28" width="32" height="6.5" rx="3.2" fill="#ffffff" />
              <circle cx="67" cy="25" r="4.6" fill="#ffffff" />
            </g>
          </svg>
        </button>

        {/* Animated Christmas Tree */}
        <button
          type="button"
          onClick={handleTreeClick}
          className={`corner-tree-btn ${partyLights ? 'is-party' : ''}`}
          title="Click the Christmas Tree for festive sparkles!"
          aria-label="Interactive animated Christmas tree"
        >
          <svg viewBox="0 0 150 190" className="corner-tree-svg" width="138" height="175">
            <defs>
              <radialGradient id="starGlowGrad" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#fef08a" stopOpacity="0.95" />
                <stop offset="60%" stopColor="#facc15" stopOpacity="0.35" />
                <stop offset="100%" stopColor="#facc15" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="treeGrad1" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22c55e" />
                <stop offset="100%" stopColor="#15803d" />
              </linearGradient>
              <linearGradient id="treeGrad2" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#16a34a" />
                <stop offset="100%" stopColor="#166534" />
              </linearGradient>
            </defs>

            {/* Snowy Mound */}
            <ellipse cx="75" cy="176" rx="64" ry="11" fill="#e2e8f0" opacity="0.85" />
            <ellipse cx="75" cy="174" rx="56" ry="8" fill="#ffffff" opacity="0.95" />

            {/* Tree Trunk */}
            <rect x="65" y="148" width="20" height="26" rx="3" fill="#78350f" />
            <rect x="68" y="148" width="5" height="24" rx="2" fill="#92400e" />

            {/* Swaying Tree Body */}
            <g className="tree-sway-group">
              {/* Bottom Tier */}
              <path d="M75 84 L18 152 Q75 162 132 152 Z" fill="url(#treeGrad2)" />
              <path
                d="M22 148 Q38 153 54 149 Q75 154 96 149 Q114 153 128 148"
                stroke="#f8fafc"
                strokeWidth="3.5"
                strokeLinecap="round"
                fill="none"
                opacity="0.85"
              />

              {/* Mid-Lower Tier */}
              <path d="M75 58 L27 120 Q75 129 123 120 Z" fill="url(#treeGrad1)" />
              <path
                d="M31 116 Q50 121 75 118 Q100 121 119 116"
                stroke="#f8fafc"
                strokeWidth="3"
                strokeLinecap="round"
                fill="none"
                opacity="0.82"
              />

              {/* Mid-Upper Tier */}
              <path d="M75 36 L38 88 Q75 96 112 88 Z" fill="url(#treeGrad2)" />

              {/* Top Tier */}
              <path d="M75 18 L50 58 Q75 64 100 58 Z" fill="url(#treeGrad1)" />

              {/* Golden Tinsel Garlands */}
              <path
                d="M52 54 Q75 66 98 54"
                stroke="#fde047"
                strokeWidth="2.4"
                strokeDasharray="4 3"
                fill="none"
              />
              <path
                d="M40 84 Q75 100 110 84"
                stroke="#fde047"
                strokeWidth="2.6"
                strokeDasharray="4 3"
                fill="none"
              />
              <path
                d="M29 116 Q75 135 121 116"
                stroke="#fde047"
                strokeWidth="2.8"
                strokeDasharray="4 3"
                fill="none"
              />

              {/* Ornaments (Baubles) */}
              <circle cx="64" cy="48" r="4" fill="#ef4444" />
              <circle cx="62.8" cy="46.8" r="1.2" fill="#fecaca" />

              <circle cx="86" cy="52" r="3.8" fill="#38bdf8" />
              <circle cx="84.8" cy="50.8" r="1.1" fill="#e0f2fe" />

              <circle cx="52" cy="78" r="4.5" fill="#fbbf24" />
              <circle cx="50.6" cy="76.6" r="1.3" fill="#fef9c3" />

              <circle cx="95" cy="76" r="4.5" fill="#f43f5e" />
              <circle cx="93.6" cy="74.6" r="1.3" fill="#ffe4e6" />

              <circle cx="74" cy="96" r="5" fill="#38bdf8" />
              <circle cx="72.4" cy="94.4" r="1.4" fill="#e0f2fe" />

              <circle cx="44" cy="112" r="4.8" fill="#ef4444" />
              <circle cx="42.5" cy="110.5" r="1.3" fill="#fecaca" />

              <circle cx="104" cy="111" r="4.8" fill="#fbbf24" />
              <circle cx="102.5" cy="109.5" r="1.3" fill="#fef9c3" />

              <circle cx="60" cy="138" r="5.2" fill="#f43f5e" />
              <circle cx="58.4" cy="136.4" r="1.4" fill="#ffe4e6" />

              <circle cx="92" cy="139" r="5.2" fill="#38bdf8" />
              <circle cx="90.4" cy="137.4" r="1.4" fill="#e0f2fe" />

              {/* Twinkling Fairy Lights */}
              <circle cx="75" cy="34" r="2.6" className="tree-light l1" />
              <circle cx="58" cy="64" r="2.6" className="tree-light l2" />
              <circle cx="91" cy="65" r="2.6" className="tree-light l3" />
              <circle cx="75" cy="74" r="2.6" className="tree-light l4" />
              <circle cx="46" cy="95" r="2.8" className="tree-light l1" />
              <circle cx="102" cy="95" r="2.8" className="tree-light l2" />
              <circle cx="63" cy="118" r="2.8" className="tree-light l3" />
              <circle cx="88" cy="120" r="2.8" className="tree-light l4" />
              <circle cx="34" cy="142" r="3" className="tree-light l2" />
              <circle cx="75" cy="145" r="3" className="tree-light l1" />
              <circle cx="114" cy="142" r="3" className="tree-light l3" />

              {/* Star Topper */}
              <circle cx="75" cy="16" r="15" fill="url(#starGlowGrad)" className="tree-star-halo" />
              <polygon
                points="75,4 78.5,11.5 86.8,12.5 80.7,18.2 82.3,26.4 75,22.3 67.7,26.4 69.3,18.2 63.2,12.5 71.5,11.5"
                fill="#fde047"
                stroke="#f59e0b"
                strokeWidth="1"
                className="tree-star-shape"
              />
            </g>

            {/* Wrapped Gift Boxes Under the Tree */}
            <g className="tree-gifts">
              {/* Left Crimson Gift */}
              <rect x="33" y="156" width="22" height="18" rx="2.5" fill="#e11d48" />
              <rect x="42" y="156" width="4" height="18" fill="#fde047" />
              <rect x="33" y="163" width="22" height="4" fill="#fde047" />
              <path d="M44 156 Q39 151 43 151 Q46 151 44 156 Q48 151 45 151" fill="#fde047" />

              {/* Right Emerald Gift */}
              <rect x="94" y="158" width="20" height="16" rx="2.5" fill="#16a34a" />
              <rect x="102" y="158" width="4" height="16" fill="#ef4444" />
              <rect x="94" y="164" width="20" height="4" fill="#ef4444" />

              {/* Front Gold Gift */}
              <rect x="58" y="162" width="18" height="14" rx="2" fill="#f59e0b" />
              <rect x="65.5" y="162" width="3" height="14" fill="#ffffff" />
              <rect x="58" y="167.5" width="18" height="3" fill="#ffffff" />
            </g>
          </svg>
        </button>
      </div>
    </div>
  );
};
