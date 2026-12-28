import type { LanSnapTargetKind } from '../../src/types/index';
import { escapeHtml } from './lanSecurity';

export type MobileCompanionTab = 'snap' | 'fsrs' | 'mistakes' | 'audio';

export function buildMobileSnapHtml(
  token: string,
  targetKind: LanSnapTargetKind,
  expiresAtIso: string,
  initialTabOverride?: MobileCompanionTab
): string {
  const isScratchpad = targetKind === 'scratchpad_grade';
  const defaultTab: MobileCompanionTab =
    initialTabOverride ||
    (targetKind === 'fsrs_flashcards'
      ? 'fsrs'
      : targetKind === 'companion_hub'
        ? 'mistakes'
        : 'snap');
  const heading = isScratchpad
    ? '拍摄草稿演算纸 · 直传 AI 批改'
    : '拍摄纸质错题 · 直传电脑入库';
  const subtitle = isScratchpad
    ? '将手机对准手写演算纸拍摄，照片将在局域网内即时传回当前大题作答框。'
    : '将手机对准教辅或真题卷错题拍摄，照片将在局域网内即时传回错题录入窗。';
  const primaryBtnLabel = isScratchpad ? '打开相机拍摄演草纸' : '打开相机拍摄纸质错题';
  const safeTokenJson = JSON.stringify(token);
  const safeExpiresJson = JSON.stringify(expiresAtIso);
  const safeDefaultTabJson = JSON.stringify(defaultTab);

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="color-scheme" content="light dark" />
<title>青禾学律 · 局域网手机伴侣</title>
<style>
  :root {
    --canvas: #F7F9F7;
    --surface: #FFFFFF;
    --subtle: #EFF4F0;
    --border: #DCE5DF;
    --ink: #14241E;
    --ink-2: #52665E;
    --ink-3: #7C8F87;
    --accent: #1B7F5C;
    --accent-hover: #15694B;
    --accent-tint: #E7F4EE;
    --accent-border: #B9DEC9;
    --accent-ink: #15694B;
    --warn: #B4690E;
    --warn-bg: #FEF6E7;
    --warn-border: #F2D6A2;
    --info: #0E6B8A;
    --info-bg: #E8F5FA;
    --info-border: #B3DCEB;
    --danger: #C43131;
    --danger-bg: #FCECEC;
    --danger-border: #F3BEBE;
    --shadow: 0 8px 28px rgba(20, 36, 30, 0.08);
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --canvas: #0D1512;
      --surface: #14201B;
      --subtle: #1B2B24;
      --border: #273C33;
      --ink: #EBF3EF;
      --ink-2: #A6BDB2;
      --ink-3: #6F897D;
      --accent: #2EA87B;
      --accent-hover: #3BBD8D;
      --accent-tint: rgba(46, 168, 123, 0.16);
      --accent-border: rgba(46, 168, 123, 0.36);
      --accent-ink: #5AD4A4;
      --warn: #F0B45A;
      --warn-bg: rgba(240, 180, 90, 0.16);
      --warn-border: rgba(240, 180, 90, 0.38);
      --info: #56C4E8;
      --info-bg: rgba(86, 196, 232, 0.16);
      --info-border: rgba(86, 196, 232, 0.36);
      --danger: #EB6464;
      --danger-bg: rgba(235, 100, 100, 0.16);
      --danger-border: rgba(235, 100, 100, 0.38);
      --shadow: 0 12px 34px rgba(0, 0, 0, 0.45);
    }
  }
  * { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }
  html, body {
    min-height: 100%;
    max-width: 100%;
    overflow-x: hidden;
    background: var(--canvas);
    color: var(--ink);
    font-family: "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  body {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: flex-start;
    padding: 16px 14px max(24px, env(safe-area-inset-bottom));
  }
  .shell {
    width: 100%;
    max-width: 460px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 18px;
    box-shadow: var(--shadow);
    padding: 18px 18px 18px;
  }
  .brand-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 14px;
  }
  .brand-pill {
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 5px 11px;
    border-radius: 999px;
    background: var(--accent-tint);
    border: 1px solid var(--accent-border);
    color: var(--accent-ink);
    font-size: 12px;
    font-weight: 600;
  }
  .dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--accent);
  }
  .ttl {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-variant-numeric: tabular-nums;
    font-size: 12px;
    color: var(--ink-3);
  }
  .tab-bar {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 6px;
    padding: 4px;
    border-radius: 13px;
    background: var(--subtle);
    border: 1px solid var(--border);
    margin-bottom: 16px;
  }
  .tab-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 40px;
    padding: 8px 10px;
    border: 1px solid transparent;
    border-radius: 10px;
    background: transparent;
    color: var(--ink-2);
    font-size: 13px;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
  }
  .tab-btn.active {
    background: var(--surface);
    color: var(--accent-ink);
    border-color: var(--accent-border);
    box-shadow: 0 2px 8px rgba(20, 36, 30, 0.06);
  }
  .tab-badge {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 18px;
    padding: 0 6px;
    border-radius: 999px;
    background: var(--accent);
    color: #FFFFFF;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-variant-numeric: tabular-nums;
    font-size: 11px;
    font-weight: 700;
  }
  .tab-badge.zero {
    background: var(--border);
    color: var(--ink-2);
  }
  .tab-panel { display: none; }
  .tab-panel.active { display: block; }
  h1 {
    font-size: 19px;
    font-weight: 700;
    line-height: 1.35;
    color: var(--ink);
  }
  .subtitle {
    margin-top: 7px;
    font-size: 13px;
    line-height: 1.6;
    color: var(--ink-2);
  }
  .actions {
    margin-top: 18px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .btn-primary, .btn-secondary {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 9px;
    width: 100%;
    border-radius: 13px;
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
    user-select: none;
    transition: transform 0.12s ease, opacity 0.15s ease, background-color 0.15s ease;
  }
  .btn-primary {
    min-height: 52px;
    padding: 13px 16px;
    border: none;
    background: var(--accent);
    color: #FFFFFF;
  }
  .btn-primary:active { transform: scale(0.985); }
  .btn-secondary {
    min-height: 44px;
    padding: 10px 14px;
    border: 1px solid var(--border);
    background: var(--subtle);
    color: var(--ink);
    font-size: 13.5px;
  }
  .btn-secondary:active { transform: scale(0.985); }
  .btn-disabled {
    opacity: 0.55;
    pointer-events: none;
  }
  input[type="file"] {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
    pointer-events: none;
  }
  .status-box {
    display: none;
    margin-top: 14px;
    padding: 13px;
    border-radius: 13px;
    border: 1px solid var(--border);
    background: var(--subtle);
    font-size: 13px;
    line-height: 1.55;
  }
  .status-box.visible { display: block; }
  .status-box.success {
    background: var(--accent-tint);
    border-color: var(--accent-border);
    color: var(--accent-ink);
  }
  .status-box.error {
    background: var(--danger-bg);
    border-color: var(--danger-border);
    color: var(--danger);
  }
  .status-title {
    font-weight: 700;
    font-size: 13.5px;
    margin-bottom: 3px;
  }
  .preview-wrap {
    display: none;
    margin-top: 14px;
    border-radius: 12px;
    overflow: hidden;
    border: 1px solid var(--border);
    background: var(--subtle);
  }
  .preview-wrap.visible { display: block; }
  .preview-wrap img {
    display: block;
    width: 100%;
    max-height: 250px;
    object-fit: contain;
    background: #FFFFFF;
  }
  .preview-meta {
    padding: 8px 12px;
    font-size: 12px;
    color: var(--ink-2);
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-variant-numeric: tabular-nums;
    display: flex;
    justify-content: space-between;
    gap: 8px;
  }
  /* Tab 2: FSRS Flashcard Companion Styles */
  .fsrs-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }
  .fsrs-metrics {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-variant-numeric: tabular-nums;
    font-size: 12px;
    color: var(--ink-2);
  }
  .fsrs-metrics strong { color: var(--accent-ink); font-weight: 700; }
  .btn-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 6px 10px;
    border-radius: 9px;
    border: 1px solid var(--border);
    background: var(--subtle);
    color: var(--ink);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .btn-chip:active { transform: scale(0.97); }
  .progress-track {
    width: 100%;
    height: 7px;
    border-radius: 999px;
    background: var(--subtle);
    border: 1px solid var(--border);
    overflow: hidden;
    margin-bottom: 12px;
  }
  .progress-fill {
    height: 100%;
    width: 0%;
    background: var(--accent);
    border-radius: 999px;
    transition: width 0.25s ease;
  }
  .deck-filters {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 12px;
  }
  .deck-pill {
    padding: 5px 10px;
    border-radius: 999px;
    border: 1px solid var(--border);
    background: var(--subtle);
    color: var(--ink-2);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .deck-pill.active {
    background: var(--accent-tint);
    border-color: var(--accent-border);
    color: var(--accent-ink);
  }
  .flashcard-stage {
    position: relative;
    min-height: 236px;
    border-radius: 16px;
    border: 1px solid var(--border);
    background: linear-gradient(180deg, var(--surface) 0%, var(--subtle) 100%);
    padding: 16px;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: 12px;
    transition: border-color 0.15s ease, transform 0.12s ease;
  }
  .flashcard-stage:active { transform: scale(0.992); }
  .flashcard-stage.flipped { border-color: var(--accent-border); }
  .card-meta-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .card-badges {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .card-badge {
    padding: 3px 8px;
    border-radius: 999px;
    background: var(--accent-tint);
    border: 1px solid var(--accent-border);
    color: var(--accent-ink);
    font-size: 11px;
    font-weight: 600;
  }
  .card-badge.muted {
    background: var(--surface);
    border-color: var(--border);
    color: var(--ink-2);
  }
  .speak-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 6px 10px;
    border-radius: 999px;
    border: 1px solid var(--accent-border);
    background: var(--surface);
    color: var(--accent-ink);
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
  }
  .speak-btn:active { transform: scale(0.96); }
  .card-body {
    flex: 1;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 8px;
    padding: 6px 2px;
  }
  .card-front-text {
    font-size: 24px;
    font-weight: 700;
    line-height: 1.3;
    color: var(--ink);
    word-break: break-word;
  }
  .card-phonetic {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 13px;
    color: var(--ink-2);
  }
  .card-divider {
    height: 1px;
    background: var(--border);
    margin: 4px 0;
  }
  .card-back-text {
    font-size: 16px;
    font-weight: 600;
    line-height: 1.55;
    color: var(--ink);
    word-break: break-word;
  }
  .card-extra {
    font-size: 12.5px;
    line-height: 1.55;
    color: var(--ink-2);
    padding: 8px 10px;
    border-radius: 10px;
    background: var(--surface);
    border: 1px solid var(--border);
    word-break: break-word;
  }
  .card-extra.secondary {
    background: var(--warn-bg);
    border-color: var(--warn-border);
    color: var(--warn);
  }
  .card-extra.formula {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    color: var(--ink);
  }
  .card-example-row {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
  }
  .card-tags {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }
  .card-tag {
    padding: 2px 7px;
    border-radius: 6px;
    background: var(--surface);
    border: 1px solid var(--border);
    color: var(--ink-3);
    font-size: 11px;
  }
  .flip-hint {
    text-align: center;
    font-size: 12px;
    color: var(--ink-3);
  }
  .rating-grid {
    margin-top: 12px;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 7px;
  }
  .rate-btn {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    min-height: 58px;
    padding: 8px 4px;
    border-radius: 12px;
    border: 1px solid var(--border);
    cursor: pointer;
    user-select: none;
    transition: transform 0.12s ease, opacity 0.15s ease;
  }
  .rate-btn:active { transform: scale(0.96); }
  .rate-label { font-size: 13.5px; font-weight: 700; line-height: 1.2; }
  .rate-sub {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-variant-numeric: tabular-nums;
    font-size: 10.5px;
    opacity: 0.88;
  }
  .rate-again { background: var(--danger-bg); border-color: var(--danger-border); color: var(--danger); }
  .rate-hard { background: var(--warn-bg); border-color: var(--warn-border); color: var(--warn); }
  .rate-good { background: var(--accent-tint); border-color: var(--accent-border); color: var(--accent-ink); }
  .rate-easy { background: var(--info-bg); border-color: var(--info-border); color: var(--info); }
  .sync-bar {
    margin-top: 12px;
    padding: 10px 12px;
    border-radius: 12px;
    border: 1px solid var(--border);
    background: var(--subtle);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .sync-info {
    font-size: 12px;
    line-height: 1.45;
    color: var(--ink-2);
    flex: 1;
    min-width: 150px;
  }
  .sync-info strong { color: var(--ink); }
  .sync-now-btn {
    padding: 7px 12px;
    border-radius: 9px;
    border: none;
    background: var(--accent);
    color: #FFFFFF;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
  }
  .sync-now-btn:disabled { opacity: 0.5; cursor: default; }
  .empty-card {
    text-align: center;
    padding: 28px 16px;
    border-radius: 16px;
    border: 1px solid var(--accent-border);
    background: var(--accent-tint);
    color: var(--accent-ink);
  }
  .empty-card h2 { font-size: 17px; margin-bottom: 6px; }
  .empty-card p { font-size: 13px; color: var(--ink-2); line-height: 1.55; margin-bottom: 14px; }
  /* Tab 3: Mistake Quick-Review + Today Tasks */
  .mistake-stage {
    border-radius: 16px;
    border: 1px solid var(--border);
    background: linear-gradient(180deg, var(--surface) 0%, var(--subtle) 100%);
    padding: 15px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .mistake-prompt {
    font-size: 15.5px;
    font-weight: 600;
    line-height: 1.6;
    color: var(--ink);
    word-break: break-word;
  }
  .mistake-answer-box {
    border-radius: 12px;
    border: 1px solid var(--accent-border);
    background: var(--accent-tint);
    padding: 11px 12px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .mistake-answer-label {
    font-size: 11px;
    font-weight: 700;
    color: var(--accent-ink);
    letter-spacing: 0.02em;
  }
  .mistake-answer-text {
    font-size: 14.5px;
    font-weight: 700;
    line-height: 1.5;
    color: var(--ink);
    word-break: break-word;
  }
  .mistake-explain {
    font-size: 12.5px;
    line-height: 1.6;
    color: var(--ink-2);
    padding-top: 6px;
    border-top: 1px solid var(--accent-border);
    word-break: break-word;
  }
  .tasks-card {
    margin-top: 14px;
    border-radius: 14px;
    border: 1px solid var(--border);
    background: var(--subtle);
    overflow: hidden;
  }
  .tasks-header {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 11px 13px;
    border: none;
    background: transparent;
    color: var(--ink);
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    text-align: left;
  }
  .tasks-header-left {
    display: inline-flex;
    align-items: center;
    gap: 7px;
  }
  .tasks-list {
    display: flex;
    flex-direction: column;
    gap: 7px;
    padding: 0 11px 11px;
  }
  .tasks-list.collapsed { display: none; }
  .task-item {
    width: 100%;
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 10px 11px;
    border-radius: 11px;
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--ink);
    cursor: pointer;
    text-align: left;
    transition: border-color 0.15s ease, opacity 0.15s ease;
  }
  .task-item.done {
    border-color: var(--accent-border);
    background: var(--accent-tint);
    opacity: 0.85;
  }
  .task-check {
    width: 19px;
    height: 19px;
    margin-top: 1px;
    border-radius: 6px;
    border: 1.5px solid var(--border);
    background: var(--surface);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    color: #FFFFFF;
  }
  .task-item.done .task-check {
    border-color: var(--accent);
    background: var(--accent);
  }
  .task-body { flex: 1; min-width: 0; }
  .task-title {
    font-size: 13px;
    font-weight: 600;
    line-height: 1.45;
    word-break: break-word;
  }
  .task-item.done .task-title {
    text-decoration: line-through;
    color: var(--ink-2);
  }
  .task-meta {
    margin-top: 3px;
    font-size: 11px;
    color: var(--ink-3);
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-variant-numeric: tabular-nums;
  }
  /* Tab 4: Nighttime Ear-Training Audio Player */
  .audio-hero {
    border-radius: 16px;
    border: 1px solid var(--accent-border);
    background: linear-gradient(180deg, var(--surface) 0%, var(--subtle) 100%);
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .audio-title {
    font-size: 20px;
    font-weight: 700;
    line-height: 1.35;
    color: var(--ink);
    word-break: break-word;
  }
  .audio-speak-text {
    font-size: 13.5px;
    line-height: 1.6;
    color: var(--ink-2);
    word-break: break-word;
  }
  .audio-translation {
    font-size: 13px;
    line-height: 1.55;
    color: var(--accent-ink);
    padding: 9px 11px;
    border-radius: 10px;
    border: 1px solid var(--accent-border);
    background: var(--accent-tint);
    word-break: break-word;
  }
  .audio-controls {
    display: grid;
    grid-template-columns: 1fr 1.6fr 1fr;
    gap: 8px;
    margin-top: 12px;
  }
  .audio-btn-main {
    min-height: 48px;
    border-radius: 13px;
    border: none;
    background: var(--accent);
    color: #FFFFFF;
    font-size: 14px;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    cursor: pointer;
  }
  .audio-btn-main:active { transform: scale(0.98); }
  .audio-btn-sub {
    min-height: 48px;
    border-radius: 13px;
    border: 1px solid var(--border);
    background: var(--subtle);
    color: var(--ink);
    font-size: 13px;
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 5px;
    cursor: pointer;
  }
  .audio-btn-sub:active { transform: scale(0.98); }
  .audio-btn-main:disabled, .audio-btn-sub:disabled { opacity: 0.45; cursor: default; }
  .audio-settings-card {
    margin-top: 12px;
    padding: 11px 12px;
    border-radius: 13px;
    border: 1px solid var(--border);
    background: var(--subtle);
    display: flex;
    flex-direction: column;
    gap: 9px;
  }
  .audio-setting-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .audio-setting-label {
    font-size: 12px;
    font-weight: 600;
    color: var(--ink-2);
  }
  .audio-pill-group {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    flex-wrap: wrap;
  }
  .audio-playlist {
    margin-top: 12px;
    max-height: 180px;
    overflow-y: auto;
    border-radius: 12px;
    border: 1px solid var(--border);
    background: var(--subtle);
    padding: 6px;
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .audio-track {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 9px;
    border: 1px solid transparent;
    background: var(--surface);
    color: var(--ink);
    font-size: 12.5px;
    cursor: pointer;
    text-align: left;
  }
  .audio-track.active {
    border-color: var(--accent-border);
    background: var(--accent-tint);
    color: var(--accent-ink);
    font-weight: 700;
  }
  .audio-track-title {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .audio-track-course {
    font-size: 11px;
    color: var(--ink-3);
    flex-shrink: 0;
  }
  .privacy-note {
    margin-top: 16px;
    padding-top: 13px;
    border-top: 1px solid var(--border);
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 11.5px;
    line-height: 1.5;
    color: var(--ink-3);
  }
  .icon { width: 17px; height: 17px; flex-shrink: 0; }
  .icon-sm { width: 15px; height: 15px; flex-shrink: 0; }
</style>
</head>
<body>
  <main class="shell">
    <div class="brand-row">
      <span class="brand-pill"><span class="dot"></span>青禾学律 · 局域网全能伴侣</span>
      <span id="ttlLabel" class="ttl">有效期内</span>
    </div>

    <div class="tab-bar" role="tablist" aria-label="手机伴侣四合一功能切换">
      <button id="tabBtnSnap" type="button" class="tab-btn" role="tab" aria-selected="true" data-tab="snap">
        <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
          <circle cx="12" cy="13" r="4"/>
        </svg>
        <span>拍照传图</span>
      </button>
      <button id="tabBtnFsrs" type="button" class="tab-btn" role="tab" aria-selected="false" data-tab="fsrs">
        <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <rect x="2" y="5" width="16" height="14" rx="2"/>
          <path d="M22 9v8a2 2 0 0 1-2 2H8"/>
        </svg>
        <span>FSRS 闪卡</span>
        <span id="fsrsTabBadge" class="tab-badge zero">0</span>
      </button>
      <button id="tabBtnMistakes" type="button" class="tab-btn" role="tab" aria-selected="false" data-tab="mistakes">
        <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M9 11l3 3L22 4"/>
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
        </svg>
        <span>错题快刷</span>
        <span id="mistakesTabBadge" class="tab-badge zero">0</span>
      </button>
      <button id="tabBtnAudio" type="button" class="tab-btn" role="tab" aria-selected="false" data-tab="audio">
        <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 18v-6a9 9 0 0 1 18 0v6"/>
          <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>
        </svg>
        <span>磨耳朵听背</span>
        <span id="audioTabBadge" class="tab-badge zero">0</span>
      </button>
    </div>

    <!-- Tab 1: Photo Snap (Preserved 100%) -->
    <section id="panelSnap" class="tab-panel" role="tabpanel" aria-labelledby="tabBtnSnap">
      <h1>${escapeHtml(heading)}</h1>
      <p class="subtitle">${escapeHtml(subtitle)}</p>

      <div class="actions">
        <label id="cameraBtn" class="btn-primary" for="cameraInput">
          <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
            <circle cx="12" cy="13" r="4"/>
          </svg>
          <span id="cameraBtnText">${escapeHtml(primaryBtnLabel)}</span>
        </label>
        <input id="cameraInput" type="file" accept="image/*" capture="environment" />

        <label id="galleryBtn" class="btn-secondary" for="galleryInput">
          <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="2" ry="2"/>
            <circle cx="8.5" cy="8.5" r="1.5"/>
            <polyline points="21 15 16 10 5 21"/>
          </svg>
          <span>从手机相册选取已有照片</span>
        </label>
        <input id="galleryInput" type="file" accept="image/jpeg,image/png,image/webp,image/*" />
      </div>

      <div id="statusBox" class="status-box" role="status" aria-live="polite">
        <div id="statusTitle" class="status-title"></div>
        <div id="statusDetail"></div>
      </div>

      <div id="previewWrap" class="preview-wrap">
        <img id="previewImg" alt="已拍摄预览" />
        <div class="preview-meta">
          <span id="previewName">-</span>
          <span id="previewSize">-</span>
        </div>
      </div>
    </section>

    <!-- Tab 2: Mobile FSRS Flashcards Companion -->
    <section id="panelFsrs" class="tab-panel" role="tabpanel" aria-labelledby="tabBtnFsrs">
      <div class="fsrs-top">
        <div id="fsrsMetrics" class="fsrs-metrics">正在拉取今日到期闪卡...</div>
        <button id="fsrsRefreshBtn" type="button" class="btn-chip">刷新队列</button>
      </div>

      <div class="progress-track" aria-hidden="true">
        <div id="fsrsProgressFill" class="progress-fill"></div>
      </div>

      <div id="fsrsDeckFilters" class="deck-filters"></div>

      <div id="fsrsStageRoot"></div>

      <div id="fsrsActionArea"></div>

      <div class="sync-bar">
        <div id="fsrsSyncInfo" class="sync-info">等待开始刷卡，评分后将自动同步回电脑端。</div>
        <button id="fsrsSyncNowBtn" type="button" class="sync-now-btn" disabled>一键同步回电脑</button>
      </div>

      <div id="fsrsStatusBox" class="status-box" role="status" aria-live="polite">
        <div id="fsrsStatusTitle" class="status-title"></div>
        <div id="fsrsStatusDetail"></div>
      </div>
    </section>

    <!-- Tab 3: Mistake Quick-Review + Today Tasks Bidirectional Sync -->
    <section id="panelMistakes" class="tab-panel" role="tabpanel" aria-labelledby="tabBtnMistakes">
      <div class="fsrs-top">
        <div id="companionMetrics" class="fsrs-metrics">正在拉取错题与今日任务...</div>
        <button id="companionRefreshBtn" type="button" class="btn-chip">刷新队列</button>
      </div>

      <div id="mistakeStageRoot"></div>
      <div id="mistakeActionArea"></div>

      <div class="tasks-card">
        <button id="tasksToggleBtn" type="button" class="tasks-header" aria-expanded="true">
          <span class="tasks-header-left">
            <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <line x1="8" y1="6" x2="21" y2="6"/>
              <line x1="8" y1="12" x2="21" y2="12"/>
              <line x1="8" y1="18" x2="21" y2="18"/>
              <line x1="3" y1="6" x2="3.01" y2="6"/>
              <line x1="3" y1="12" x2="3.01" y2="12"/>
              <line x1="3" y1="18" x2="3.01" y2="18"/>
            </svg>
            <span>今日任务快勾</span>
          </span>
          <span id="tasksProgressBadge" class="card-badge muted">0/0</span>
        </button>
        <div id="tasksListRoot" class="tasks-list"></div>
      </div>

      <div class="sync-bar">
        <div id="companionSyncInfo" class="sync-info">错题复习与任务勾选将自动双向同步回电脑端。</div>
        <button id="companionSyncNowBtn" type="button" class="sync-now-btn" disabled>一键同步回电脑</button>
      </div>

      <div id="companionStatusBox" class="status-box" role="status" aria-live="polite">
        <div id="companionStatusTitle" class="status-title"></div>
        <div id="companionStatusDetail"></div>
      </div>
    </section>

    <!-- Tab 4: Nighttime Ear-Training Audio Player -->
    <section id="panelAudio" class="tab-panel" role="tabpanel" aria-labelledby="tabBtnAudio">
      <div class="fsrs-top">
        <div id="audioMetrics" class="fsrs-metrics">正在加载夜间磨耳朵听背词条...</div>
        <button id="audioRefreshBtn" type="button" class="btn-chip">刷新词条</button>
      </div>

      <div id="audioUnsupportedBox" class="status-box error" role="alert">
        <div class="status-title">当前浏览器暂不支持 Web Speech 语音合成</div>
        <div>您仍可在下方浏览今日听背词条与译文；建议在 iOS Safari、Android Chrome 或 Edge 中开启夜间磨耳朵朗读。</div>
      </div>

      <div id="audioStageRoot"></div>

      <div class="audio-controls">
        <button id="audioPrevBtn" type="button" class="audio-btn-sub" aria-label="上一条">
          <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="19 20 9 12 19 4 19 20"/>
            <line x1="5" y1="19" x2="5" y2="5"/>
          </svg>
          <span>上一条</span>
        </button>
        <button id="audioPlayPauseBtn" type="button" class="audio-btn-main" aria-label="播放或暂停">
          <svg id="audioPlayIcon" class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="5 3 19 12 5 21 5 3"/>
          </svg>
          <span id="audioPlayPauseText">开始听背</span>
        </button>
        <button id="audioNextBtn" type="button" class="audio-btn-sub" aria-label="下一条">
          <span>下一条</span>
          <svg class="icon-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polygon points="5 4 15 12 5 20 5 4"/>
            <line x1="19" y1="5" x2="19" y2="19"/>
          </svg>
        </button>
      </div>

      <div class="audio-settings-card">
        <div class="audio-setting-row">
          <span class="audio-setting-label">播报语速</span>
          <div id="audioSpeedGroup" class="audio-pill-group">
            <button type="button" class="deck-pill" data-rate="0.85">0.85×</button>
            <button type="button" class="deck-pill active" data-rate="1">1.0×</button>
            <button type="button" class="deck-pill" data-rate="1.25">1.25×</button>
          </div>
        </div>
        <div class="audio-setting-row">
          <span class="audio-setting-label">睡眠定时 <span id="audioSleepBadge" class="ttl"></span></span>
          <div id="audioSleepGroup" class="audio-pill-group">
            <button type="button" class="deck-pill" data-sleep="15">15m</button>
            <button type="button" class="deck-pill" data-sleep="30">30m</button>
            <button type="button" class="deck-pill active" data-sleep="0">关</button>
          </div>
        </div>
        <div class="audio-setting-row">
          <span class="audio-setting-label">播放模式</span>
          <button id="audioLoopToggleBtn" type="button" class="deck-pill active">列表循环：开</button>
        </div>
      </div>

      <div id="audioPlaylistRoot" class="audio-playlist"></div>

      <div id="audioStatusBox" class="status-box" role="status" aria-live="polite">
        <div id="audioStatusTitle" class="status-title"></div>
        <div id="audioStatusDetail"></div>
      </div>
    </section>

    <div class="privacy-note">
      <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
        <polyline points="9 12 11 14 15 10"/>
      </svg>
      <span>纯局域网本地直连 · 拍照、闪卡、错题、任务与听背均不经第三方云端 · 关窗立即销毁临时端口</span>
    </div>
  </main>

<script>
(function () {
  var TOKEN = ${safeTokenJson};
  var EXPIRES_AT = Date.parse(${safeExpiresJson});
  var DEFAULT_TAB = ${safeDefaultTabJson};
  var MAX_DIM = 1600;
  var JPEG_QUALITY = 0.88;
  var QUEUE_STORAGE_KEY = 'qh_lan_fsrs_queue_v1';
  var COMPANION_QUEUE_STORAGE_KEY = 'qh_lan_companion_queue_v1';

  var ttlLabel = document.getElementById('ttlLabel');
  var tabBtnSnap = document.getElementById('tabBtnSnap');
  var tabBtnFsrs = document.getElementById('tabBtnFsrs');
  var tabBtnMistakes = document.getElementById('tabBtnMistakes');
  var tabBtnAudio = document.getElementById('tabBtnAudio');
  var panelSnap = document.getElementById('panelSnap');
  var panelFsrs = document.getElementById('panelFsrs');
  var panelMistakes = document.getElementById('panelMistakes');
  var panelAudio = document.getElementById('panelAudio');
  var fsrsTabBadge = document.getElementById('fsrsTabBadge');
  var mistakesTabBadge = document.getElementById('mistakesTabBadge');
  var audioTabBadge = document.getElementById('audioTabBadge');

  // Tab 1 refs
  var cameraInput = document.getElementById('cameraInput');
  var galleryInput = document.getElementById('galleryInput');
  var cameraBtn = document.getElementById('cameraBtn');
  var galleryBtn = document.getElementById('galleryBtn');
  var cameraBtnText = document.getElementById('cameraBtnText');
  var statusBox = document.getElementById('statusBox');
  var statusTitle = document.getElementById('statusTitle');
  var statusDetail = document.getElementById('statusDetail');
  var previewWrap = document.getElementById('previewWrap');
  var previewImg = document.getElementById('previewImg');
  var previewName = document.getElementById('previewName');
  var previewSize = document.getElementById('previewSize');
  var previewObjectUrl = null;

  // Tab 2 refs
  var fsrsMetrics = document.getElementById('fsrsMetrics');
  var fsrsRefreshBtn = document.getElementById('fsrsRefreshBtn');
  var fsrsProgressFill = document.getElementById('fsrsProgressFill');
  var fsrsDeckFilters = document.getElementById('fsrsDeckFilters');
  var fsrsStageRoot = document.getElementById('fsrsStageRoot');
  var fsrsActionArea = document.getElementById('fsrsActionArea');
  var fsrsSyncInfo = document.getElementById('fsrsSyncInfo');
  var fsrsSyncNowBtn = document.getElementById('fsrsSyncNowBtn');
  var fsrsStatusBox = document.getElementById('fsrsStatusBox');
  var fsrsStatusTitle = document.getElementById('fsrsStatusTitle');
  var fsrsStatusDetail = document.getElementById('fsrsStatusDetail');

  // Tab 3 refs
  var companionMetrics = document.getElementById('companionMetrics');
  var companionRefreshBtn = document.getElementById('companionRefreshBtn');
  var mistakeStageRoot = document.getElementById('mistakeStageRoot');
  var mistakeActionArea = document.getElementById('mistakeActionArea');
  var tasksToggleBtn = document.getElementById('tasksToggleBtn');
  var tasksProgressBadge = document.getElementById('tasksProgressBadge');
  var tasksListRoot = document.getElementById('tasksListRoot');
  var companionSyncInfo = document.getElementById('companionSyncInfo');
  var companionSyncNowBtn = document.getElementById('companionSyncNowBtn');
  var companionStatusBox = document.getElementById('companionStatusBox');
  var companionStatusTitle = document.getElementById('companionStatusTitle');
  var companionStatusDetail = document.getElementById('companionStatusDetail');

  // Tab 4 refs
  var audioMetrics = document.getElementById('audioMetrics');
  var audioRefreshBtn = document.getElementById('audioRefreshBtn');
  var audioUnsupportedBox = document.getElementById('audioUnsupportedBox');
  var audioStageRoot = document.getElementById('audioStageRoot');
  var audioPrevBtn = document.getElementById('audioPrevBtn');
  var audioPlayPauseBtn = document.getElementById('audioPlayPauseBtn');
  var audioPlayPauseText = document.getElementById('audioPlayPauseText');
  var audioNextBtn = document.getElementById('audioNextBtn');
  var audioSpeedGroup = document.getElementById('audioSpeedGroup');
  var audioSleepGroup = document.getElementById('audioSleepGroup');
  var audioSleepBadge = document.getElementById('audioSleepBadge');
  var audioLoopToggleBtn = document.getElementById('audioLoopToggleBtn');
  var audioPlaylistRoot = document.getElementById('audioPlaylistRoot');
  var audioStatusBox = document.getElementById('audioStatusBox');
  var audioStatusTitle = document.getElementById('audioStatusTitle');
  var audioStatusDetail = document.getElementById('audioStatusDetail');

  var sessionExpired = false;
  var VALID_TABS = { snap: true, fsrs: true, mistakes: true, audio: true };
  var activeTab = VALID_TABS[DEFAULT_TAB] ? DEFAULT_TAB : 'snap';

  function switchTab(nextTab) {
    activeTab = VALID_TABS[nextTab] ? nextTab : 'snap';
    var pairs = [
      ['snap', tabBtnSnap, panelSnap],
      ['fsrs', tabBtnFsrs, panelFsrs],
      ['mistakes', tabBtnMistakes, panelMistakes],
      ['audio', tabBtnAudio, panelAudio]
    ];
    for (var i = 0; i < pairs.length; i += 1) {
      var isCurrent = activeTab === pairs[i][0];
      pairs[i][1].classList.toggle('active', isCurrent);
      pairs[i][1].setAttribute('aria-selected', String(isCurrent));
      pairs[i][2].classList.toggle('active', isCurrent);
    }
    if (activeTab === 'fsrs' && !fsrsLoadedOnce) {
      fetchDueCards(false);
    }
    if ((activeTab === 'mistakes' || activeTab === 'audio') && !companionLoadedOnce) {
      fetchCompanionSnapshot(false);
    }
  }

  tabBtnSnap.addEventListener('click', function () { switchTab('snap'); });
  tabBtnFsrs.addEventListener('click', function () { switchTab('fsrs'); });
  tabBtnMistakes.addEventListener('click', function () { switchTab('mistakes'); });
  tabBtnAudio.addEventListener('click', function () { switchTab('audio'); });

  function setBusy(busy) {
    cameraBtn.classList.toggle('btn-disabled', busy);
    galleryBtn.classList.toggle('btn-disabled', busy);
    cameraInput.disabled = busy;
    galleryInput.disabled = busy;
  }

  function showStatus(kind, title, detail) {
    statusBox.className = 'status-box visible' + (kind ? ' ' + kind : '');
    statusTitle.textContent = title;
    statusDetail.textContent = detail;
  }

  function showFsrsStatus(kind, title, detail) {
    if (!title && !detail) {
      fsrsStatusBox.className = 'status-box';
      return;
    }
    fsrsStatusBox.className = 'status-box visible' + (kind ? ' ' + kind : '');
    fsrsStatusTitle.textContent = title;
    fsrsStatusDetail.textContent = detail;
  }

  function showCompanionStatus(kind, title, detail) {
    if (!title && !detail) {
      companionStatusBox.className = 'status-box';
      return;
    }
    companionStatusBox.className = 'status-box visible' + (kind ? ' ' + kind : '');
    companionStatusTitle.textContent = title;
    companionStatusDetail.textContent = detail;
  }

  function showAudioStatus(kind, title, detail) {
    if (!title && !detail) {
      audioStatusBox.className = 'status-box';
      return;
    }
    audioStatusBox.className = 'status-box visible' + (kind ? ' ' + kind : '');
    audioStatusTitle.textContent = title;
    audioStatusDetail.textContent = detail;
  }

  function updateCountdown() {
    if (Number.isFinite(EXPIRES_AT)) {
      var remSec = Math.max(0, Math.floor((EXPIRES_AT - Date.now()) / 1000));
      var mm = String(Math.floor(remSec / 60)).padStart(2, '0');
      var ss = String(remSec % 60).padStart(2, '0');
      ttlLabel.textContent = remSec > 0 ? '剩余 ' + mm + ':' + ss : '会话已过期';
      if (remSec === 0 && !sessionExpired) {
        sessionExpired = true;
        setBusy(true);
        showStatus('error', '临时传图通道已过期', '请在电脑端青禾学律中重新生成新的扫码二维码。');
        showFsrsStatus('error', '局域网同步会话已过期', '未同步的本地队列已保存在手机浏览器中，重新扫码后可继续同步。');
        showCompanionStatus('error', '局域网同步会话已过期', '错题复习与任务勾选举已暂存至本地浏览器，重新扫码后可一键回传。');
      }
    }
    updateSleepTimerTick();
  }
  updateCountdown();
  setInterval(updateCountdown, 1000);

  // ---------------- Tab 1: Photo Snap ----------------
  function compressToJpegBlob(file) {
    return new Promise(function (resolve) {
      var finishRaw = function () { resolve({ blob: file, mime: file.type || 'image/jpeg', name: file.name || 'snap.jpg' }); };
      try {
        var drawToCanvas = function (source, width, height) {
          var scale = Math.min(1, MAX_DIM / Math.max(width || 1, height || 1));
          var targetW = Math.max(1, Math.round(width * scale));
          var targetH = Math.max(1, Math.round(height * scale));
          var canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          var ctx = canvas.getContext('2d');
          if (!ctx) { finishRaw(); return; }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(source, 0, 0, targetW, targetH);
          canvas.toBlob(function (blob) {
            if (blob && blob.size > 0) {
              var baseName = (file.name || 'lan-snap').replace(/\\.[^.]+$/, '');
              resolve({ blob: blob, mime: 'image/jpeg', name: baseName + '.jpg' });
            } else {
              finishRaw();
            }
          }, 'image/jpeg', JPEG_QUALITY);
        };

        if (typeof createImageBitmap === 'function') {
          createImageBitmap(file, { imageOrientation: 'from-image' }).then(function (bmp) {
            try {
              drawToCanvas(bmp, bmp.width, bmp.height);
            } finally {
              if (bmp && typeof bmp.close === 'function') bmp.close();
            }
          }).catch(function () {
            var reader = new FileReader();
            reader.onload = function () {
              var img = new Image();
              img.onload = function () { drawToCanvas(img, img.naturalWidth || img.width, img.naturalHeight || img.height); };
              img.onerror = finishRaw;
              img.src = String(reader.result || '');
            };
            reader.onerror = finishRaw;
            reader.readAsDataURL(file);
          });
        } else {
          var reader = new FileReader();
          reader.onload = function () {
            var img = new Image();
            img.onload = function () { drawToCanvas(img, img.naturalWidth || img.width, img.naturalHeight || img.height); };
            img.onerror = finishRaw;
            img.src = String(reader.result || '');
          };
          reader.onerror = finishRaw;
          reader.readAsDataURL(file);
        }
      } catch (_err) {
        finishRaw();
      }
    });
  }

  function handleFileSelected(file) {
    if (!file) return;
    var startedAt = Date.now();
    setBusy(true);
    showStatus('', '正在优化清晰度并局域网回传...', '自动压缩至 1600px 以内高清 JPEG，预计耗时不足 1 秒。');

    compressToJpegBlob(file).then(function (prepared) {
      if (prepared.blob.size > 10 * 1024 * 1024) {
        throw new Error('图片体积超过 10 MB 上限，请重新拍摄或裁剪后再试。');
      }
      if (previewObjectUrl) URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = URL.createObjectURL(prepared.blob);
      previewImg.src = previewObjectUrl;
      previewName.textContent = prepared.name;
      previewSize.textContent = Math.max(1, Math.round(prepared.blob.size / 1024)) + ' KB';
      previewWrap.classList.add('visible');

      return fetch('/upload?t=' + encodeURIComponent(TOKEN), {
        method: 'POST',
        headers: {
          'Content-Type': prepared.mime || 'image/jpeg',
          'X-File-Name': encodeURIComponent(prepared.name || 'lan-snap.jpg')
        },
        body: prepared.blob
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (data) {
          if (!res.ok || !data.ok) {
            throw new Error(data.error || ('传输失败（HTTP ' + res.status + '）'));
          }
          var elapsedMs = Math.max(1, Date.now() - startedAt);
          var kb = Math.max(1, Math.round((data.sizeBytes || prepared.blob.size) / 1024));
          showStatus(
            'success',
            '已成功传回电脑端青禾学律',
            '耗时 ' + elapsedMs + ' ms · ' + kb + ' KB · 可直接回到电脑端查看，或点击上方按钮重拍覆盖。'
          );
          cameraBtnText.textContent = '重新拍摄并替换照片';
        });
      });
    }).catch(function (err) {
      var msg = (err && err.message) ? err.message : '局域网连接中断，请确认手机与电脑仍在同一 Wi-Fi 下。';
      showStatus('error', '传图未成功', msg);
    }).finally(function () {
      setBusy(false);
      cameraInput.value = '';
      galleryInput.value = '';
    });
  }

  cameraInput.addEventListener('change', function () {
    handleFileSelected(cameraInput.files && cameraInput.files[0]);
  });
  galleryInput.addEventListener('change', function () {
    handleFileSelected(galleryInput.files && galleryInput.files[0]);
  });

  // ---------------- Tab 2: FSRS Flashcards Companion ----------------
  var fsrsLoadedOnce = false;
  var fsrsCards = [];
  var fsrsInitialCount = 0;
  var fsrsReviewedToday = 0;
  var fsrsDailyGoal = 30;
  var fsrsSelectedDeck = 'all';
  var fsrsFlipped = false;
  var fsrsSessionSyncedCount = 0;
  var fsrsIsSyncing = false;
  var fsrsAutoSyncTimer = null;
  var fsrsPendingQueue = loadPendingQueue();

  var DECK_LABELS = {
    all: '全部',
    english_vocab: '英语一',
    math_formula: '数二公式',
    bio_term: '南大生物',
    custom: '自建卡'
  };

  var STATE_LABELS = {
    new: '新卡',
    learning: '初学',
    review: '到期复习',
    relearning: '重学巩固'
  };

  function loadPendingQueue() {
    try {
      var raw = window.localStorage && window.localStorage.getItem(QUEUE_STORAGE_KEY);
      if (!raw) return [];
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(function (item) {
        return item && typeof item.reviewId === 'string' && typeof item.cardId === 'string' && typeof item.rating === 'string' && typeof item.reviewedAt === 'string';
      }).slice(0, 200);
    } catch (_err) {
      return [];
    }
  }

  function savePendingQueue() {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(QUEUE_STORAGE_KEY, JSON.stringify(fsrsPendingQueue.slice(0, 200)));
      }
    } catch (_err) {
      // Ignore Safari private-mode storage errors
    }
  }

  function makeReviewId() {
    return 'lanrev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  }

  function stripLatexWrappers(text) {
    return String(text || '').replace(/\\$\\$([\\s\\S]*?)\\$\\$/g, '$1').replace(/\\$([^$]+)\\$/g, '$1').trim();
  }

  function speakText(rawText) {
    var clean = stripLatexWrappers(rawText);
    if (!clean) return;
    if (typeof window.speechSynthesis === 'undefined' || typeof window.SpeechSynthesisUtterance === 'undefined') {
      showFsrsStatus('error', '当前浏览器不支持语音朗读', '可改用 iOS Safari 或 Android Chrome 开启 Web Speech API 发音。');
      return;
    }
    try {
      window.speechSynthesis.cancel();
      var utter = new window.SpeechSynthesisUtterance(clean);
      var asciiLetters = (clean.match(/[A-Za-z]/g) || []).length;
      utter.lang = asciiLetters >= Math.max(3, clean.length * 0.45) ? 'en-US' : 'zh-CN';
      utter.rate = utter.lang === 'en-US' ? 0.94 : 1.0;
      window.speechSynthesis.speak(utter);
    } catch (_err) {
      showFsrsStatus('error', '语音播放暂不可用', '请检查手机静音开关或浏览器语音权限。');
    }
  }

  function getFilteredCards() {
    if (fsrsSelectedDeck === 'all') return fsrsCards;
    return fsrsCards.filter(function (c) { return c.deck === fsrsSelectedDeck; });
  }

  function updateTabBadge() {
    var count = fsrsCards.length;
    fsrsTabBadge.textContent = String(count);
    fsrsTabBadge.classList.toggle('zero', count === 0);
  }

  function updateSyncBarUi() {
    var pending = fsrsPendingQueue.length;
    fsrsSyncNowBtn.disabled = fsrsIsSyncing || pending === 0 || sessionExpired;
    if (fsrsIsSyncing) {
      fsrsSyncNowBtn.textContent = '同步中...';
      fsrsSyncInfo.textContent = '正在将 ' + pending + ' 条 FSRS 复习记录回传至电脑...';
    } else if (pending > 0) {
      fsrsSyncNowBtn.textContent = '一键同步 (' + pending + ')';
      fsrsSyncInfo.textContent = '本地暂存 ' + pending + ' 条待同步 · 本次已成功回传 ' + fsrsSessionSyncedCount + ' 条';
    } else if (fsrsSessionSyncedCount > 0) {
      fsrsSyncNowBtn.textContent = '已全部同步';
      fsrsSyncInfo.textContent = '双向闭合完成 · 本次已同步 ' + fsrsSessionSyncedCount + ' 条至电脑 FSRS 曲线';
    } else {
      fsrsSyncNowBtn.textContent = '一键同步回电脑';
      fsrsSyncInfo.textContent = '等待开始刷卡，评分后将自动同步回电脑端。';
    }
  }

  function renderDeckFilters() {
    fsrsDeckFilters.textContent = '';
    var counts = { all: fsrsCards.length, english_vocab: 0, math_formula: 0, bio_term: 0, custom: 0 };
    for (var i = 0; i < fsrsCards.length; i += 1) {
      var d = fsrsCards[i].deck;
      if (Object.prototype.hasOwnProperty.call(counts, d)) counts[d] += 1;
    }
    var keys = ['all', 'english_vocab', 'math_formula', 'bio_term', 'custom'];
    for (var k = 0; k < keys.length; k += 1) {
      var key = keys[k];
      if (key !== 'all' && counts[key] === 0 && fsrsSelectedDeck !== key) continue;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'deck-pill' + (fsrsSelectedDeck === key ? ' active' : '');
      btn.textContent = DECK_LABELS[key] + ' (' + counts[key] + ')';
      btn.setAttribute('data-deck', key);
      btn.addEventListener('click', (function (targetDeck) {
        return function () {
          fsrsSelectedDeck = targetDeck;
          fsrsFlipped = false;
          renderFsrsView();
        };
      })(key));
      fsrsDeckFilters.appendChild(btn);
    }
  }

  function renderFsrsView() {
    updateTabBadge();
    renderDeckFilters();
    updateSyncBarUi();

    var filtered = getFilteredCards();
    var doneInSession = Math.max(0, fsrsInitialCount - fsrsCards.length);
    var denom = Math.max(1, fsrsInitialCount);
    var pct = fsrsInitialCount === 0 ? 100 : Math.min(100, Math.round((doneInSession / denom) * 100));
    fsrsProgressFill.style.width = pct + '%';

    fsrsMetrics.textContent = '';
    var seg1 = document.createTextNode('剩余 ');
    var strongRem = document.createElement('strong');
    strongRem.textContent = String(filtered.length);
    var seg2 = document.createTextNode(' 张 · 今日已刷 ');
    var strongRev = document.createElement('strong');
    strongRev.textContent = String(fsrsReviewedToday) + '/' + String(fsrsDailyGoal);
    fsrsMetrics.appendChild(seg1);
    fsrsMetrics.appendChild(strongRem);
    fsrsMetrics.appendChild(seg2);
    fsrsMetrics.appendChild(strongRev);

    fsrsStageRoot.textContent = '';
    fsrsActionArea.textContent = '';

    if (filtered.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty-card';
      var h2 = document.createElement('h2');
      h2.textContent = fsrsCards.length === 0 ? '今日到期闪卡已全部刷完！' : '当前分卡组已刷完';
      var p = document.createElement('p');
      p.textContent = fsrsCards.length === 0
        ? '本次已在手机端同步 ' + fsrsSessionSyncedCount + ' 条复习记录，电脑端 FSRS 记忆曲线与今日打卡已实时更新。'
        : '其他学科卡组还有 ' + fsrsCards.length + ' 张到期卡，可切换「全部」继续刷卡。';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-secondary';
      btn.textContent = fsrsCards.length === 0 ? '重新从电脑拉取到期卡' : '查看全部剩余到期卡';
      btn.addEventListener('click', function () {
        if (fsrsCards.length === 0) {
          fetchDueCards(true);
        } else {
          fsrsSelectedDeck = 'all';
          fsrsFlipped = false;
          renderFsrsView();
        }
      });
      empty.appendChild(h2);
      empty.appendChild(p);
      empty.appendChild(btn);
      fsrsStageRoot.appendChild(empty);
      return;
    }

    var card = filtered[0];
    var stage = document.createElement('div');
    stage.className = 'flashcard-stage' + (fsrsFlipped ? ' flipped' : '');
    stage.setAttribute('role', 'button');
    stage.setAttribute('tabindex', '0');
    stage.setAttribute('aria-label', fsrsFlipped ? '点击翻回正面' : '点击翻转查看答案');

    var toggleFlip = function () {
      fsrsFlipped = !fsrsFlipped;
      renderFsrsView();
    };
    stage.addEventListener('click', toggleFlip);
    stage.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        toggleFlip();
      }
    });

    var metaRow = document.createElement('div');
    metaRow.className = 'card-meta-row';
    var badges = document.createElement('div');
    badges.className = 'card-badges';
    var deckBadge = document.createElement('span');
    deckBadge.className = 'card-badge';
    deckBadge.textContent = DECK_LABELS[card.deck] || '闪卡';
    var stateBadge = document.createElement('span');
    stateBadge.className = 'card-badge muted';
    stateBadge.textContent = STATE_LABELS[card.state] || '复习';
    badges.appendChild(deckBadge);
    badges.appendChild(stateBadge);

    var speakBtn = document.createElement('button');
    speakBtn.type = 'button';
    speakBtn.className = 'speak-btn';
    speakBtn.textContent = '朗读发音';
    speakBtn.addEventListener('click', function (ev) {
      ev.stopPropagation();
      speakText(card.front);
    });

    metaRow.appendChild(badges);
    metaRow.appendChild(speakBtn);
    stage.appendChild(metaRow);

    var body = document.createElement('div');
    body.className = 'card-body';

    var frontEl = document.createElement('div');
    frontEl.className = 'card-front-text';
    frontEl.textContent = stripLatexWrappers(card.front);
    body.appendChild(frontEl);

    if (card.phonetic || card.pos) {
      var phonEl = document.createElement('div');
      phonEl.className = 'card-phonetic';
      phonEl.textContent = [card.pos || '', card.phonetic || ''].filter(Boolean).join('  ');
      body.appendChild(phonEl);
    }

    if (fsrsFlipped) {
      var divider = document.createElement('div');
      divider.className = 'card-divider';
      body.appendChild(divider);

      var backEl = document.createElement('div');
      backEl.className = 'card-back-text';
      backEl.textContent = stripLatexWrappers(card.back);
      body.appendChild(backEl);

      if (card.secondaryMeaning) {
        var secEl = document.createElement('div');
        secEl.className = 'card-extra secondary';
        secEl.textContent = '熟词僻义：' + card.secondaryMeaning;
        body.appendChild(secEl);
      }

      if (card.latex) {
        var latexEl = document.createElement('div');
        latexEl.className = 'card-extra formula';
        latexEl.textContent = '公式：' + stripLatexWrappers(card.latex);
        body.appendChild(latexEl);
      }

      if (card.mnemonic) {
        var mnEl = document.createElement('div');
        mnEl.className = 'card-extra';
        mnEl.textContent = '助记：' + card.mnemonic;
        body.appendChild(mnEl);
      }

      if (card.example) {
        var exEl = document.createElement('div');
        exEl.className = 'card-extra';
        var exRow = document.createElement('div');
        exRow.className = 'card-example-row';
        var exText = document.createElement('div');
        exText.textContent = card.example + (card.exampleZh ? '\\n' + card.exampleZh : '');
        exText.style.whiteSpace = 'pre-line';
        exRow.appendChild(exText);
        var exSpeak = document.createElement('button');
        exSpeak.type = 'button';
        exSpeak.className = 'btn-chip';
        exSpeak.textContent = '读例句';
        exSpeak.addEventListener('click', function (ev) {
          ev.stopPropagation();
          speakText(card.example);
        });
        exRow.appendChild(exSpeak);
        exEl.appendChild(exRow);
        body.appendChild(exEl);
      }
    }

    if (Array.isArray(card.tags) && card.tags.length > 0) {
      var tagWrap = document.createElement('div');
      tagWrap.className = 'card-tags';
      for (var t = 0; t < Math.min(4, card.tags.length); t += 1) {
        var tagEl = document.createElement('span');
        tagEl.className = 'card-tag';
        tagEl.textContent = '#' + card.tags[t];
        tagWrap.appendChild(tagEl);
      }
      body.appendChild(tagWrap);
    }

    stage.appendChild(body);

    var hint = document.createElement('div');
    hint.className = 'flip-hint';
    hint.textContent = fsrsFlipped ? '已展开背面 · 请在下方按真实回忆程度评分' : '轻点卡片翻转查看释义与例句';
    stage.appendChild(hint);

    fsrsStageRoot.appendChild(stage);

    if (!fsrsFlipped) {
      var revealBtn = document.createElement('button');
      revealBtn.type = 'button';
      revealBtn.className = 'btn-primary';
      revealBtn.style.marginTop = '12px';
      revealBtn.textContent = '翻转查看答案';
      revealBtn.addEventListener('click', toggleFlip);
      fsrsActionArea.appendChild(revealBtn);
    } else {
      var grid = document.createElement('div');
      grid.className = 'rating-grid';
      var defs = [
        { key: 'again', label: '重来', fallbackSub: '12 小时', cls: 'rate-again' },
        { key: 'hard', label: '困难', fallbackSub: '1 天', cls: 'rate-hard' },
        { key: 'good', label: '记得', fallbackSub: '3 天', cls: 'rate-good' },
        { key: 'easy', label: '简单', fallbackSub: '6 天', cls: 'rate-easy' }
      ];
      for (var r = 0; r < defs.length; r += 1) {
        var def = defs[r];
        var rBtn = document.createElement('button');
        rBtn.type = 'button';
        rBtn.className = 'rate-btn ' + def.cls;
        var lSpan = document.createElement('span');
        lSpan.className = 'rate-label';
        lSpan.textContent = def.label;
        var sSpan = document.createElement('span');
        sSpan.className = 'rate-sub';
        sSpan.textContent = (card.intervals && card.intervals[def.key]) ? card.intervals[def.key] : def.fallbackSub;
        rBtn.appendChild(lSpan);
        rBtn.appendChild(sSpan);
        rBtn.addEventListener('click', (function (targetCard, ratingKey) {
          return function () { handleRateCard(targetCard, ratingKey); };
        })(card, def.key));
        grid.appendChild(rBtn);
      }
      fsrsActionArea.appendChild(grid);
    }
  }

  function handleRateCard(card, ratingKey) {
    if (!card) return;
    var review = {
      reviewId: makeReviewId(),
      cardId: card.id,
      rating: ratingKey,
      reviewedAt: new Date().toISOString()
    };
    fsrsPendingQueue.push(review);
    savePendingQueue();

    fsrsCards = fsrsCards.filter(function (c) { return c.id !== card.id; });
    fsrsReviewedToday += 1;
    fsrsFlipped = false;
    showFsrsStatus('', '', '');
    renderFsrsView();
    scheduleAutoSync();
  }

  function scheduleAutoSync() {
    if (fsrsAutoSyncTimer) clearTimeout(fsrsAutoSyncTimer);
    fsrsAutoSyncTimer = setTimeout(function () {
      fsrsAutoSyncTimer = null;
      syncPendingReviews(false);
    }, 150);
  }

  function syncPendingReviews(isManual) {
    if (fsrsIsSyncing || sessionExpired || fsrsPendingQueue.length === 0) {
      updateSyncBarUi();
      return;
    }
    var batch = fsrsPendingQueue.slice(0, 200);
    var batchIds = {};
    for (var i = 0; i < batch.length; i += 1) {
      batchIds[batch[i].reviewId] = true;
    }

    fsrsIsSyncing = true;
    updateSyncBarUi();
    var startedAt = Date.now();

    fetch('/api/fsrs/sync?token=' + encodeURIComponent(TOKEN), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-Lan-Token': TOKEN
      },
      body: JSON.stringify({ reviews: batch })
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || !data.ok) {
          throw new Error(data.error || ('同步失败（HTTP ' + res.status + '）'));
        }
        fsrsPendingQueue = fsrsPendingQueue.filter(function (item) { return !batchIds[item.reviewId]; });
        savePendingQueue();
        fsrsSessionSyncedCount += Number(data.accepted || 0);
        if (typeof data.reviewedToday === 'number') {
          fsrsReviewedToday = Math.max(fsrsReviewedToday, data.reviewedToday);
        }
        var elapsed = Math.max(1, Date.now() - startedAt);
        if (isManual) {
          showFsrsStatus(
            'success',
            '已同步 ' + (data.accepted || 0) + ' 条复习记录至电脑',
            '耗时 ' + elapsed + ' ms · 电脑端剩余到期 ' + (typeof data.remainingDue === 'number' ? data.remainingDue : fsrsCards.length) + ' 张。'
          );
        }
      });
    }).catch(function (err) {
      var msg = (err && err.message) ? err.message : 'Wi-Fi 连接波动，记录已安全暂存在手机本地，稍后点「一键同步」重试。';
      showFsrsStatus('error', '同步暂未完成（已本地暂存）', msg);
    }).finally(function () {
      fsrsIsSyncing = false;
      renderFsrsView();
      if (fsrsPendingQueue.length > 0 && !sessionExpired && isManual) {
        syncPendingReviews(false);
      }
    });
  }

  function fetchDueCards(showToastOnDone) {
    if (sessionExpired) return;
    fsrsRefreshBtn.disabled = true;
    fetch('/api/fsrs/due?token=' + encodeURIComponent(TOKEN), {
      method: 'GET',
      headers: { 'X-Lan-Token': TOKEN }
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || !data.ok) {
          throw new Error(data.error || ('拉取失败（HTTP ' + res.status + '）'));
        }
        fsrsLoadedOnce = true;
        var pendingCardIds = {};
        for (var p = 0; p < fsrsPendingQueue.length; p += 1) {
          pendingCardIds[fsrsPendingQueue[p].cardId] = true;
        }
        var incoming = Array.isArray(data.cards) ? data.cards : [];
        fsrsCards = incoming.filter(function (c) { return !pendingCardIds[c.id]; });
        fsrsInitialCount = Math.max(fsrsCards.length, fsrsInitialCount || fsrsCards.length);
        if (typeof data.reviewedToday === 'number') fsrsReviewedToday = data.reviewedToday;
        if (typeof data.dailyGoal === 'number' && data.dailyGoal > 0) fsrsDailyGoal = data.dailyGoal;
        fsrsFlipped = false;
        if (showToastOnDone) {
          showFsrsStatus('success', '已刷新今日到期闪卡队列', '电脑端当前待复习 ' + fsrsCards.length + ' 张，可直接开始翻卡。');
        }
        renderFsrsView();
        if (fsrsPendingQueue.length > 0) {
          syncPendingReviews(false);
        }
      });
    }).catch(function (err) {
      var msg = (err && err.message) ? err.message : '无法连接电脑端青禾学律，请确认仍在同一局域网 Wi-Fi。';
      fsrsMetrics.textContent = '拉取今日到期卡失败';
      showFsrsStatus('error', '未能获取今日到期闪卡', msg);
      renderFsrsView();
    }).finally(function () {
      fsrsRefreshBtn.disabled = false;
    });
  }

  fsrsRefreshBtn.addEventListener('click', function () { fetchDueCards(true); });
  fsrsSyncNowBtn.addEventListener('click', function () { syncPendingReviews(true); });

  // ---------------- Tab 3 & Tab 4: Companion Mistakes, Tasks & Audio ----------------
  var companionLoadedOnce = false;
  var companionMistakes = [];
  var companionTasks = [];
  var companionAudioItems = [];
  var companionStats = { dueMistakes: 0, todayTasksDone: 0, todayTasksTotal: 0, audioReadyCount: 0, streakDays: 0 };
  var mistakeAnswerRevealed = false;
  var tasksCollapsed = false;
  var companionIsSyncing = false;
  var companionAutoSyncTimer = null;
  var companionSessionSyncedCount = 0;
  var companionQueue = loadCompanionQueue();

  var TASK_CAT_LABELS = {
    new_learn: '新学',
    review: '复习',
    practice: '刷题',
    mistake: '错题'
  };

  function loadCompanionQueue() {
    try {
      var raw = window.localStorage && window.localStorage.getItem(COMPANION_QUEUE_STORAGE_KEY);
      if (!raw) return { mistakeReviews: [], taskUpdates: [] };
      var parsed = JSON.parse(raw);
      return {
        mistakeReviews: Array.isArray(parsed && parsed.mistakeReviews) ? parsed.mistakeReviews.slice(0, 150) : [],
        taskUpdates: Array.isArray(parsed && parsed.taskUpdates) ? parsed.taskUpdates.slice(0, 150) : []
      };
    } catch (_err) {
      return { mistakeReviews: [], taskUpdates: [] };
    }
  }

  function saveCompanionQueue() {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(COMPANION_QUEUE_STORAGE_KEY, JSON.stringify({
          mistakeReviews: companionQueue.mistakeReviews.slice(0, 150),
          taskUpdates: companionQueue.taskUpdates.slice(0, 150)
        }));
      }
    } catch (_err) {
      // Ignore private-mode storage restrictions
    }
  }

  function makeMutationId(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
  }

  function getCompanionPendingTotal() {
    return companionQueue.mistakeReviews.length + companionQueue.taskUpdates.length;
  }

  function updateCompanionBadges() {
    var mCount = companionMistakes.length;
    mistakesTabBadge.textContent = String(mCount);
    mistakesTabBadge.classList.toggle('zero', mCount === 0);

    var aCount = companionAudioItems.length;
    audioTabBadge.textContent = String(aCount);
    audioTabBadge.classList.toggle('zero', aCount === 0);
  }

  function updateCompanionSyncBar() {
    var pending = getCompanionPendingTotal();
    companionSyncNowBtn.disabled = companionIsSyncing || pending === 0 || sessionExpired;
    if (companionIsSyncing) {
      companionSyncNowBtn.textContent = '同步中...';
      companionSyncInfo.textContent = '正在回传 ' + pending + ' 条错题/任务更新至电脑...';
    } else if (pending > 0) {
      companionSyncNowBtn.textContent = '一键同步回电脑 (' + pending + ')';
      companionSyncInfo.textContent = '离线队列暂存 ' + pending + ' 条 · 本次已双向同步 ' + companionSessionSyncedCount + ' 条';
    } else if (companionSessionSyncedCount > 0) {
      companionSyncNowBtn.textContent = '已全部同步';
      companionSyncInfo.textContent = '双向同步完成 · 本次已回写 ' + companionSessionSyncedCount + ' 条错题与任务记录';
    } else {
      companionSyncNowBtn.textContent = '一键同步回电脑';
      companionSyncInfo.textContent = '错题复习与任务勾选将自动双向同步回电脑端。';
    }
  }

  function renderMistakeView() {
    updateCompanionBadges();
    updateCompanionSyncBar();

    var doneTasks = 0;
    for (var ti = 0; ti < companionTasks.length; ti += 1) {
      if (companionTasks[ti].status === 'completed') doneTasks += 1;
    }
    var totalTasks = Math.max(companionTasks.length, companionStats.todayTasksTotal || 0);
    tasksProgressBadge.textContent = doneTasks + '/' + totalTasks;

    companionMetrics.textContent = '';
    var mSeg1 = document.createTextNode('待刷错题 ');
    var mStrong1 = document.createElement('strong');
    mStrong1.textContent = String(companionMistakes.length);
    var mSeg2 = document.createTextNode(' 道 · 今日任务 ');
    var mStrong2 = document.createElement('strong');
    mStrong2.textContent = doneTasks + '/' + totalTasks;
    companionMetrics.appendChild(mSeg1);
    companionMetrics.appendChild(mStrong1);
    companionMetrics.appendChild(mSeg2);
    companionMetrics.appendChild(mStrong2);

    mistakeStageRoot.textContent = '';
    mistakeActionArea.textContent = '';

    if (companionMistakes.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty-card';
      var h2 = document.createElement('h2');
      h2.textContent = '当前待刷错题已全部清零';
      var p = document.createElement('p');
      p.textContent = '本次已在手机端同步 ' + companionSessionSyncedCount + ' 条记录，可在下方勾选今日任务或切至「磨耳朵听背」。';
      var rBtn = document.createElement('button');
      rBtn.type = 'button';
      rBtn.className = 'btn-secondary';
      rBtn.textContent = '从电脑重新拉取错题';
      rBtn.addEventListener('click', function () { fetchCompanionSnapshot(true); });
      empty.appendChild(h2);
      empty.appendChild(p);
      empty.appendChild(rBtn);
      mistakeStageRoot.appendChild(empty);
    } else {
      var item = companionMistakes[0];
      var stage = document.createElement('div');
      stage.className = 'mistake-stage';

      var metaRow = document.createElement('div');
      metaRow.className = 'card-meta-row';
      var badges = document.createElement('div');
      badges.className = 'card-badges';
      var cBadge = document.createElement('span');
      cBadge.className = 'card-badge';
      cBadge.textContent = item.courseName || '错题';
      var tBadge = document.createElement('span');
      tBadge.className = 'card-badge muted';
      tBadge.textContent = item.errorTag || '易错点';
      var wBadge = document.createElement('span');
      wBadge.className = 'card-badge muted';
      wBadge.textContent = '错 ' + (item.wrongCount || 1) + ' 次';
      badges.appendChild(cBadge);
      badges.appendChild(tBadge);
      badges.appendChild(wBadge);

      var nodeSpan = document.createElement('span');
      nodeSpan.className = 'ttl';
      nodeSpan.textContent = item.nodeTitle || '';
      metaRow.appendChild(badges);
      metaRow.appendChild(nodeSpan);
      stage.appendChild(metaRow);

      var promptEl = document.createElement('div');
      promptEl.className = 'mistake-prompt';
      promptEl.textContent = item.prompt || '';
      stage.appendChild(promptEl);

      if (mistakeAnswerRevealed) {
        var ansBox = document.createElement('div');
        ansBox.className = 'mistake-answer-box';
        var ansLbl = document.createElement('div');
        ansLbl.className = 'mistake-answer-label';
        ansLbl.textContent = '参考答案与错因解析';
        var ansText = document.createElement('div');
        ansText.className = 'mistake-answer-text';
        ansText.textContent = item.correctAnswer || '参见解析';
        var expText = document.createElement('div');
        expText.className = 'mistake-explain';
        expText.textContent = item.explanation || '';
        ansBox.appendChild(ansLbl);
        ansBox.appendChild(ansText);
        if (item.explanation) ansBox.appendChild(expText);
        stage.appendChild(ansBox);
      }

      mistakeStageRoot.appendChild(stage);

      if (!mistakeAnswerRevealed) {
        var revealBtn = document.createElement('button');
        revealBtn.type = 'button';
        revealBtn.className = 'btn-primary';
        revealBtn.style.marginTop = '12px';
        revealBtn.textContent = '点击查看答案与解析';
        revealBtn.addEventListener('click', function () {
          mistakeAnswerRevealed = true;
          renderMistakeView();
        });
        mistakeActionArea.appendChild(revealBtn);
      } else {
        var grid = document.createElement('div');
        grid.className = 'rating-grid';
        var intervalDefs = [
          { days: 1, label: '1天重练', sub: '未掌握', cls: 'rate-again', resolve: false },
          { days: 3, label: '3天巩固', sub: '有卡顿', cls: 'rate-hard', resolve: false },
          { days: 7, label: '7天掌握', sub: '较熟练', cls: 'rate-good', resolve: false },
          { days: 21, label: '21天已斩', sub: '彻底攻克', cls: 'rate-easy', resolve: true }
        ];
        for (var d = 0; d < intervalDefs.length; d += 1) {
          var def = intervalDefs[d];
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'rate-btn ' + def.cls;
          var lSpan = document.createElement('span');
          lSpan.className = 'rate-label';
          lSpan.textContent = def.label;
          var sSpan = document.createElement('span');
          sSpan.className = 'rate-sub';
          sSpan.textContent = def.sub;
          b.appendChild(lSpan);
          b.appendChild(sSpan);
          b.addEventListener('click', (function (targetItem, ivDays, markRes) {
            return function () { handleMistakeInterval(targetItem, ivDays, markRes); };
          })(item, def.days, def.resolve));
          grid.appendChild(b);
        }
        mistakeActionArea.appendChild(grid);
      }
    }

    renderTasksList();
  }

  function renderTasksList() {
    tasksListRoot.classList.toggle('collapsed', tasksCollapsed);
    tasksToggleBtn.setAttribute('aria-expanded', String(!tasksCollapsed));
    tasksListRoot.textContent = '';

    if (companionTasks.length === 0) {
      var emptyRow = document.createElement('div');
      emptyRow.className = 'flip-hint';
      emptyRow.style.padding = '8px 4px';
      emptyRow.textContent = '今日暂无待勾选计划任务，可在电脑端排期后刷新。';
      tasksListRoot.appendChild(emptyRow);
      return;
    }

    for (var i = 0; i < companionTasks.length; i += 1) {
      var task = companionTasks[i];
      var isDone = task.status === 'completed';
      var rowBtn = document.createElement('button');
      rowBtn.type = 'button';
      rowBtn.className = 'task-item' + (isDone ? ' done' : '');

      var checkBox = document.createElement('span');
      checkBox.className = 'task-check';
      if (isDone) {
        var svgNS = 'http://www.w3.org/2000/svg';
        var svgEl = document.createElementNS(svgNS, 'svg');
        svgEl.setAttribute('viewBox', '0 0 24 24');
        svgEl.setAttribute('width', '13');
        svgEl.setAttribute('height', '13');
        svgEl.setAttribute('fill', 'none');
        svgEl.setAttribute('stroke', 'currentColor');
        svgEl.setAttribute('stroke-width', '3');
        svgEl.setAttribute('stroke-linecap', 'round');
        svgEl.setAttribute('stroke-linejoin', 'round');
        svgEl.setAttribute('aria-hidden', 'true');
        var poly = document.createElementNS(svgNS, 'polyline');
        poly.setAttribute('points', '20 6 9 17 4 12');
        svgEl.appendChild(poly);
        checkBox.appendChild(svgEl);
      }

      var body = document.createElement('div');
      body.className = 'task-body';
      var titleEl = document.createElement('div');
      titleEl.className = 'task-title';
      titleEl.textContent = task.title || '';
      var metaEl = document.createElement('div');
      metaEl.className = 'task-meta';
      var catLabel = TASK_CAT_LABELS[task.category] || '学习';
      metaEl.textContent = (task.courseName || '计划') + ' · ' + catLabel + ' · ' + (task.estimatedMinutes || 25) + ' 分钟';

      body.appendChild(titleEl);
      body.appendChild(metaEl);
      rowBtn.appendChild(checkBox);
      rowBtn.appendChild(body);
      rowBtn.addEventListener('click', (function (targetTask) {
        return function () { handleToggleTask(targetTask); };
      })(task));
      tasksListRoot.appendChild(rowBtn);
    }
  }

  function handleMistakeInterval(item, intervalDays, markResolved) {
    if (!item) return;
    companionQueue.mistakeReviews.push({
      mutationId: makeMutationId('mrev'),
      mistakeId: item.id,
      intervalDays: intervalDays,
      markResolved: Boolean(markResolved),
      reviewedAt: new Date().toISOString()
    });
    saveCompanionQueue();

    companionMistakes = companionMistakes.filter(function (m) { return m.id !== item.id; });
    companionStats.dueMistakes = Math.max(0, (companionStats.dueMistakes || 1) - 1);
    mistakeAnswerRevealed = false;
    showCompanionStatus('', '', '');
    renderMistakeView();
    scheduleCompanionAutoSync();
  }

  function handleToggleTask(task) {
    if (!task) return;
    var nextCompleted = task.status !== 'completed';
    task.status = nextCompleted ? 'completed' : 'pending';
    companionQueue.taskUpdates.push({
      mutationId: makeMutationId('tupd'),
      taskId: task.id,
      completed: nextCompleted,
      updatedAt: new Date().toISOString()
    });
    saveCompanionQueue();
    showCompanionStatus('', '', '');
    renderMistakeView();
    scheduleCompanionAutoSync();
  }

  function scheduleCompanionAutoSync() {
    if (companionAutoSyncTimer) clearTimeout(companionAutoSyncTimer);
    companionAutoSyncTimer = setTimeout(function () {
      companionAutoSyncTimer = null;
      syncCompanionQueue(false);
    }, 180);
  }

  function syncCompanionQueue(isManual) {
    var pendingTotal = getCompanionPendingTotal();
    if (companionIsSyncing || sessionExpired || pendingTotal === 0) {
      updateCompanionSyncBar();
      return;
    }

    var mBatch = companionQueue.mistakeReviews.slice(0, 100);
    var tBatch = companionQueue.taskUpdates.slice(0, 100);
    var mIds = {};
    var tIds = {};
    for (var i = 0; i < mBatch.length; i += 1) mIds[mBatch[i].mutationId] = true;
    for (var j = 0; j < tBatch.length; j += 1) tIds[tBatch[j].mutationId] = true;

    companionIsSyncing = true;
    updateCompanionSyncBar();
    var startedAt = Date.now();

    fetch('/api/companion/sync?token=' + encodeURIComponent(TOKEN), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'X-Lan-Token': TOKEN
      },
      body: JSON.stringify({
        mistakeReviews: mBatch,
        taskUpdates: tBatch
      })
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || !data.ok) {
          throw new Error(data.error || ('伴侣同步失败（HTTP ' + res.status + '）'));
        }
        companionQueue.mistakeReviews = companionQueue.mistakeReviews.filter(function (x) { return !mIds[x.mutationId]; });
        companionQueue.taskUpdates = companionQueue.taskUpdates.filter(function (x) { return !tIds[x.mutationId]; });
        saveCompanionQueue();

        var acceptedM = Number(data.acceptedMistakes || 0);
        var acceptedT = Number(data.acceptedTasks || 0);
        companionSessionSyncedCount += acceptedM + acceptedT;
        if (data.stats && typeof data.stats === 'object') {
          companionStats = data.stats;
        }
        var elapsed = Math.max(1, Date.now() - startedAt);
        if (isManual) {
          showCompanionStatus(
            'success',
            '已同步 ' + (acceptedM + acceptedT) + ' 条变更回电脑端',
            '错题 ' + acceptedM + ' 条 · 任务 ' + acceptedT + ' 条 · 耗时 ' + elapsed + ' ms。'
          );
        }
      });
    }).catch(function (err) {
      var msg = (err && err.message) ? err.message : 'Wi-Fi 波动，变更已安全暂存于手机本地，稍后点「一键同步回电脑」。';
      showCompanionStatus('error', '同步暂未完成（已本地暂存）', msg);
    }).finally(function () {
      companionIsSyncing = false;
      renderMistakeView();
      if (getCompanionPendingTotal() > 0 && !sessionExpired && isManual) {
        syncCompanionQueue(false);
      }
    });
  }

  // ---------------- Tab 4: Nighttime Ear-Training Audio Player ----------------
  var hasSpeechSupport =
    typeof window.speechSynthesis !== 'undefined' &&
    typeof window.SpeechSynthesisUtterance !== 'undefined';
  var audioIndex = 0;
  var audioPlaying = false;
  var audioRate = 1.0;
  var audioLoop = true;
  var audioPlayToken = 0;
  var audioGapTimer = null;
  var audioSleepMinutes = 0;
  var audioSleepEndsAt = 0;

  if (!hasSpeechSupport && audioUnsupportedBox) {
    audioUnsupportedBox.classList.add('visible');
  }

  function stopAudioSpeech(keepPlayingFlag) {
    audioPlayToken += 1;
    if (audioGapTimer) {
      clearTimeout(audioGapTimer);
      audioGapTimer = null;
    }
    if (!keepPlayingFlag) {
      audioPlaying = false;
    }
    if (hasSpeechSupport) {
      try {
        window.speechSynthesis.cancel();
      } catch (_err) {
        // Ignore cancel errors
      }
    }
  }

  function updateSleepTimerTick() {
    if (!audioSleepBadge) return;
    if (!audioSleepEndsAt) {
      audioSleepBadge.textContent = '';
      return;
    }
    var remSec = Math.max(0, Math.floor((audioSleepEndsAt - Date.now()) / 1000));
    if (remSec <= 0) {
      audioSleepEndsAt = 0;
      audioSleepMinutes = 0;
      syncSleepPillActive();
      if (audioPlaying) {
        stopAudioSpeech(false);
        renderAudioView();
        showAudioStatus('success', '睡眠定时已到 · 自动暂停听背', '祝晚安好眠，明日继续高效率复盘。');
      } else {
        audioSleepBadge.textContent = '';
      }
      return;
    }
    var mm = String(Math.floor(remSec / 60)).padStart(2, '0');
    var ss = String(remSec % 60).padStart(2, '0');
    audioSleepBadge.textContent = '（剩余 ' + mm + ':' + ss + '）';
  }

  function syncSleepPillActive() {
    var btns = audioSleepGroup.querySelectorAll('button[data-sleep]');
    for (var i = 0; i < btns.length; i += 1) {
      var val = Number(btns[i].getAttribute('data-sleep'));
      btns[i].classList.toggle('active', val === audioSleepMinutes);
    }
  }

  function syncSpeedPillActive() {
    var btns = audioSpeedGroup.querySelectorAll('button[data-rate]');
    for (var i = 0; i < btns.length; i += 1) {
      var val = Number(btns[i].getAttribute('data-rate'));
      btns[i].classList.toggle('active', Math.abs(val - audioRate) < 0.01);
    }
  }

  function speakCurrentAudioItem() {
    if (!hasSpeechSupport || companionAudioItems.length === 0) {
      audioPlaying = false;
      renderAudioView();
      return;
    }
    if (audioIndex < 0 || audioIndex >= companionAudioItems.length) {
      audioIndex = 0;
    }
    stopAudioSpeech(true);
    audioPlaying = true;
    var myToken = audioPlayToken;
    var item = companionAudioItems[audioIndex];
    renderAudioView();

    try {
      var utter = new window.SpeechSynthesisUtterance(item.speakText || item.title);
      var asciiLetters = ((item.speakText || '').match(/[A-Za-z]/g) || []).length;
      utter.lang =
        item.deck === 'english_vocab' || asciiLetters >= Math.max(4, (item.speakText || '').length * 0.45)
          ? 'en-US'
          : 'zh-CN';
      utter.rate = audioRate;
      utter.onend = function () {
        if (myToken !== audioPlayToken || !audioPlaying) return;
        audioGapTimer = setTimeout(function () {
          audioGapTimer = null;
          if (myToken !== audioPlayToken || !audioPlaying) return;
          if (audioIndex + 1 < companionAudioItems.length) {
            audioIndex += 1;
            speakCurrentAudioItem();
          } else if (audioLoop && companionAudioItems.length > 0) {
            audioIndex = 0;
            speakCurrentAudioItem();
          } else {
            audioPlaying = false;
            renderAudioView();
            showAudioStatus('success', '本轮磨耳朵听背已播完', '可点击开始听背再听一轮。');
          }
        }, 900);
      };
      utter.onerror = function () {
        if (myToken !== audioPlayToken) return;
        audioPlaying = false;
        renderAudioView();
        showAudioStatus('error', '语音播报受限', '请确认手机未静音，并点击「开始听背」重新触发播放。');
      };
      window.speechSynthesis.speak(utter);
    } catch (_err) {
      audioPlaying = false;
      renderAudioView();
      showAudioStatus('error', '语音播报启动失败', '当前浏览器暂不允许后台连续合成，请手动点击播放。');
    }
  }

  function renderAudioView() {
    updateCompanionBadges();
    var total = companionAudioItems.length;
    if (audioIndex >= total) audioIndex = 0;

    audioMetrics.textContent = '';
    var seg1 = document.createTextNode('夜间听背词条 ');
    var st = document.createElement('strong');
    st.textContent = total > 0 ? (audioIndex + 1) + ' / ' + total : '0';
    var seg2 = document.createTextNode(audioPlaying ? ' · 正在循环播报' : ' · 已暂停');
    audioMetrics.appendChild(seg1);
    audioMetrics.appendChild(st);
    audioMetrics.appendChild(seg2);

    var controlsDisabled = total === 0 || !hasSpeechSupport;
    audioPrevBtn.disabled = total <= 1;
    audioNextBtn.disabled = total <= 1;
    audioPlayPauseBtn.disabled = controlsDisabled;
    audioPlayPauseText.textContent = audioPlaying ? '暂停听背' : '开始听背';
    audioLoopToggleBtn.textContent = audioLoop ? '列表循环：开' : '列表循环：关';
    audioLoopToggleBtn.classList.toggle('active', audioLoop);

    audioStageRoot.textContent = '';
    audioPlaylistRoot.textContent = '';

    if (total === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty-card';
      var h2 = document.createElement('h2');
      h2.textContent = '暂无到期听背词条';
      var p = document.createElement('p');
      p.textContent = '电脑端同步英语、南大生物或政治到期闪卡后，即可开启夜间闭眼磨耳朵。';
      empty.appendChild(h2);
      empty.appendChild(p);
      audioStageRoot.appendChild(empty);
      return;
    }

    var current = companionAudioItems[audioIndex];
    var hero = document.createElement('div');
    hero.className = 'audio-hero';

    var metaRow = document.createElement('div');
    metaRow.className = 'card-meta-row';
    var badges = document.createElement('div');
    badges.className = 'card-badges';
    var cBadge = document.createElement('span');
    cBadge.className = 'card-badge';
    cBadge.textContent = current.courseName || '夜间听背';
    var dBadge = document.createElement('span');
    dBadge.className = 'card-badge muted';
    dBadge.textContent = DECK_LABELS[current.deck] || '词条';
    badges.appendChild(cBadge);
    badges.appendChild(dBadge);
    metaRow.appendChild(badges);
    hero.appendChild(metaRow);

    var titleEl = document.createElement('div');
    titleEl.className = 'audio-title';
    titleEl.textContent = current.title || '';
    hero.appendChild(titleEl);

    if (current.speakText && current.speakText !== current.title) {
      var spEl = document.createElement('div');
      spEl.className = 'audio-speak-text';
      spEl.textContent = current.speakText;
      hero.appendChild(spEl);
    }

    if (current.translation) {
      var trEl = document.createElement('div');
      trEl.className = 'audio-translation';
      trEl.textContent = current.translation;
      hero.appendChild(trEl);
    }

    if (Array.isArray(current.tags) && current.tags.length > 0) {
      var tWrap = document.createElement('div');
      tWrap.className = 'card-tags';
      for (var k = 0; k < Math.min(4, current.tags.length); k += 1) {
        var tg = document.createElement('span');
        tg.className = 'card-tag';
        tg.textContent = '#' + current.tags[k];
        tWrap.appendChild(tg);
      }
      hero.appendChild(tWrap);
    }

    audioStageRoot.appendChild(hero);

    for (var idx = 0; idx < total; idx += 1) {
      var track = companionAudioItems[idx];
      var trBtn = document.createElement('button');
      trBtn.type = 'button';
      trBtn.className = 'audio-track' + (idx === audioIndex ? ' active' : '');
      var trTitle = document.createElement('span');
      trTitle.className = 'audio-track-title';
      trTitle.textContent = (idx + 1) + '. ' + (track.title || '');
      var trCourse = document.createElement('span');
      trCourse.className = 'audio-track-course';
      trCourse.textContent = track.courseName || '';
      trBtn.appendChild(trTitle);
      trBtn.appendChild(trCourse);
      trBtn.addEventListener('click', (function (targetIdx) {
        return function () {
          audioIndex = targetIdx;
          if (hasSpeechSupport) {
            speakCurrentAudioItem();
          } else {
            renderAudioView();
          }
        };
      })(idx));
      audioPlaylistRoot.appendChild(trBtn);
    }
  }

  function fetchCompanionSnapshot(showToast) {
    if (sessionExpired) return;
    companionRefreshBtn.disabled = true;
    audioRefreshBtn.disabled = true;
    fetch('/api/companion/snapshot?token=' + encodeURIComponent(TOKEN), {
      method: 'GET',
      headers: { 'X-Lan-Token': TOKEN }
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || !data.ok) {
          throw new Error(data.error || ('拉取伴侣数据失败（HTTP ' + res.status + '）'));
        }
        companionLoadedOnce = true;

        var pendingMistakeIds = {};
        for (var i = 0; i < companionQueue.mistakeReviews.length; i += 1) {
          pendingMistakeIds[companionQueue.mistakeReviews[i].mistakeId] = true;
        }
        var pendingTaskStates = {};
        for (var j = 0; j < companionQueue.taskUpdates.length; j += 1) {
          var tu = companionQueue.taskUpdates[j];
          pendingTaskStates[tu.taskId] = tu.completed ? 'completed' : 'pending';
        }

        var rawMistakes = Array.isArray(data.mistakes) ? data.mistakes : [];
        companionMistakes = rawMistakes.filter(function (m) { return !pendingMistakeIds[m.id]; });

        var rawTasks = Array.isArray(data.tasks) ? data.tasks : [];
        companionTasks = rawTasks.map(function (t) {
          var copy = Object.assign({}, t);
          if (Object.prototype.hasOwnProperty.call(pendingTaskStates, copy.id)) {
            copy.status = pendingTaskStates[copy.id];
          }
          return copy;
        });

        companionAudioItems = Array.isArray(data.audioItems) ? data.audioItems : [];
        if (data.stats && typeof data.stats === 'object') {
          companionStats = data.stats;
        }
        mistakeAnswerRevealed = false;
        if (showToast) {
          showCompanionStatus('success', '已刷新错题、今日任务与听背词条', '待刷错题 ' + companionMistakes.length + ' 道 · 今日任务 ' + companionTasks.length + ' 项 · 听背 ' + companionAudioItems.length + ' 条。');
        }
        renderMistakeView();
        renderAudioView();
        if (getCompanionPendingTotal() > 0) {
          syncCompanionQueue(false);
        }
      });
    }).catch(function (err) {
      var msg = (err && err.message) ? err.message : '无法连接电脑端青禾学律，请确认仍在同一局域网 Wi-Fi。';
      companionMetrics.textContent = '拉取错题与任务失败';
      showCompanionStatus('error', '未能获取伴侣快照', msg);
      renderMistakeView();
      renderAudioView();
    }).finally(function () {
      companionRefreshBtn.disabled = false;
      audioRefreshBtn.disabled = false;
    });
  }

  tasksToggleBtn.addEventListener('click', function () {
    tasksCollapsed = !tasksCollapsed;
    renderTasksList();
  });
  companionRefreshBtn.addEventListener('click', function () { fetchCompanionSnapshot(true); });
  audioRefreshBtn.addEventListener('click', function () { fetchCompanionSnapshot(true); });
  companionSyncNowBtn.addEventListener('click', function () { syncCompanionQueue(true); });

  audioPlayPauseBtn.addEventListener('click', function () {
    if (audioPlaying) {
      stopAudioSpeech(false);
      renderAudioView();
    } else {
      showAudioStatus('', '', '');
      speakCurrentAudioItem();
    }
  });
  audioPrevBtn.addEventListener('click', function () {
    if (companionAudioItems.length === 0) return;
    audioIndex = (audioIndex - 1 + companionAudioItems.length) % companionAudioItems.length;
    if (audioPlaying) speakCurrentAudioItem(); else renderAudioView();
  });
  audioNextBtn.addEventListener('click', function () {
    if (companionAudioItems.length === 0) return;
    audioIndex = (audioIndex + 1) % companionAudioItems.length;
    if (audioPlaying) speakCurrentAudioItem(); else renderAudioView();
  });
  audioLoopToggleBtn.addEventListener('click', function () {
    audioLoop = !audioLoop;
    renderAudioView();
  });
  audioSpeedGroup.addEventListener('click', function (ev) {
    var target = ev.target && ev.target.closest ? ev.target.closest('button[data-rate]') : null;
    if (!target) return;
    var nextRate = Number(target.getAttribute('data-rate'));
    if (!Number.isFinite(nextRate) || nextRate <= 0) return;
    audioRate = nextRate;
    syncSpeedPillActive();
    if (audioPlaying) speakCurrentAudioItem();
  });
  audioSleepGroup.addEventListener('click', function (ev) {
    var target = ev.target && ev.target.closest ? ev.target.closest('button[data-sleep]') : null;
    if (!target) return;
    var mins = Number(target.getAttribute('data-sleep'));
    if (!Number.isFinite(mins) || mins < 0) return;
    audioSleepMinutes = mins;
    audioSleepEndsAt = mins > 0 ? Date.now() + mins * 60000 : 0;
    syncSleepPillActive();
    updateSleepTimerTick();
  });

  switchTab(activeTab);
  fetchDueCards(false);
  fetchCompanionSnapshot(false);
})();
</script>
</body>
</html>`;
}
