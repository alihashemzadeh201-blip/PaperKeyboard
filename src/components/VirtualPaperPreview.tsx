import {
  getKeyDisplayLabel,
  KEYBOARD_KEYS,
  KeyboardLang,
  KeyDef,
} from '../keyboard/layout';

interface VirtualPaperPreviewProps {
  lang: KeyboardLang;
  shifted: boolean;
  caps: boolean;
  hoveredKeyIds: Set<string>;
  lastPressedKeyId: string | null;
  onKeyClick: (key: KeyDef) => void;
}

export function VirtualPaperPreview({
  lang,
  shifted,
  caps,
  hoveredKeyIds,
  lastPressedKeyId,
  onKeyClick,
}: VirtualPaperPreviewProps) {
  return (
    <div className="bg-white border border-[#E2E6EC] rounded-xl p-4">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="text-sm font-semibold text-[#111827]">
          نقشه زنده کلیدها
        </div>
        <div className="flex items-center gap-2 text-xs text-[#4E5A6B]">
          <span>{lang === 'fa' ? 'فارسی (ISIRI)' : 'English (QWERTY)'}</span>
          <span aria-hidden="true">·</span>
          <span>برای تست سریع روی کلیدها کلیک کنید</span>
        </div>
      </div>

      {/* Maintain exact same quad aspect ratio (261 / 174 = 1.5) */}
      <div
        className="relative w-full max-w-[960px] mx-auto aspect-[261/174] bg-[#F8FAFC] border border-[#E2E6EC] rounded-lg select-none overflow-hidden"
        dir="ltr"
      >
        {KEYBOARD_KEYS.map((key) => {
          const isHovered = hoveredKeyIds.has(key.id);
          const isPressed = lastPressedKeyId === key.id;
          const isActiveMod =
            (key.kind === 'shift' && shifted) || (key.kind === 'caps' && caps);
          const label = getKeyDisplayLabel(key, lang, shifted, caps);

          let styleClasses =
            'bg-white text-[#111827] border-[#CBD5E1] hover:border-[#1D4ED8] hover:bg-[#EFF6FF]';
          if (key.kind !== 'char') {
            styleClasses =
              'bg-[#EEF2F6] text-[#334155] border-[#CBD5E1] hover:border-[#1D4ED8] hover:bg-[#E0E7FF]';
          }
          if (isActiveMod) {
            styleClasses = 'bg-[#DBEAFE] text-[#1D4ED8] border-[#1D4ED8]';
          }
          if (isHovered) {
            styleClasses =
              'bg-[#EFF6FF] text-[#1D4ED8] border-[#1D4ED8] ring-2 ring-[#1D4ED8]/30';
          }
          if (isPressed) {
            styleClasses =
              'bg-[#1D4ED8] text-white border-[#1D4ED8] scale-[0.95]';
          }

          return (
            <button
              key={key.id}
              type="button"
              onClick={() => onKeyClick(key)}
              style={{
                left: `${key.x * 100}%`,
                top: `${key.y * 100}%`,
                width: `${key.w * 100}%`,
                height: `${key.h * 100}%`,
              }}
              className={`absolute rounded-md border flex flex-col items-center justify-center transition-all duration-100 leading-none ${styleClasses}`}
              title={label}
            >
              <span
                className={
                  key.kind === 'char'
                    ? 'text-[13px] sm:text-[15px] font-semibold'
                    : 'text-[10px] sm:text-[11px] font-medium whitespace-nowrap'
                }
              >
                {label}
              </span>
              {key.kind === 'char' && (
                <span
                  className={`hidden sm:block text-[9px] mt-0.5 font-mono ${
                    isPressed ? 'text-white/80' : 'text-[#64748B]'
                  }`}
                >
                  {lang === 'fa' ? key.en.toUpperCase() : key.fa}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
