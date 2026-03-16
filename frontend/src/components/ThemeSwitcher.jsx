import React from 'react';

const THEMES = [
  { id: 'professional', label: '🏢 專業風', desc: 'Dark & Data-Driven' },
  { id: 'kawaii',       label: '🌸 可愛風', desc: 'Cute & Playful' },
  { id: 'minimal',      label: '🎯 簡約風', desc: 'Clean & Minimal' },
];

export default function ThemeSwitcher({ currentTheme, onThemeChange }) {
  return (
    <div className="theme-switcher">
      <span className="theme-label">主題風格</span>
      <div className="theme-buttons">
        {THEMES.map(t => (
          <button
            key={t.id}
            className={`theme-btn ${currentTheme === t.id ? 'active' : ''}`}
            onClick={() => onThemeChange(t.id)}
            title={t.desc}
          >
            {t.label}
          </button>
        ))}
      </div>
    </div>
  );
}
