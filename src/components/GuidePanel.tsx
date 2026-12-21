import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';

const PYTHON_WINDOWS_SNIPPET = `# نصب پیش‌نیازها در ویندوز:
# pip install opencv-python mediapipe numpy pyautogui

import cv2
import numpy as np
import mediapipe as mp
import pyautogui

pyautogui.FAILSAFE = False

# برای تایپ مستقیم در برنامه‌های ویندوز (مثل Notepad یا مرورگر):
# از همین چهار نشانگر گوشه برگه A4 برای محاسبه Homography استفاده کنید
# و هنگام توقف یا ضربه انگشت روی کلید، دستور زیر اجرا می‌شود:
def send_key(label: str):
    if label == "space":
        pyautogui.press("space")
    elif label == "backspace":
        pyautogui.press("backspace")
    elif label == "enter":
        pyautogui.press("enter")
    else:
        pyautogui.write(label)
`;

export function GuidePanel({ onOpenPrintTab }: { onOpenPrintTab: () => void }) {
  const [copied, setCopied] = useState(false);

  const handleCopySnippet = async () => {
    try {
      await navigator.clipboard.writeText(PYTHON_WINDOWS_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleDownloadSnippet = () => {
    const blob = new Blob([PYTHON_WINDOWS_SNIPPET], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'paper_keyboard_windows.py';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Quick 3-Step Setup */}
      <div className="bg-white border border-[#E2E6EC] rounded-xl p-6 space-y-5">
        <div className="space-y-1">
          <h1 className="text-lg font-semibold text-[#111827]">راهنمای راه‌اندازی سریع</h1>
          <p className="text-sm text-[#4E5A6B]">
            در سه مرحله ساده، یک برگه کاغذ معمولی را به کیبورد قابل تایپ با دوربین تبدیل کنید.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
          <div className="space-y-2 border-t border-[#E2E6EC] pt-4">
            <div className="font-mono text-xs font-medium text-[#1D4ED8] tabular-nums">01</div>
            <h2 className="text-sm font-semibold text-[#111827]">برگه A4 را چاپ کنید</h2>
            <p className="text-xs text-[#4E5A6B] leading-relaxed">
              از تب «برگه چاپ»، الگو را با جهت افقی (Landscape) و مقیاس ۱۰۰٪ چاپ کنید. می‌توانید برای تست سریع، تصویر برگه را روی تبلت یا مانیتور دوم هم باز کنید.
            </p>
            <button
              type="button"
              onClick={onOpenPrintTab}
              className="text-xs font-medium text-[#1D4ED8] hover:underline pt-1"
            >
              رفتن به برگه چاپ
            </button>
          </div>

          <div className="space-y-2 border-t border-[#E2E6EC] pt-4">
            <div className="font-mono text-xs font-medium text-[#1D4ED8] tabular-nums">02</div>
            <h2 className="text-sm font-semibold text-[#111827]">زاویه دوربین را تنظیم کنید</h2>
            <p className="text-xs text-[#4E5A6B] leading-relaxed">
              وبکم یا دوربین گوشی را کمی بالاتر و با زاویه رو به پایین طوری قرار دهید که هر چهار مربع مشکی گوشه کاغذ کاملاً در کادر باشند. نور اتاق یکنواخت باشد تا سایه دست تداخل ایجاد نکند.
            </p>
          </div>

          <div className="space-y-2 border-t border-[#E2E6EC] pt-4">
            <div className="font-mono text-xs font-medium text-[#1D4ED8] tabular-nums">03</div>
            <h2 className="text-sm font-semibold text-[#111827]">تنظیم و قفل چهارگوش</h2>
            <p className="text-xs text-[#4E5A6B] leading-relaxed">
              برنامه چهار نشانگر مشکی را خودکار پیدا می‌کند. اگر زاویه یا نور باعث لرزش شد، چهار دایره آبی (۱ تا ۴) را با ماوس دقیقاً روی مرکز مربع‌ها بکشید و دکمه «قفل گوشه‌ها» را بزنید.
            </p>
          </div>
        </div>
      </div>

      {/* Tips for accurate typing */}
      <div className="bg-white border border-[#E2E6EC] rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-[#111827]">نکته‌های کلیدی برای دقت بالاتر</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-[#4E5A6B]">
          <div className="space-y-1">
            <div className="font-medium text-[#111827]">شروع با انگشت اشاره</div>
            <p className="text-xs leading-relaxed">
              حالت پیش‌فرض «اشاره (دقیق‌تر)» از ثبت اشتباهی کلیدهایی که بقیه انگشتان روی آن‌ها قرار می‌گیرند جلوگیری می‌کند. پس از عادت کردن به زاویه دوربین، می‌توانید حالت «همه انگشتان» را فعال کنید.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-medium text-[#111827]">تفاوت مکث و ضربه</div>
            <p className="text-xs leading-relaxed">
              در وبکم‌های لپ‌تاپ با زاویه مایل، حالت «مکث روی کلید» یا «ترکیبی» پایدارترین نتیجه را می‌دهد. وقتی دایره آبی دور نوک انگشت کامل شود یا ضربه سریع تشخیص داده شود، کلید ثبت می‌شود.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-medium text-[#111827]">حروف فارسی و نیم‌فاصله</div>
            <p className="text-xs leading-relaxed">
              چیدمان فارسی دقیقاً مطابق استاندارد ویندوز (ISIRI) است و کلید اختصاصی «نیم‌فاصله» برای تایپ تمیز کلمات فارسی (مثل «می‌شود») روی برگه قرار دارد.
            </p>
          </div>
          <div className="space-y-1">
            <div className="font-medium text-[#111827]">تست بدون کاغذ چاپی</div>
            <p className="text-xs leading-relaxed">
              تا قبل از چاپ برگه، می‌توانید از بخش «نقشه زنده کلیدها» در زیر تصویر دوربین مستقیماً با ماوس تایپ کرده و تمام کلیدها و خروجی متن را امتحان کنید.
            </p>
          </div>
        </div>
      </div>

      {/* Web vs Windows explanation */}
      <div className="bg-white border border-[#E2E6EC] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#111827]">تحت وب یا برنامه ویندوزی؟</h2>
            <p className="text-xs text-[#4E5A6B] leading-relaxed max-w-2xl">
              نسخه تحت وب سریع‌ترین راه برای شروع است چون بدون نصب هیچ برنامه‌ای مستقیماً در مرورگر اجرا می‌شود. به دلیل محدودیت امنیتی مرورگرها، یک صفحه وب نمی‌تواند به‌صورت مستقیم در برنامه‌های بیرونی ویندوز (مثل Word یا تلگرام) کلید ارسال کند؛ بنابراین می‌توانید متن تایپ‌شده را با یک کلیک کپی کنید یا در صورت نیاز از اسکریپت پایه پایتون زیر برای نسخه ویندوزی استفاده نمایید.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopySnippet}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-white text-[#111827] hover:bg-[#F5F6F8] transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#047857]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'کپی شد' : 'کپی کد'}
            </button>
            <button
              type="button"
              onClick={handleDownloadSnippet}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2E6EC] bg-white text-[#111827] hover:bg-[#F5F6F8] transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              دانلود فایل .py
            </button>
          </div>
        </div>

        <pre
          dir="ltr"
          className="bg-[#0F172A] text-[#E2E8F0] rounded-lg p-4 text-xs font-mono overflow-x-auto leading-relaxed"
        >
          <code>{PYTHON_WINDOWS_SNIPPET}</code>
        </pre>
      </div>
    </div>
  );
}
