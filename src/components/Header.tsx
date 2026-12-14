import React, { useState } from 'react';
import {
  ArrowLeft,
  History,
  Moon,
  Sparkles,
  Sun,
  TreePine,
  Type,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AppView, QuizMode } from '../types';
import { playBulbClickSound } from '../utils/sound';
import { triggerFestiveBurst } from './SnowfallOverlay';

interface HeaderProps {
  view: AppView;
  mode?: QuizMode;
  scopeLabel?: string;
  attemptsCount?: number;
  inProgressCount?: number;
  theme: 'light' | 'dark';
  soundEnabled: boolean;
  fontSize: 'normal' | 'large';
  snowEnabled: boolean;
  lightsEnabled: boolean;
  onToggleTheme: () => void;
  onToggleSound: () => void;
  onToggleFontSize: () => void;
  onToggleSnow: () => void;
  onToggleLights: () => void;
  onGoHome: () => void;
  onOpenAttempts: () => void;
}

const BULB_COLORS = ['red', 'gold', 'green', 'blue', 'red', 'gold', 'green', 'blue', 'red', 'gold', 'green', 'blue', 'red', 'gold', 'green', 'blue'];

export const Header: React.FC<HeaderProps> = ({
  view,
  mode,
  scopeLabel,
  attemptsCount = 0,
  inProgressCount = 0,
  theme,
  soundEnabled,
  fontSize,
  snowEnabled,
  lightsEnabled,
  onToggleTheme,
  onToggleSound,
  onToggleFontSize,
  onToggleSnow,
  onToggleLights,
  onGoHome,
  onOpenAttempts,
}) => {
  const [dimmedBulbs, setDimmedBulbs] = useState<Record<number, boolean>>({});

  const modeLabel =
    mode === 'practice' ? 'Practice Mode' : mode === 'test' ? 'Test Mode' : 'Revision Mode';

  const handleBulbClick = (idx: number, e: React.MouseEvent<HTMLButtonElement>) => {
    playBulbClickSound(soundEnabled, idx);
    const rect = e.currentTarget.getBoundingClientRect();
    triggerFestiveBurst({
      x: rect.left + rect.width / 2,
      y: rect.bottom + 4,
      count: 10,
      kind: 'sparkle',
    });
    setDimmedBulbs((prev) => ({ ...prev, [idx]: !prev[idx] }));
  };

  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="header-left">
          {view === 'attempt_review' ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onOpenAttempts}
              title="Back to My Attempts"
            >
              <ArrowLeft size={16} />
              <span className="hide-xs">My Attempts</span>
            </button>
          ) : view !== 'home' ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onGoHome}
              title="Back to Chapter Selection (your progress is saved)"
            >
              <ArrowLeft size={16} />
              <span className="hide-xs">Chapters</span>
            </button>
          ) : (
            <div className="brand-mark brand-mark-festive" aria-hidden="true">
              <TreePine size={19} />
            </div>
          )}

          <div className="header-title-wrap">
            <div className="header-title-row">
              <span className="header-title">GATE CSE 2027 Quiz</span>
              <span className="holiday-header-pill">Holiday Edition</span>
            </div>
            {(view === 'quiz' || view === 'results') && scopeLabel ? (
              <div className="header-subtitle">
                {scopeLabel} &bull; <span className={`mode-pill mode-${mode}`}>{modeLabel}</span>
              </div>
            ) : view === 'attempts' ? (
              <div className="header-subtitle">My Attempts &amp; Saved Progress History</div>
            ) : view === 'attempt_review' && scopeLabel ? (
              <div className="header-subtitle">Attempt Review &bull; {scopeLabel}</div>
            ) : (
              <div className="header-subtitle">
                Interactive Question Bank &amp; Predicted Mock Tests
              </div>
            )}
          </div>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className={`btn btn-sm nav-attempts-btn ${
              view === 'attempts' || view === 'attempt_review' ? 'btn-primary' : 'btn-secondary'
            }`}
            onClick={onOpenAttempts}
            title="View all saved, in-progress, and submitted attempts"
          >
            <History size={15} />
            <span>My Attempts</span>
            {attemptsCount > 0 && (
              <span className="nav-count-badge">
                {attemptsCount}
                {inProgressCount > 0 ? ` (${inProgressCount} live)` : ''}
              </span>
            )}
          </button>
          <button
            type="button"
            className={`icon-btn ${snowEnabled ? 'is-festive-active' : ''}`}
            onClick={onToggleSnow}
            aria-label={snowEnabled ? 'Hide Christmas tree and Santa' : 'Show Christmas tree and Santa'}
            title={snowEnabled ? 'Tree & Santa On (click to hide)' : 'Tree & Santa Off (click to show)'}
          >
            <TreePine size={16} />
            <span className="icon-btn-label hide-sm">Tree &amp; Santa</span>
          </button>

          <button
            type="button"
            className={`icon-btn ${lightsEnabled ? 'is-festive-active' : ''}`}
            onClick={onToggleLights}
            aria-label={lightsEnabled ? 'Turn string lights off' : 'Turn string lights on'}
            title={lightsEnabled ? 'String Lights On' : 'String Lights Off'}
          >
            <Sparkles size={16} />
            <span className="icon-btn-label hide-sm">Lights</span>
          </button>

          <button
            type="button"
            className={`icon-btn ${fontSize === 'large' ? 'is-active' : ''}`}
            onClick={onToggleFontSize}
            aria-label={fontSize === 'large' ? 'Use standard text size' : 'Use large text size'}
            title={
              fontSize === 'large'
                ? 'Text Size: Large (click for Normal)'
                : 'Text Size: Normal (click for Large)'
            }
          >
            <Type size={17} />
            <span className="icon-btn-label hide-sm">{fontSize === 'large' ? 'A+' : 'A'}</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
            title={soundEnabled ? 'Sound On' : 'Sound Off'}
          >
            {soundEnabled ? <Volume2 size={18} /> : <VolumeX size={18} />}
            <span className="icon-btn-label hide-sm">{soundEnabled ? 'Sound On' : 'Muted'}</span>
          </button>

          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Snowy Light Mode' : 'Midnight North Pole Dark Mode'}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            <span className="icon-btn-label hide-sm">{theme === 'dark' ? 'Snowy' : 'Night'}</span>
          </button>
        </div>
      </div>

      {lightsEnabled && (
        <div className="string-lights-bar" aria-label="Interactive Christmas string lights">
          <div className="string-wire" />
          <div className="string-bulbs">
            {BULB_COLORS.map((color, idx) => (
              <button
                key={idx}
                type="button"
                className={`light-bulb bulb-${color} ${dimmedBulbs[idx] ? 'is-off' : ''}`}
                onClick={(e) => handleBulbClick(idx, e)}
                style={{ animationDelay: `${(idx % 5) * 0.35}s` }}
                aria-label={`Toggle ${color} holiday light ${idx + 1}`}
                title="Click to chime & toggle bulb!"
              />
            ))}
          </div>
        </div>
      )}
    </header>
  );
};
