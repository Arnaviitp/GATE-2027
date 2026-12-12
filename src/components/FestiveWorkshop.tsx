import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Gift,
  Play,
  Snowflake,
  Sparkles,
  Star,
  TreePine,
} from 'lucide-react';
import type { GlobalStats, Question, QuizMode } from '../types';
import { loadFestiveProgress, saveFestiveProgress, type FestiveProgress } from '../utils/storage';
import { playGiftUnwrapSound, playTreeChime } from '../utils/sound';
import { triggerFestiveBurst } from './SnowfallOverlay';

interface FestiveWorkshopProps {
  questions: Question[];
  stats: GlobalStats;
  soundEnabled: boolean;
  onLaunchChallenge: (opts: {
    scopeId: string;
    scopeLabel: string;
    questionIds: string[];
    mode: QuizMode;
  }) => void;
}

interface GiftPack {
  id: string;
  title: string;
  ribbon: 'crimson' | 'emerald' | 'gold' | 'berry' | 'ice';
  chapters: string[];
  tag: string;
  tip: string;
}

const GIFT_PACKS: GiftPack[] = [
  {
    id: 'gift_algo',
    title: "Santa's Route Express",
    ribbon: 'crimson',
    chapters: ['algorithms', 'pds'],
    tag: 'ALG & PDS',
    tip: 'Holiday Tip: Remember Dijkstra fails with negative edges, while Bellman-Ford detects negative cycles in O(V·E).',
  },
  {
    id: 'gift_os',
    title: 'Reindeer Scheduling',
    ribbon: 'emerald',
    chapters: ['operating_systems'],
    tag: 'OS',
    tip: 'Holiday Tip: Belady’s anomaly can occur in FIFO page replacement, never in LRU or Optimal stack algorithms.',
  },
  {
    id: 'gift_dbms',
    title: 'Naughty & Nice SQL',
    ribbon: 'gold',
    chapters: ['dbms'],
    tag: 'DBMS',
    tip: 'Holiday Tip: Every relation is always guaranteed a lossless + dependency-preserving decomposition into 3NF (not always BCNF).',
  },
  {
    id: 'gift_cn',
    title: 'Sleigh Packet Routing',
    ribbon: 'ice',
    chapters: ['computer_networks'],
    tag: 'CN',
    tip: 'Holiday Tip: Sliding window utilization η = min(1, W / (1 + 2a)), where a = T_prop / T_trans.',
  },
  {
    id: 'gift_math',
    title: 'Snowflake Probability',
    ribbon: 'berry',
    chapters: ['engineering_mathematics', 'discrete_mathematics'],
    tag: 'EM & DM',
    tip: 'Holiday Tip: Sum of eigenvalues equals the matrix trace, and their product equals the determinant!',
  },
  {
    id: 'gift_core',
    title: 'Elf Automata & Chips',
    ribbon: 'crimson',
    chapters: ['toc', 'compiler_design', 'digital_logic', 'coa'],
    tag: 'TOC/CD/DL/COA',
    tip: 'Holiday Tip: CFLs are closed under union, concatenation & Kleene star, but NOT under intersection or complement.',
  },
  {
    id: 'gift_ga',
    title: 'Candy-Cane Dash',
    ribbon: 'emerald',
    chapters: ['general_aptitude'],
    tag: 'GA',
    tip: 'Holiday Tip: Secure all 15 General Aptitude marks early—test boundary values and eliminate extreme choices first.',
  },
];

interface TreeOrnament {
  id: string;
  cx: number;
  cy: number;
  color: string;
  label: string;
  requirement: string;
  unlocked: boolean;
}

function getChristmasCountdown(): { badge: string; sub: string } {
  const now = new Date();
  const month = now.getMonth(); // 0-indexed, 11 = Dec
  const day = now.getDate();
  if (month === 11 && day === 25) {
    return { badge: 'Merry Christmas!', sub: 'Gift yourself 5 solved GATE questions today' };
  }
  if (month === 11 && day < 25) {
    const left = 25 - day;
    return {
      badge: `${left} ${left === 1 ? 'Day' : 'Days'} to Christmas`,
      sub: 'Unwrap daily GATE mini-challenges & decorate your study tree',
    };
  }
  return {
    badge: 'Holiday Study Season',
    sub: 'Keep your festive streak glowing toward GATE CSE 2027',
  };
}

function getHolidayRank(attempted: number, correct: number): { title: string; nextHint: string } {
  const acc = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
  if (correct >= 100 && acc >= 65) {
    return { title: "Santa's AIR-100 Grandmaster", nextHint: 'Max festive rank achieved!' };
  }
  if (correct >= 50) {
    return { title: 'North Pole Tactician', nextHint: `${100 - correct} more correct for Grandmaster` };
  }
  if (correct >= 20) {
    return { title: 'Reindeer Navigator', nextHint: `${50 - correct} more correct for Tactician` };
  }
  if (correct >= 5) {
    return { title: 'Elf Scholar', nextHint: `${20 - correct} more correct for Reindeer Navigator` };
  }
  return { title: 'Snowflake Apprentice', nextHint: `${Math.max(1, 5 - correct)} more correct for Elf Scholar` };
}

export const FestiveWorkshop: React.FC<FestiveWorkshopProps> = ({
  questions,
  stats,
  soundEnabled,
  onLaunchChallenge,
}) => {
  const [festiveProgress, setFestiveProgress] = useState<FestiveProgress>(() =>
    loadFestiveProgress()
  );
  const [collapsed, setCollapsed] = useState(false);
  const [activeGiftId, setActiveGiftId] = useState<string | null>(() => {
    const fp = loadFestiveProgress();
    return fp.openedGifts.length > 0 ? fp.openedGifts[fp.openedGifts.length - 1] : null;
  });
  const [treeNote, setTreeNote] = useState<string>(
    'Click the star or any glowing ornament on your study tree!'
  );
  const [treeLightsGlow, setTreeLightsGlow] = useState(true);

  const attemptList = Object.values(stats.attempts);
  const totalAttempted = attemptList.length;
  const totalCorrect = attemptList.filter((a) => a.lastCorrect).length;
  const accuracy = totalAttempted > 0 ? Math.round((totalCorrect / totalAttempted) * 100) : 0;
  const mockAttempted = useMemo(
    () =>
      questions.some(
        (q) => q.sourceGroup === 'mock' && Boolean(stats.attempts[q.id])
      ),
    [questions, stats.attempts]
  );

  const ornaments: TreeOrnament[] = useMemo(
    () => [
      {
        id: 'orn_welcome',
        cx: 90,
        cy: 64,
        color: '#fbbf24',
        label: 'Welcome Bell',
        requirement: 'Unlocked by visiting the Holiday Workshop',
        unlocked: true,
      },
      {
        id: 'orn_first',
        cx: 72,
        cy: 90,
        color: '#ef4444',
        label: 'First Spark Ornament',
        requirement: 'Solve 1 question correctly',
        unlocked: totalCorrect >= 1,
      },
      {
        id: 'orn_five',
        cx: 108,
        cy: 96,
        color: '#38bdf8',
        label: 'Frost Crystal Bauble',
        requirement: 'Attempt at least 5 questions',
        unlocked: totalAttempted >= 5,
      },
      {
        id: 'orn_bm',
        cx: 62,
        cy: 122,
        color: '#f472b6',
        label: 'Holly Bookmark Ribbon',
        requirement: 'Bookmark 3 questions for revision',
        unlocked: stats.bookmarks.length >= 3,
      },
      {
        id: 'orn_gifts',
        cx: 92,
        cy: 126,
        color: '#a855f7',
        label: 'Gift Unwrapper Gem',
        requirement: 'Unwrap 3 Holiday Gift Boxes',
        unlocked: festiveProgress.openedGifts.length >= 3,
      },
      {
        id: 'orn_acc',
        cx: 120,
        cy: 124,
        color: '#22c55e',
        label: 'Precision Emerald',
        requirement: '70%+ accuracy across 10+ attempts',
        unlocked: totalAttempted >= 10 && accuracy >= 70,
      },
      {
        id: 'orn_25',
        cx: 74,
        cy: 152,
        color: '#f97316',
        label: 'Sleigh Lantern',
        requirement: 'Solve 25 questions correctly',
        unlocked: totalCorrect >= 25,
      },
      {
        id: 'orn_mock',
        cx: 110,
        cy: 154,
        color: '#fde047',
        label: 'Mock Master Bell',
        requirement: 'Attempt any Predicted Mock Test question',
        unlocked: mockAttempted,
      },
    ],
    [
      totalCorrect,
      totalAttempted,
      stats.bookmarks.length,
      festiveProgress.openedGifts.length,
      accuracy,
      mockAttempted,
    ]
  );

  const unlockedCount = ornaments.filter((o) => o.unlocked).length;
  const countdown = getChristmasCountdown();
  const rank = getHolidayRank(totalAttempted, totalCorrect);

  const handleStarClick = (e: React.MouseEvent) => {
    playTreeChime(soundEnabled, festiveProgress.starClicks);
    triggerFestiveBurst({
      x: e.clientX,
      y: e.clientY,
      count: 26,
      kind: 'sparkle',
    });
    const next: FestiveProgress = {
      ...festiveProgress,
      starClicks: festiveProgress.starClicks + 1,
    };
    setFestiveProgress(next);
    saveFestiveProgress(next);
    setTreeNote(
      `North Star wished! (${next.starClicks} ${next.starClicks === 1 ? 'wish' : 'wishes'} • Keep shining for GATE 2027!)`
    );
  };

  const handleOrnamentClick = (orn: TreeOrnament, idx: number, e: React.MouseEvent) => {
    playTreeChime(soundEnabled, idx + 1);
    if (orn.unlocked) {
      triggerFestiveBurst({ x: e.clientX, y: e.clientY, count: 18, kind: 'sparkle' });
      setTreeNote(`Unlocked: ${orn.label} — ${orn.requirement}!`);
    } else {
      setTreeNote(`Locked: ${orn.label} — Goal: ${orn.requirement}.`);
    }
  };

  const handleShakeTree = (e: React.MouseEvent) => {
    playGiftUnwrapSound(soundEnabled);
    triggerFestiveBurst({ x: e.clientX, y: e.clientY - 40, count: 40, kind: 'snowflurry' });
    setTreeNote('Snow flurry shaken from the pine branches!');
  };

  const handleGiftClick = (pack: GiftPack, e: React.MouseEvent) => {
    const alreadyOpened = festiveProgress.openedGifts.includes(pack.id);
    if (!alreadyOpened) {
      const next: FestiveProgress = {
        ...festiveProgress,
        openedGifts: [...festiveProgress.openedGifts, pack.id],
      };
      setFestiveProgress(next);
      saveFestiveProgress(next);
      playGiftUnwrapSound(soundEnabled);
      triggerFestiveBurst({ x: e.clientX, y: e.clientY, count: 38, kind: 'gift' });
    } else {
      playTreeChime(soundEnabled, 3);
    }
    setActiveGiftId(pack.id);
  };

  const launchGiftMiniQuiz = (pack: GiftPack) => {
    const pool = questions.filter((q) => pack.chapters.includes(q.chapterId));
    const undone = pool.filter((q) => !stats.attempts[q.id]);
    const source = undone.length >= 5 ? undone : pool;
    const picked = [...source].sort(() => Math.random() - 0.5).slice(0, 5);
    if (picked.length === 0) return;
    onLaunchChallenge({
      scopeId: `festive_${pack.id}`,
      scopeLabel: `Holiday Gift: ${pack.title} (5 Qs)`,
      questionIds: picked.map((q) => q.id),
      mode: 'practice',
    });
  };

  const activeGift = GIFT_PACKS.find((g) => g.id === activeGiftId) || null;

  return (
    <section className="festive-workshop fade-in" aria-label="Santa's GATE Study Workshop">
      <div className="fw-header">
        <div className="fw-title-group">
          <div className="fw-badge">
            <Sparkles size={13} />
            <span>{countdown.badge}</span>
          </div>
          <h2>Santa&apos;s GATE CSE Study Workshop</h2>
          <p className="fw-sub">{countdown.sub}</p>
        </div>

        <div className="fw-header-right">
          <div className="fw-rank-pill" title={rank.nextHint}>
            <Star size={14} fill="currentColor" />
            <div>
              <div className="fw-rank-name">{rank.title}</div>
              <div className="fw-rank-hint">{rank.nextHint}</div>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => setCollapsed((c) => !c)}
            aria-expanded={!collapsed}
          >
            {collapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
            <span>{collapsed ? 'Open Workshop' : 'Minimize'}</span>
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="fw-body">
          {/* Interactive Study Tree */}
          <div className="fw-tree-card">
            <div className="fw-tree-top">
              <span className="fw-card-title">
                <TreePine size={15} /> Study Tree ({unlockedCount}/{ornaments.length} Ornaments)
              </span>
              <button
                type="button"
                className={`pill-btn pill-sm ${treeLightsGlow ? 'active' : ''}`}
                onClick={() => setTreeLightsGlow((v) => !v)}
              >
                {treeLightsGlow ? 'Lights On' : 'Lights Off'}
              </button>
            </div>

            <div className="fw-tree-stage">
              <svg
                viewBox="0 0 180 190"
                className={`study-tree-svg ${treeLightsGlow ? 'lights-on' : ''}`}
                role="img"
                aria-label="Interactive Study Christmas Tree"
              >
                {/* Soft snowy ground */}
                <ellipse cx="90" cy="176" rx="64" ry="9" className="tree-snow-base" />

                {/* Trunk */}
                <rect x="79" y="156" width="22" height="20" rx="3" fill="#78350f" />

                {/* Tree Tiers */}
                <polygon points="90,28 52,78 128,78" className="tree-bough tree-bough-top" />
                <polygon points="90,56 40,118 140,118" className="tree-bough tree-bough-mid" />
                <polygon points="90,88 28,160 152,160" className="tree-bough tree-bough-bot" />

                {/* Garland Curves */}
                <path
                  d="M 60 72 Q 90 86 120 72"
                  fill="none"
                  stroke="#fde047"
                  strokeWidth="1.8"
                  strokeDasharray="3 3"
                  opacity="0.75"
                />
                <path
                  d="M 48 110 Q 90 128 132 110"
                  fill="none"
                  stroke="#fde047"
                  strokeWidth="1.8"
                  strokeDasharray="3 3"
                  opacity="0.75"
                />
                <path
                  d="M 36 146 Q 90 166 144 146"
                  fill="none"
                  stroke="#fde047"
                  strokeWidth="1.8"
                  strokeDasharray="3 3"
                  opacity="0.75"
                />

                {/* Twinkling Fairy Lights */}
                {[
                  { x: 78, y: 60, c: '#f43f5e', d: '0s' },
                  { x: 102, y: 66, c: '#fde047', d: '0.4s' },
                  { x: 64, y: 98, c: '#38bdf8', d: '0.8s' },
                  { x: 92, y: 102, c: '#4ade80', d: '0.2s' },
                  { x: 118, y: 100, c: '#f43f5e', d: '1.1s' },
                  { x: 50, y: 138, c: '#fde047', d: '0.6s' },
                  { x: 88, y: 140, c: '#38bdf8', d: '0.9s' },
                  { x: 128, y: 138, c: '#f43f5e', d: '0.3s' },
                ].map((b, i) => (
                  <circle
                    key={i}
                    cx={b.x}
                    cy={b.y}
                    r="2.8"
                    fill={treeLightsGlow ? b.c : '#64748b'}
                    className={treeLightsGlow ? 'tree-fairy-bulb' : ''}
                    style={{ animationDelay: b.d }}
                  />
                ))}

                {/* Interactive Star Topper */}
                <g
                  className="tree-star-btn"
                  onClick={handleStarClick}
                  role="button"
                  tabIndex={0}
                  aria-label="Click the tree star to make a wish"
                >
                  <polygon
                    points="90,8 94.5,18 105,19 97,26 99,36.5 90,31 81,36.5 83,26 75,19 85.5,18"
                    fill="#facc15"
                    stroke="#fef08a"
                    strokeWidth="1.2"
                  />
                </g>

                {/* Milestone Ornaments */}
                {ornaments.map((orn, idx) => (
                  <g
                    key={orn.id}
                    className={`tree-ornament ${orn.unlocked ? 'is-unlocked' : 'is-locked'}`}
                    onClick={(e) => handleOrnamentClick(orn, idx, e)}
                    role="button"
                    tabIndex={0}
                    aria-label={`${orn.label} (${orn.unlocked ? 'Unlocked' : 'Locked'})`}
                  >
                    <circle
                      cx={orn.cx}
                      cy={orn.cy}
                      r={orn.unlocked ? 6.2 : 5}
                      fill={orn.unlocked ? orn.color : '#475569'}
                      stroke={orn.unlocked ? '#ffffff' : '#94a3b8'}
                      strokeWidth="1.4"
                    />
                    {orn.unlocked && (
                      <circle cx={orn.cx - 2} cy={orn.cy - 2} r="1.5" fill="#ffffff" opacity="0.7" />
                    )}
                  </g>
                ))}
              </svg>
            </div>

            <div className="fw-tree-note">{treeNote}</div>

            <div className="fw-tree-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleShakeTree}>
                <Snowflake size={14} /> Shake Tree for Snow
              </button>
            </div>
          </div>

          {/* Mystery Gift Boxes & Revealed Challenge */}
          <div className="fw-gifts-card">
            <div className="fw-gifts-top">
              <div>
                <span className="fw-card-title">
                  <Gift size={15} /> Holiday Gift Challenges ({festiveProgress.openedGifts.length}/{GIFT_PACKS.length} Unwrapped)
                </span>
                <p className="fw-gifts-hint">
                  Click any gift box to unwrap a GATE CSE formula tip &amp; a 5-question festive mini-challenge!
                </p>
              </div>
            </div>

            <div className="gifts-grid">
              {GIFT_PACKS.map((pack) => {
                const isOpened = festiveProgress.openedGifts.includes(pack.id);
                const isSelected = activeGiftId === pack.id;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    className={`gift-box gift-ribbon-${pack.ribbon} ${isOpened ? 'is-opened' : ''} ${
                      isSelected ? 'is-selected' : ''
                    }`}
                    onClick={(e) => handleGiftClick(pack, e)}
                    title={isOpened ? `Opened: ${pack.title}` : `Click to unwrap ${pack.tag} gift!`}
                  >
                    <div className="gift-lid" />
                    <div className="gift-ribbon-v" />
                    <div className="gift-ribbon-h" />
                    <div className="gift-content">
                      <Gift size={18} className="gift-icon" />
                      <span className="gift-tag">{pack.tag}</span>
                      <span className="gift-state">{isOpened ? 'Opened' : 'Unwrap!'}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {activeGift ? (
              <div className="gift-reveal-panel fade-in">
                <div className="gift-reveal-head">
                  <div>
                    <span className="gift-reveal-kicker">Unwrapped Holiday Challenge</span>
                    <h3>{activeGift.title}</h3>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => launchGiftMiniQuiz(activeGift)}
                  >
                    <Play size={14} /> Play 5-Q Challenge
                  </button>
                </div>
                <p className="gift-reveal-tip">{activeGift.tip}</p>
              </div>
            ) : (
              <div className="gift-reveal-panel gift-reveal-empty">
                <Sparkles size={16} className="text-warning" />
                <span>Pick a wrapped gift above to reveal a GATE CSE cheat-sheet tip and launch a 5-question holiday sprint!</span>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
