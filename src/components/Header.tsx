import React from 'react';
import { ArrowLeft, BookOpen, Moon, Sun, Type, Volume2, VolumeX } from 'lucide-react';
import type { AppView, QuizMode } from '../types';

interface HeaderProps {
  view: AppView;
  mode?: QuizMode;
  scopeLabel?: string;
  theme: 'light' | 'dark';
  soundEnabled: boolean;
  fontSize: 'normal' | 'large';
  onToggleTheme: () => void;
  onToggleSound: () => void;
  onToggleFontSize: () => void;
  onGoHome: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  view,
  mode,
  scopeLabel,
  theme,
  soundEnabled,
  fontSize,
  onToggleTheme,
  onToggleSound,
  onToggleFontSize,
  onGoHome,
}) => {
  const modeLabel =
    mode === 'practice' ? 'Practice Mode' : mode === 'test' ? 'Test Mode' : 'Revision Mode';

  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="header-left">
          {view !== 'home' ? (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onGoHome}
              title="Back to Chapter Selection"
            >
              <ArrowLeft size={16} />
              <span className="hide-xs">Chapters</span>
            </button>
          ) : (
            <div className="brand-mark" aria-hidden="true">
              <BookOpen size={18} />
            </div>
          )}

          <div className="header-title-wrap">
            <div className="header-title">GATE CSE 2027 Quiz</div>
            {view !== 'home' && scopeLabel ? (
              <div className="header-subtitle">
                {scopeLabel} &bull; <span className={`mode-pill mode-${mode}`}>{modeLabel}</span>
              </div>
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
            className={`icon-btn ${fontSize === 'large' ? 'is-active' : ''}`}
            onClick={onToggleFontSize}
            aria-label={fontSize === 'large' ? 'Use standard text size' : 'Use large text size'}
            title={fontSize === 'large' ? 'Text Size: Large (click for Normal)' : 'Text Size: Normal (click for Large)'}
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
            title={theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
          >
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            <span className="icon-btn-label hide-sm">{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
