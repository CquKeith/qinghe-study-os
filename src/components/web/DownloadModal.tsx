import React, { useEffect, useState } from 'react';
import {
  AppleLogo,
  Check,
  CheckCircle,
  Copy,
  DownloadSimple,
  GlobeHemisphereWest,
  HardDrives,
  ShieldCheck,
  WindowsLogo,
  X,
} from '@phosphor-icons/react';
import { useStudyStore } from '../../store/useStudyStore';

const SHARE_COPY_TEXT = `【青禾学律 · QingHe StudyOS（28 考研高自律督学工作台）】
专为 28 考研（数学二 + 英语一 + 南大生物学 + 政治）打造的桌面与网页双端学习系统：
- 38 核心知识节点 + 220 道精编考题（含 6 篇英一全真阅读与批量补题）+ 56 条数二 KaTeX 公式宝典 + 32 句英一长难句 + 8 套大小作文模板
- FSRS 艾宾浩斯闪卡背词台（168 高频熟词僻义 + 英美音真人朗读）+ 费曼 AI 老师追问
- 离线 Web Audio 合成白噪音自习室 + A4 可打印错题卷 / Obsidian Markdown 笔记一键导出
- macOS Apple Silicon (.dmg) & Windows 11 (portable.exe / nsis.exe) 桌面端更支持系统级防摸鱼接管、Hosts 屏蔽与 Lv.3 随堂考锁屏！
网页与桌面分别存档，可以用 JSON 转移学习进度。下载地址 https://github.com/CquKeith/qinghe-study-os/releases/latest`;

export const DownloadModal: React.FC = () => {
  const {
    downloadModalOpen,
    setDownloadModalOpen,
    exportStateJson,
    pushToast,
    isElectron,
    platform,
  } = useStudyStore();

  const [copiedShare, setCopiedShare] = useState(false);

  useEffect(() => {
    if (!downloadModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setDownloadModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [downloadModalOpen, setDownloadModalOpen]);

  if (!downloadModalOpen) return null;

  const handleExportBackup = () => {
    const json = exportStateJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const link = document.createElement('a');
    link.href = url;
    link.download = `qinghe-study-backup-${dateStamp}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    pushToast({
      kind: 'success',
      title: '跨设备迁移档案已导出',
      detail: `请保管好 qinghe-study-backup-${dateStamp}.json。在桌面版「督学与设置」导入会替换目标进度。`,
    });
  };

  const handleCopyShareText = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(SHARE_COPY_TEXT);
      } else {
        const ta = document.createElement('textarea');
        ta.value = SHARE_COPY_TEXT;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      setCopiedShare(true);
      pushToast({
        kind: 'success',
        title: '已复制分享介绍文案',
        detail: '可直接发给研友或在学习群中分享青禾学律。',
      });
      setTimeout(() => setCopiedShare(false), 2600);
    } catch {
      pushToast({
        kind: 'warning',
        title: '复制受浏览器权限限制',
        detail: '请检查剪贴板权限后重试。',
      });
    }
  };

  const editions = [
    {
      id: 'macos',
      title: 'macOS Apple Silicon',
      artifact: '.dmg / .app (arm64)',
      badge: platform === 'darwin' ? '匹配当前设备' : '原生应用',
      highlight: platform === 'darwin',
      icon: AppleLogo,
      features: [
        '原生 AppleScript 前台窗口与 Chrome / Safari / Arc 标签页遥测',
        '桌面置顶悬浮督学条 + 全屏 Lv.3 随堂考锁屏',
        '支持 /etc/hosts 专注期娱乐网站一键屏蔽与还原',
        '免 API Key 直连本机 Gemini CLI 多模态批改',
      ],
      setupTitle: '安装与构建指引',
      setupSteps: [
        '本地构建：运行 npm run dist:mac 生成 release/*.dmg 与 .app',
        '双击 .dmg 拖入「应用程序」，首次开启需授予辅助功能权限',
      ],
    },
    {
      id: 'win11',
      title: 'Windows 11 桌面版',
      artifact: 'portable.exe / nsis.exe',
      badge: '推荐便携版',
      highlight: true,
      icon: WindowsLogo,
      features: [
        '选 portable.exe，下载后双击打开',
        '需要桌面快捷方式时，选 nsis.exe 安装',
        '首次使用点「开始新手引导」，跟着背词、做题、安排第一周',
      ],
      setupTitle: '升级前先备份',
      setupSteps: [
        '导出 JSON，退出旧版后再打开新版。请保留备份，核对学习进度。',
        '桌面文件未签名，请从正式发布页下载并核对 SHA256SUMS.txt。',
      ],
    },
    {
      id: 'web',
      title: '在线网页体验版',
      artifact: '浏览器 / PWA 独立窗',
      badge: !isElectron ? '当前使用中' : '轻量访问',
      highlight: false,
      icon: GlobeHemisphereWest,
      features: [
        '零安装即开即用，完整内置 28 考研全量题库与闪卡公式库',
        '离线 Web Audio 合成白噪音、费曼 AI 与 A4 错题卷打印全支持',
        '所有学习记录存于本机浏览器 IndexedDB / localStorage',
        '受浏览器沙盒限制，不支持接管系统其他桌面窗口与 Hosts 屏蔽',
      ],
      setupTitle: 'PWA 独立窗口提示',
      setupSteps: [
        '在 Chrome / Edge 地址栏点击「安装青禾学律」即可桌面快捷启动',
        '随时通过下方 JSON 备份将进度无缝迁移至 Mac / Win11 桌面版',
      ],
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/55 backdrop-blur-[3px] p-2.5 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="获取青禾学律 Mac / Win11 桌面防摸鱼版"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setDownloadModalOpen(false);
      }}
    >
      <div className="w-full max-w-[920px] max-h-[92vh] sm:max-h-[90vh] rounded-[16px] bg-[var(--qh-surface)] border border-[var(--qh-border)] qh-float-shadow flex flex-col overflow-hidden">
        {/* Header */}
        <header className="shrink-0 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[var(--qh-border)] flex items-start justify-between gap-3 sm:gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[11px] bg-[var(--qh-accent-tint)] border border-[var(--qh-accent-border)] text-[var(--qh-accent)] flex items-center justify-center shrink-0">
              <ShieldCheck size={22} weight="duotone" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[18px] font-semibold tracking-tight text-[var(--qh-ink)]">
                获取青禾学律 · Mac / Win11 桌面防摸鱼版
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[var(--qh-ink-secondary)]">
                网页版适合零门槛试学与复习；桌面端解锁系统级进程监控、Hosts 屏蔽与 Lv.3 强制随堂考锁屏
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDownloadModalOpen(false)}
            aria-label="关闭下载窗口"
            className="p-1.5 rounded-[8px] text-[var(--qh-ink-muted)] hover:text-[var(--qh-ink)] hover:bg-[var(--qh-surface-subtle)] transition"
          >
            <X size={18} />
          </button>
        </header>

        {/* Scrollable Content */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* 3-Platform Comparison Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {editions.map((ed) => {
              const Icon = ed.icon;
              return (
                <article
                  key={ed.id}
                  className={`rounded-[14px] p-4 border flex flex-col justify-between gap-4 ${
                    ed.highlight
                      ? 'border-[var(--qh-accent)] bg-[var(--qh-accent-tint)]'
                      : 'border-[var(--qh-border)] bg-[var(--qh-canvas)]'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <span className="w-9 h-9 rounded-[10px] bg-[var(--qh-surface)] border border-[var(--qh-border)] text-[var(--qh-accent)] flex items-center justify-center shrink-0">
                        <Icon size={20} weight="duotone" />
                      </span>
                      <span
                        className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${
                          ed.highlight
                            ? 'bg-[#1B7F5C] text-white border-[#1B7F5C]'
                            : 'bg-[var(--qh-surface)] text-[var(--qh-ink-secondary)] border-[var(--qh-border)]'
                        }`}
                      >
                        {ed.badge}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-[15px] font-semibold text-[var(--qh-ink)]">
                        {ed.title}
                      </h3>
                      <div className="mt-0.5 font-mono-num text-[11.5px] font-medium text-[var(--qh-accent-ink)]">
                        {ed.artifact}
                      </div>
                    </div>

                    <ul className="space-y-1.5">
                      {ed.features.map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-1.5 text-[12px] text-[var(--qh-ink-secondary)] leading-relaxed"
                        >
                          <CheckCircle
                            size={14}
                            weight="duotone"
                            className="text-[var(--qh-accent)] shrink-0 mt-0.5"
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-3 border-t border-[var(--qh-border)] space-y-1.5">
                    <div className="text-[11px] font-semibold text-[var(--qh-ink)]">
                      {ed.setupTitle}
                    </div>
                    {ed.id === 'win11' && <div className="flex flex-wrap gap-3 text-sm text-[var(--qh-accent-ink)] underline">
                      <a href="https://github.com/CquKeith/qinghe-study-os/releases/latest" target="_blank" rel="noopener noreferrer">下载 Windows 版</a>
                      <a href="https://github.com/CquKeith/qinghe-study-os/blob/main/WINDOWS_GUIDE.md" target="_blank" rel="noopener noreferrer">安装与迁移指南</a>
                    </div>}
                    {ed.setupSteps.map((step) => (
                      <p
                        key={step}
                        className="text-[11px] text-[var(--qh-ink-secondary)] leading-relaxed font-mono-num"
                      >
                        · {step}
                      </p>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>

          {/* JSON Backup Cross-Device Migration Guide */}
          <section className="rounded-[14px] border border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrives
                  size={18}
                  weight="duotone"
                  className="text-[var(--qh-accent)]"
                />
                <div>
                  <h3 className="text-[14px] font-semibold text-[var(--qh-ink)]">
                    网页版 / Mac / Win11 跨设备 JSON 迁移指南
                  </h3>
                  <p className="text-[11.5px] text-[var(--qh-ink-secondary)]">
                    网页版和桌面版分别存档。JSON 备份包含笔记和答题附件，不携带设备密钥。
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] bg-[var(--qh-surface)] hover:bg-[var(--qh-surface-subtle)] border border-[var(--qh-border)] text-[12px] font-semibold text-[var(--qh-ink)] whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
              >
                <DownloadSimple size={14} className="text-[var(--qh-accent)]" />
                <span>立即导出本机 JSON 档案</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[12px]">
              <div className="rounded-[10px] bg-[var(--qh-surface)] border border-[var(--qh-border)] p-3">
                <div className="font-mono-num text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                  STEP 01 · 导出备份
                </div>
                <p className="mt-1 text-[var(--qh-ink-secondary)] leading-relaxed">
                  点击右上角按钮或在「督学与设置」导出{' '}
                  <code className="font-mono-num text-[var(--qh-ink)]">
                    qinghe-study-backup.json
                  </code>
                  。
                </p>
              </div>
              <div className="rounded-[10px] bg-[var(--qh-surface)] border border-[var(--qh-border)] p-3">
                <div className="font-mono-num text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                  STEP 02 · 传输文件
                </div>
                <p className="mt-1 text-[var(--qh-ink-secondary)] leading-relaxed">
                  通过隔空投送、微信文件传输助手或 U 盘将 JSON 备份拷贝到目标电脑。
                </p>
              </div>
              <div className="rounded-[10px] bg-[var(--qh-surface)] border border-[var(--qh-border)] p-3">
                <div className="font-mono-num text-[11px] font-semibold text-[var(--qh-accent-ink)]">
                  STEP 03 · 一键导入
                </div>
                <p className="mt-1 text-[var(--qh-ink-secondary)] leading-relaxed">
                  先备份目标档案，再到「督学与设置 → 档案与版本」导入 JSON。导入会替换学习进度，保留本机服务设置。
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Footer with 1-Click Share Copy */}
        <footer className="shrink-0 px-4 sm:px-6 py-3 sm:py-3.5 border-t border-[var(--qh-border)] bg-[var(--qh-surface-elevated)] flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <div className="text-[12px] text-[var(--qh-ink-secondary)]">
            想推荐给 28 考研研友？一键复制完整介绍发给同学：
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyShareText()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] bg-[#1B7F5C] hover:bg-[#15694B] text-white text-[12.5px] font-semibold whitespace-nowrap transition active:scale-[0.98] qh-focus-ring"
            >
              {copiedShare ? (
                <>
                  <Check size={15} weight="bold" />
                  <span>已复制分享介绍文案</span>
                </>
              ) : (
                <>
                  <Copy size={15} weight="duotone" />
                  <span>复制分享介绍文案</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setDownloadModalOpen(false)}
              className="px-3.5 py-2 rounded-[10px] bg-[var(--qh-surface)] hover:bg-[var(--qh-surface-subtle)] border border-[var(--qh-border)] text-[12.5px] font-medium text-[var(--qh-ink)] whitespace-nowrap transition"
            >
              知道了
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
