import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, RotateCcw } from 'lucide-react';
import { CameraSettings, CameraStudio } from './components/CameraStudio';
import { GuidePanel } from './components/GuidePanel';
import { PrintableSheet } from './components/PrintableSheet';
import { VirtualPaperPreview } from './components/VirtualPaperPreview';
import { playKeyClick } from './audio/clickSound';
import { getKeyDisplayLabel, KeyboardLang, KeyDef } from './keyboard/layout';

type ActiveTab = 'studio' | 'print' | 'guide';

const SETTINGS_STORAGE_KEY = 'kaghazkelid_settings_v1';
const TEXT_STORAGE_KEY = 'kaghazkelid_text_v1';
const LANG_STORAGE_KEY = 'kaghazkelid_lang_v1';

const DEFAULT_SETTINGS: CameraSettings = {
  detectionMode: 'hybrid',
  fingerMode: 'index',
  dwellMs: 420,
  cooldownMs: 360,
  tapSensitivity: 0.65,
  mirrored: true,
  flipped180: false,
  showGridOverlay: true,
  soundEnabled: true,
};

function loadSettings(): CameraSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<CameraSettings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('studio');
  const [lang, setLang] = useState<KeyboardLang>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'en' ? 'en' : 'fa';
    } catch {
      return 'fa';
    }
  });
  const [text, setText] = useState<string>(() => {
    try {
      return localStorage.getItem(TEXT_STORAGE_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [shifted, setShifted] = useState(false);
  const [caps, setCaps] = useState(false);
  const [settings, setSettings] = useState<CameraSettings>(loadSettings);
  const [hoveredKeyIds, setHoveredKeyIds] = useState<Set<string>>(() => new Set());
  const [lastPressedKeyId, setLastPressedKeyId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraToggleSeq, setCameraToggleSeq] = useState(0);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const cursorRef = useRef<{ start: number; end: number }>({
    start: text.length,
    end: text.length,
  });
  const flashTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(TEXT_STORAGE_KEY, text);
    } catch {
      // ignore storage errors
    }
  }, [text]);

  useEffect(() => {
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  const handleSettingsChange = useCallback((patch: Partial<CameraSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const syncSelectionFromTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    cursorRef.current = {
      start: el.selectionStart ?? text.length,
      end: el.selectionEnd ?? text.length,
    };
  }, [text.length]);

  const applyCursor = useCallback((pos: number) => {
    cursorRef.current = { start: pos, end: pos };
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el && document.activeElement === el) {
        el.setSelectionRange(pos, pos);
      }
    });
  }, []);

  const handleKeyPress = useCallback(
    (key: KeyDef) => {
      if (settings.soundEnabled) {
        playKeyClick(key.kind !== 'char');
      }

      setLastPressedKeyId(key.id);
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      flashTimerRef.current = window.setTimeout(() => {
        setLastPressedKeyId(null);
      }, 220);

      if (key.kind === 'shift') {
        setShifted((s) => !s);
        return;
      }
      if (key.kind === 'caps') {
        setCaps((c) => !c);
        return;
      }
      if (key.kind === 'lang') {
        setLang((l) => (l === 'fa' ? 'en' : 'fa'));
        return;
      }
      if (key.kind === 'clear') {
        setText('');
        applyCursor(0);
        return;
      }

      setText((prev) => {
        const start = Math.min(prev.length, cursorRef.current.start);
        const end = Math.min(prev.length, cursorRef.current.end);

        if (key.kind === 'left') {
          const nextPos = Math.max(0, start - 1);
          applyCursor(nextPos);
          return prev;
        }
        if (key.kind === 'right') {
          const nextPos = Math.min(prev.length, end + 1);
          applyCursor(nextPos);
          return prev;
        }
        if (key.kind === 'backspace') {
          if (start !== end) {
            applyCursor(start);
            return prev.slice(0, start) + prev.slice(end);
          }
          if (start === 0) return prev;
          applyCursor(start - 1);
          return prev.slice(0, start - 1) + prev.slice(end);
        }

        let insert = '';
        if (key.kind === 'space') {
          insert = ' ';
        } else if (key.kind === 'enter') {
          insert = '\n';
        } else if (key.kind === 'tab') {
          insert = '\t';
        } else if (key.kind === 'zwnj') {
          insert = lang === 'fa' ? '\u200C' : ' ';
        } else {
          insert = getKeyDisplayLabel(key, lang, shifted, caps);
        }

        const next = prev.slice(0, start) + insert + prev.slice(end);
        applyCursor(start + insert.length);
        return next;
      });

      if (shifted && key.kind === 'char') {
        setShifted(false);
      }
    },
    [applyCursor, caps, lang, settings.soundEnabled, shifted],
  );

  const handleCopyText = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      const el = textareaRef.current;
      if (el) {
        el.select();
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    }
  };

  const handleDownloadText = () => {
    if (!text) return;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'paper-keyboard-text.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrimaryHeaderAction = () => {
    if (activeTab === 'print') {
      window.print();
      return;
    }
    if (activeTab !== 'studio') {
      setActiveTab('studio');
    }
    setCameraToggleSeq((s) => s + 1);
  };

  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;

  return (
    <div className="min-h-screen bg-[#F5F6F8] text-[#111827] flex flex-col">
      {/* Clean 3-Zone Top Navigation Header */}
      <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#E2E6EC]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <a
            href="#studio"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('studio');
            }}
            className="text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0"
          >
            کاغذکلید
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav className="flex items-center gap-5 sm:gap-7 text-sm font-medium">
            {(
              [
                { id: 'studio', label: 'دوربین و تایپ' },
                { id: 'print', label: 'برگه چاپ' },
                { id: 'guide', label: 'راهنما' },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-[#1D4ED8] text-[#111827]'
                      : 'border-transparent text-[#4E5A6B] hover:text-[#111827]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handlePrimaryHeaderAction}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
            >
              {activeTab === 'print'
                ? 'چاپ برگه A4'
                : cameraActive
                  ? 'توقف دوربین'
                  : 'شروع دوربین'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeTab === 'studio' && (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-6 items-start">
            {/* Primary Anchor: Live Camera + Interactive Paper Preview */}
            <div className="space-y-5 min-w-0">
              <CameraStudio
                lang={lang}
                shifted={shifted}
                caps={caps}
                settings={settings}
                onSettingsChange={handleSettingsChange}
                onKeyPress={handleKeyPress}
                onHoverKeysChange={setHoveredKeyIds}
                onOpenPrintTab={() => setActiveTab('print')}
                cameraActiveRequest={cameraToggleSeq}
                onCameraActiveChange={setCameraActive}
              />

              <VirtualPaperPreview
                lang={lang}
                shifted={shifted}
                caps={caps}
                hoveredKeyIds={hoveredKeyIds}
                lastPressedKeyId={lastPressedKeyId}
                onKeyClick={handleKeyPress}
              />
            </div>

            {/* Typed Output Column */}
            <aside className="bg-white border border-[#E2E6EC] rounded-xl p-5 space-y-4 lg:sticky lg:top-22">
              <div className="flex items-center justify-between gap-2">
                <h1 className="text-base font-semibold text-[#111827]">متن تایپ‌شده</h1>

                {/* Interactive Language Switcher */}
                <div className="flex items-center gap-0.5 p-0.5 bg-[#F1F3F6] rounded-md">
                  <button
                    type="button"
                    onClick={() => setLang('fa')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      lang === 'fa'
                        ? 'bg-white text-[#111827] shadow-xs'
                        : 'text-[#4E5A6B] hover:text-[#111827]'
                    }`}
                  >
                    فارسی
                  </button>
                  <button
                    type="button"
                    onClick={() => setLang('en')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                      lang === 'en'
                        ? 'bg-white text-[#111827] shadow-xs'
                        : 'text-[#4E5A6B] hover:text-[#111827]'
                    }`}
                  >
                    EN
                  </button>
                </div>
              </div>

              <textarea
                ref={textareaRef}
                value={text}
                dir={lang === 'fa' ? 'rtl' : 'ltr'}
                onChange={(e) => {
                  setText(e.target.value);
                  cursorRef.current = {
                    start: e.target.selectionStart ?? e.target.value.length,
                    end: e.target.selectionEnd ?? e.target.value.length,
                  };
                }}
                onSelect={syncSelectionFromTextarea}
                onClick={syncSelectionFromTextarea}
                onKeyUp={syncSelectionFromTextarea}
                placeholder={
                  lang === 'fa'
                    ? 'با فشار دادن کلیدهای روی برگه کاغذ یا کلیک روی نقشه کلیدها، متن اینجا نوشته می‌شود…'
                    : 'Press keys on your printed paper sheet or click the preview keys to type here…'
                }
                rows={10}
                className="w-full rounded-lg border border-[#E2E6EC] bg-[#FAFBFC] p-3.5 text-sm leading-relaxed text-[#111827] placeholder:text-[#94A3B8] focus:bg-white focus:border-[#1D4ED8] focus:outline-none resize-y"
              />

              {/* Clean unboxed metadata strip */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4E5A6B]">
                <div className="flex items-center gap-2 tabular-nums">
                  <span>{text.length} نویسه</span>
                  <span aria-hidden="true">·</span>
                  <span>{wordCount} واژه</span>
                </div>
                <div className="flex items-center gap-2">
                  {shifted && <span className="text-[#1D4ED8] font-medium">Shift فعال</span>}
                  {caps && <span className="text-[#1D4ED8] font-medium">Caps فعال</span>}
                </div>
              </div>

              {/* Actions */}
              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleCopyText()}
                  disabled={!text}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] disabled:opacity-45 transition-colors whitespace-nowrap"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'کپی شد' : 'کپی'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadText}
                  disabled={!text}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-white text-[#111827] hover:bg-[#F5F6F8] disabled:opacity-45 transition-colors whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  ذخیره
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setText('');
                    applyCursor(0);
                  }}
                  disabled={!text}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-white text-[#111827] hover:bg-[#F5F6F8] disabled:opacity-45 transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  پاک
                </button>
              </div>

              {/* Subtle helper link to print */}
              <div className="pt-3 border-t border-[#E2E6EC] flex items-center justify-between gap-2 text-xs text-[#4E5A6B]">
                <span>برگه A4 هنوز ندارید؟</span>
                <button
                  type="button"
                  onClick={() => setActiveTab('print')}
                  className="font-medium text-[#1D4ED8] hover:underline whitespace-nowrap"
                >
                  دریافت برگه چاپ
                </button>
              </div>
            </aside>
          </div>
        )}

        {activeTab === 'print' && (
          <PrintableSheet primaryLang={lang} onPrimaryLangChange={setLang} />
        )}

        {activeTab === 'guide' && <GuidePanel onOpenPrintTab={() => setActiveTab('print')} />}
      </main>
    </div>
  );
}
