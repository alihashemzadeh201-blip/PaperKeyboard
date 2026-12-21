import { useRef, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  KEYBOARD_KEYS,
  KeyboardLang,
  quadToMm,
  SHEET,
  SHEET_MARKERS,
} from '../keyboard/layout';

interface PrintableSheetProps {
  primaryLang: KeyboardLang;
  onPrimaryLangChange: (lang: KeyboardLang) => void;
}

type LegendMode = 'dual' | 'fa' | 'en';

export function PrintableSheet({ primaryLang, onPrimaryLangChange }: PrintableSheetProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [legendMode, setLegendMode] = useState<LegendMode>('dual');
  const [showGuides, setShowGuides] = useState(true);
  const [exporting, setExporting] = useState(false);

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPng = async () => {
    if (!svgRef.current) return;
    setExporting(true);
    try {
      const serializer = new XMLSerializer();
      let source = serializer.serializeToString(svgRef.current);
      if (!source.includes('xmlns="http://www.w3.org/2000/svg"')) {
        source = source.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
      }
      const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);

      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        // High-resolution A4 landscape (~250 DPI)
        canvas.width = 2970;
        canvas.height = 2100;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const pngUrl = canvas.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = pngUrl;
          a.download = `kaghaz-kelid-A4-${legendMode}.png`;
          a.click();
        }
        URL.revokeObjectURL(url);
        setExporting(false);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        setExporting(false);
      };
      img.src = url;
    } catch {
      setExporting(false);
    }
  };

  const handleDownloadSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    let source = serializer.serializeToString(svgRef.current);
    if (!source.includes('xmlns="http://www.w3.org/2000/svg"')) {
      source = source.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kaghaz-kelid-A4-${legendMode}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Toolbar (hidden when printing) */}
      <div className="no-print bg-white border border-[#E2E6EC] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-[#111827]">برگه چاپ کیبورد A4 افقی</h1>
          <p className="text-sm text-[#4E5A6B]">
            این صفحه را با مقیاس ۱۰۰٪ روی برگه A4 چاپ کنید تا دوربین به‌صورت خودکار چهار نشانگر مشکی گوشه‌ها را تشخیص دهد.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Legend Mode Segmented Toggle */}
          <div className="flex items-center gap-1 p-1 bg-[#F1F3F6] rounded-lg">
            {(
              [
                { id: 'dual', label: 'دوزبانه' },
                { id: 'fa', label: 'فقط فارسی' },
                { id: 'en', label: 'فقط انگلیسی' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setLegendMode(opt.id);
                  if (opt.id === 'fa') onPrimaryLangChange('fa');
                  if (opt.id === 'en') onPrimaryLangChange('en');
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  legendMode === opt.id
                    ? 'bg-white text-[#111827] shadow-xs'
                    : 'text-[#4E5A6B] hover:text-[#111827]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowGuides((s) => !s)}
            className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              showGuides
                ? 'border-[#1D4ED8]/30 bg-[#EFF6FF] text-[#1D4ED8]'
                : 'border-[#E2E6EC] bg-white text-[#4E5A6B] hover:text-[#111827]'
            }`}
          >
            {showGuides ? 'خط راهنما: روشن' : 'خط راهنما: خاموش'}
          </button>

          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-white text-[#111827] hover:bg-[#F5F6F8] transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            دانلود SVG
          </button>

          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={exporting}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-white text-[#111827] hover:bg-[#F5F6F8] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? 'در حال ساخت…' : 'دانلود PNG'}
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[#1D4ED8] text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            چاپ برگه A4
          </button>
        </div>
      </div>

      {/* Exact A4 Sheet Preview + Print Target */}
      <div className="bg-white border border-[#E2E6EC] rounded-xl p-4 sm:p-6 overflow-x-auto">
        <div className="print-only-sheet mx-auto w-full max-w-[1120px] aspect-[297/210] bg-white border border-[#D4DAE2]">
          <svg
            ref={svgRef}
            viewBox={`0 0 ${SHEET.widthMm} ${SHEET.heightMm}`}
            className="w-full h-full block"
            direction="ltr"
            xmlns="http://www.w3.org/2000/svg"
          >
            <rect x="0" y="0" width={SHEET.widthMm} height={SHEET.heightMm} fill="#FFFFFF" />

            {/* Subtle dashed alignment boundary between marker centers */}
            {showGuides && (
              <rect
                x={SHEET.quadX}
                y={SHEET.quadY}
                width={SHEET.quadW}
                height={SHEET.quadH}
                fill="none"
                stroke="#CBD5E1"
                strokeWidth="0.35"
                strokeDasharray="2 2"
              />
            )}

            {/* Top header bar inside safe area */}
            <g>
              <polygon
                points={`${SHEET.widthMm / 2 - 2.2},${SHEET.quadY + 8.5} ${SHEET.widthMm / 2 + 2.2},${SHEET.quadY + 8.5} ${SHEET.widthMm / 2},${SHEET.quadY + 4.8}`}
                fill="#111827"
              />
              <text
                x={SHEET.widthMm / 2}
                y={SHEET.quadY + 13.8}
                textAnchor="middle"
                fontFamily="Vazirmatn, Tahoma, sans-serif"
                fontSize="3.6"
                fontWeight="600"
                fill="#334155"
                direction="rtl"
              >
                این لبه رو به دوربین قرار دهید
              </text>

              <text
                x={SHEET.quadX + 14}
                y={SHEET.quadY + 9.5}
                textAnchor="start"
                fontFamily="Vazirmatn, Tahoma, sans-serif"
                fontSize="3.4"
                fontWeight="700"
                fill="#0F172A"
                direction="rtl"
              >
                کاغذکلید
              </text>
              <text
                x={SHEET.quadX + SHEET.quadW - 14}
                y={SHEET.quadY + 9.5}
                textAnchor="end"
                fontFamily="JetBrains Mono, monospace"
                fontSize="2.8"
                fill="#64748B"
              >
                A4 · 297×210 mm
              </text>
            </g>

            {/* 4 QR-style Concentric Square Fiducial Markers (1:1:3:1:1 ratio) */}
            {SHEET_MARKERS.map((m) => {
              const outer = SHEET.markerSizeMm; // 20mm
              const unit = outer / 7;
              const whiteInner = unit * 5;
              const blackCore = unit * 3;
              return (
                <g key={m.id}>
                  {/* Outer quiet white border protects detection near dark desk edges */}
                  <rect
                    x={m.xMm - outer / 2 - 2.5}
                    y={m.yMm - outer / 2 - 2.5}
                    width={outer + 5}
                    height={outer + 5}
                    fill="#FFFFFF"
                  />
                  {/* Outer dark square */}
                  <rect
                    x={m.xMm - outer / 2}
                    y={m.yMm - outer / 2}
                    width={outer}
                    height={outer}
                    fill="#000000"
                  />
                  {/* Inner white ring */}
                  <rect
                    x={m.xMm - whiteInner / 2}
                    y={m.yMm - whiteInner / 2}
                    width={whiteInner}
                    height={whiteInner}
                    fill="#FFFFFF"
                  />
                  {/* Solid center black square */}
                  <rect
                    x={m.xMm - blackCore / 2}
                    y={m.yMm - blackCore / 2}
                    width={blackCore}
                    height={blackCore}
                    fill="#000000"
                  />
                </g>
              );
            })}

            {/* Printed Keys (identical normalized coordinates as computer vision hit-testing) */}
            {KEYBOARD_KEYS.map((key) => {
              const tl = quadToMm(key.x, key.y);
              const wMm = key.w * SHEET.quadW;
              const hMm = key.h * SHEET.quadH;
              const isSpecial = key.kind !== 'char';
              const isAccentKey = key.kind === 'enter' || key.kind === 'backspace';

              const fill = isAccentKey ? '#EFF6FF' : isSpecial ? '#F1F5F9' : '#FFFFFF';
              const stroke = isAccentKey ? '#1D4ED8' : '#0F172A';

              return (
                <g key={key.id}>
                  <rect
                    x={tl.x}
                    y={tl.y}
                    width={wMm}
                    height={hMm}
                    rx="1.8"
                    ry="1.8"
                    fill={fill}
                    stroke={stroke}
                    strokeWidth="0.6"
                  />

                  {key.kind === 'char' ? (
                    legendMode === 'dual' ? (
                      <>
                        {/* Primary center-top/right glyph depending on active print lang */}
                        <text
                          x={tl.x + (primaryLang === 'fa' ? wMm * 0.62 : wMm * 0.34)}
                          y={tl.y + hMm * 0.56}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontFamily={
                            primaryLang === 'fa'
                              ? 'Vazirmatn, Tahoma, sans-serif'
                              : 'JetBrains Mono, sans-serif'
                          }
                          fontSize="5.4"
                          fontWeight="700"
                          fill="#0F172A"
                        >
                          {primaryLang === 'fa' ? key.fa : key.en.toUpperCase()}
                        </text>
                        {/* Secondary opposite glyph */}
                        <text
                          x={tl.x + (primaryLang === 'fa' ? wMm * 0.27 : wMm * 0.72)}
                          y={tl.y + hMm * 0.33}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontFamily={
                            primaryLang === 'fa'
                              ? 'JetBrains Mono, sans-serif'
                              : 'Vazirmatn, Tahoma, sans-serif'
                          }
                          fontSize="3.4"
                          fontWeight="500"
                          fill="#475569"
                        >
                          {primaryLang === 'fa' ? key.en.toUpperCase() : key.fa}
                        </text>
                        {/* Small shift hint */}
                        <text
                          x={tl.x + wMm * 0.27}
                          y={tl.y + hMm * 0.74}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontFamily="Vazirmatn, JetBrains Mono, sans-serif"
                          fontSize="2.5"
                          fill="#64748B"
                        >
                          {primaryLang === 'fa' ? key.faShift : key.enShift !== key.en.toUpperCase() ? key.enShift : ''}
                        </text>
                      </>
                    ) : (
                      <>
                        <text
                          x={tl.x + wMm / 2}
                          y={tl.y + hMm * 0.56}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontFamily={
                            legendMode === 'fa'
                              ? 'Vazirmatn, Tahoma, sans-serif'
                              : 'JetBrains Mono, sans-serif'
                          }
                          fontSize="5.8"
                          fontWeight="700"
                          fill="#0F172A"
                        >
                          {legendMode === 'fa' ? key.fa : key.en.toUpperCase()}
                        </text>
                        <text
                          x={tl.x + wMm * 0.22}
                          y={tl.y + hMm * 0.25}
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontFamily="Vazirmatn, JetBrains Mono, sans-serif"
                          fontSize="2.6"
                          fill="#64748B"
                        >
                          {legendMode === 'fa' ? key.faShift : key.enShift !== key.en.toUpperCase() ? key.enShift : ''}
                        </text>
                      </>
                    )
                  ) : (
                    <text
                      x={tl.x + wMm / 2}
                      y={tl.y + hMm / 2}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontFamily="Vazirmatn, JetBrains Mono, sans-serif"
                      fontSize={key.kind === 'space' ? '3.8' : '3.2'}
                      fontWeight="600"
                      fill={isAccentKey ? '#1D4ED8' : '#1E293B'}
                    >
                      {legendMode === 'en' ? key.labelEn : key.labelFa}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Subtle footer inside safe bottom area */}
            <text
              x={SHEET.widthMm / 2}
              y={SHEET.quadY + SHEET.quadH + 3}
              textAnchor="middle"
              fontFamily="Vazirmatn, Tahoma, sans-serif"
              fontSize="2.7"
              fill="#64748B"
              direction="rtl"
            >
              چهار مربع مشکی گوشه را بدون تاخوردگی و زیر نور یکنواخت نگه دارید
            </text>
          </svg>
        </div>

        {/* Helpful print settings tip under sheet */}
        <div className="no-print mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-[#4E5A6B]">
          <span>اندازه کاغذ: A4</span>
          <span aria-hidden="true">·</span>
          <span>جهت چاپ: افقی (Landscape)</span>
          <span aria-hidden="true">·</span>
          <span>مقیاس: ۱۰۰٪ (Actual Size)</span>
          <span aria-hidden="true">·</span>
          <span>حاشیه: بدون حاشیه (None)</span>
        </div>
      </div>
    </div>
  );
}
