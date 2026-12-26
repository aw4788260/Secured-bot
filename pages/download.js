// pages/download.js
// ------------------------------------------------------------------
// 📲 صفحة تحميل التطبيق (عامة) — /download
// الروابط بتتسحب من جدول app_versions (نفس حقل «رابط المتجر / رابط التحميل»
// اللي بيتعدّل من لوحة السوبر أدمن → الإعدادات → إصدارات التطبيق)،
// فأي تعديل هناك بيظهر هنا تلقائياً بدون أي تعديل في الكود.
//   android → Google Play | ios → App Store | huawei → AppGallery | windows → ملف التحميل
// ------------------------------------------------------------------
import { useState, useEffect, useMemo } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { getAppVersionRow } from '../lib/cache/appVersionCache';
import { BASE_URL } from '../lib/core/config';
import { WINDOWS_DOWNLOAD_PATH, resolveWindowsRelease, formatFileSize } from '../lib/media/windowsRelease';

// ─── Icons ──────────────────────────────────────────────
const PlayIcon = () => (<svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 3.2v17.6c0 .8.9 1.3 1.6.9l14-8.8c.6-.4.6-1.3 0-1.7L6.6 2.3C5.9 1.9 5 2.4 5 3.2z" /></svg>);
const AppleIcon = () => (<svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" /></svg>);
const BagIcon = () => (<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" /><line x1="3" y1="6" x2="21" y2="6" /><path d="M16 10a4 4 0 0 1-8 0" /></svg>);
const WindowsIcon = () => (<svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 5.5l7.5-1v7H3zM11.5 4.35L21 3v8.5h-9.5zM3 12.5h7.5v7L3 18.5zM11.5 12.5H21V21l-9.5-1.35z" /></svg>);
const DownloadIcon = () => (<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>);
const SunIcon = () => (<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="5" /><line x1="12" y1="1" x2="12" y2="3" /><line x1="12" y1="21" x2="12" y2="23" /><line x1="4.22" y1="4.22" x2="5.64" y2="5.64" /><line x1="18.36" y1="18.36" x2="19.78" y2="19.78" /><line x1="1" y1="12" x2="3" y2="12" /><line x1="21" y1="12" x2="23" y2="12" /><line x1="4.22" y1="19.78" x2="5.64" y2="18.36" /><line x1="18.36" y1="5.64" x2="19.78" y2="4.22" /></svg>);
const MoonIcon = () => (<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" /></svg>);

const ICONS = {
  offline: (<><polyline points="8 17 12 21 16 17" /><line x1="12" y1="12" x2="12" y2="21" /><path d="M20.88 18.09A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.29" /></>),
  notes: (<><path d="M12 20h9" /><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" /></>),
  floating: (<><rect x="3" y="4" width="18" height="14" rx="2" /><rect x="12" y="11" width="7" height="5" rx="1" /></>),
  exams: (<><polyline points="9 11 12 14 22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" /></>),
  cards: (<><polygon points="12 2 2 7 12 12 22 7 12 2" /><polyline points="2 17 12 22 22 17" /><polyline points="2 12 12 17 22 12" /></>),
  bell: (<><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 0 1-3.46 0" /></>),
  support: (<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />),
  speed: (<><polygon points="13 19 22 12 13 5 13 19" /><polygon points="2 19 11 12 2 5 2 19" /></>),
  portrait: (<><rect x="5" y="2" width="14" height="20" rx="2" ry="2" /><line x1="12" y1="18" x2="12.01" y2="18" /></>),
  resume: (<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z" />),
};
const FeatureIcon = ({ name }) => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICONS[name]}</svg>
);

// ─── إعدادات المنصات ────────────────────────────────────
const PLATFORMS = [
  { key: 'android', title: 'Google Play', sub: 'أجهزة أندرويد', cta: 'حمّل من Google Play', accent: '#34a853', Icon: PlayIcon },
  { key: 'ios', title: 'App Store', sub: 'آيفون وآيباد', cta: 'حمّل من App Store', accent: 'var(--text-primary)', Icon: AppleIcon },
  { key: 'huawei', title: 'AppGallery', sub: 'أجهزة هواوي وهونر', cta: 'حمّل من AppGallery', accent: '#cf0a2c', Icon: BagIcon },
  { key: 'windows', title: 'Windows', sub: 'كمبيوتر ويندوز 10 / 11', cta: 'تحميل نسخة الويندوز', accent: '#0078d4', Icon: WindowsIcon },
];

// ─── المحتوى التسويقي (مزايا الطالب) ───────────────────
const FEATURES = [
  { icon: 'offline', title: 'ذاكر في أي مكان', text: 'حمّل المحاضرات وملفات الـ PDF وشاهدها بدون إنترنت وبشكل محمي، في أي مكان تحب المذاكرة فيه.' },
  { icon: 'resume', title: 'العودة لنقطة التوقف', text: 'أكمل من حيث توقفت في الفيديو وفي ملفات الـ PDF.' },
  { icon: 'notes', title: 'كتبك وملفاتك أونلاين وأوفلاين', text: 'اقرأ الملفات والكتب بشكل محمي، واكتب ملاحظاتك وخطّط عليها وأنت تذاكر، وارفع الصور التي تساعدك على الفهم داخل الملف نفسه.' },
  { icon: 'floating', title: 'فيديو عائم مع الكتاب', text: 'شاهد الفيديو في نافذة عائمة والكتاب مفتوح أمامك في نفس الوقت.' },
  { icon: 'speed', title: <>تسريع الفيديو حتى <bdi dir="ltr">×4</bdi></>, text: 'شاهد المحاضرات بالسرعة التي تناسبك.' },
  { icon: 'portrait', title: 'الفيديو في الوضع الرأسي', text: 'شغّل الفيديو والهاتف في وضع الطول بكل راحة.' },
  { icon: 'exams', title: 'امتحانات وكويزات بتصحيح تلقائي', text: 'اختبر مستواك بامتحانات وكويزات تُصحَّح تلقائياً.' },
  { icon: 'cards', title: 'نظام فلاش كاردس متكامل', text: 'راجع معلوماتك وثبّتها بالبطاقات التعليمية.' },
  { icon: 'bell', title: 'إشعارات المحتوى الجديد', text: 'يصلك إشعار عند إضافة أي محتوى جديد للكورس.' },
  { icon: 'support', title: 'دعم فني وتطوير مستمر', text: 'إذا ظهرت حاجة عملية أو ميزة مفيدة، نعمل على إضافتها.' },
];

// ─── Helpers (سيرفر) ────────────────────────────────────
// الرابط في الأدمن ممكن يكون سكيم تطبيق (market:// أو itms-apps://) لأن التطبيق نفسه بيفتحه.
// الصفحة دي لازم رابط ويب، فبنحوّل اللي ينفع تحويله، وغير كده بنعرض «قريباً».
function toWebUrl(platform, raw) {
  const url = typeof raw === 'string' ? raw.trim() : '';
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  try {
    const u = new URL(url);
    if (platform === 'android' && u.protocol === 'market:') {
      const id = u.searchParams.get('id');
      return id ? `https://play.google.com/store/apps/details?id=${encodeURIComponent(id)}` : null;
    }
    if (platform === 'ios' && /^itms(-apps)?:$/.test(u.protocol)) {
      return `https://${url.replace(/^itms(-apps)?:\/\//i, '')}`;
    }
  } catch (_) { /* سكيم غير معروف → قريباً */ }
  return null;
}

const isRealVersion = (v) => !!v && String(v).trim() !== '' && String(v).trim() !== '0.0.0';

function formatDate(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('ar-EG', { timeZone: 'Africa/Cairo', year: 'numeric', month: 'long', day: 'numeric' });
}

function windowsFileKind(url) {
  const path = (url || '').split(/[?#]/)[0].toLowerCase();
  if (path.endsWith('.zip')) return 'zip';
  if (/\.(exe|msi|msix)$/.test(path)) return 'installer';
  return null;
}

export async function getServerSideProps({ res }) {
  // كاش CDN قصير: التعديل من الأدمن يظهر خلال دقائق، ومفيش ضغط على الداتابيز
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');

  const entries = await Promise.all(
    PLATFORMS.map(async ({ key }) => {
      try {
        const { data, error } = await getAppVersionRow(key); // 🗄️ نفس كاش check-version
        if (error || !data) return [key, null];
        // الويندوز: لو الملف موجود فعلاً على الـ VPS (storage/windows) نستخدم الرابط الثابت، وإلا رابط الأدمن زي باقي المنصات
        const release = key === 'windows' ? resolveWindowsRelease(data.file_path) : null;
        const url = release ? WINDOWS_DOWNLOAD_PATH : toWebUrl(key, data.store_url);
        // بنبعت للمتصفح الحقول العامة بس (مفيش min_version / force_update / message)
        return [key, {
          url,
          version: isRealVersion(data.latest_version) ? String(data.latest_version).trim() : null,
          updatedAt: formatDate(data.updated_at),
          fileKind: key === 'windows' ? windowsFileKind(release ? release.name : url) : null,
          size: release ? formatFileSize(release.size) : null,
        }];
      } catch (_) {
        return [key, null];
      }
    })
  );

  return { props: { links: Object.fromEntries(entries) } };
}

// ─── Helpers (متصفح) ────────────────────────────────────
function detectPlatform() {
  if (typeof navigator === 'undefined') return null;
  const ua = navigator.userAgent || '';
  if (/huawei|honor|hmscore|harmonyos/i.test(ua)) return 'huawei';
  if (/android/i.test(ua)) return 'android';
  if (/iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'ios';
  if (/windows/i.test(ua)) return 'windows';
  return null;
}

export default function DownloadPage({ links }) {
  const [isDark, setIsDark] = useState(true);
  const [detected, setDetected] = useState(null);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    document.body.style.backgroundColor = 'transparent';
    try {
      const saved = localStorage.getItem('medaad_theme');
      if (saved) setIsDark(saved === 'dark');
    } catch (_) { /* التخزين غير متاح */ }
    setDetected(detectPlatform());
  }, []);

  const toggleTheme = () => {
    const next = !isDark;
    setIsDark(next);
    try { localStorage.setItem('medaad_theme', next ? 'dark' : 'light'); } catch (_) { /* ignore */ }
  };

  const recommended = useMemo(() => {
    if (!detected) return null;
    const info = links?.[detected];
    const meta = PLATFORMS.find((p) => p.key === detected);
    return info?.url && meta ? { ...meta, info } : null;
  }, [detected, links]);

  const anyAvailable = PLATFORMS.some((p) => links?.[p.key]?.url);
  const pageUrl = `${BASE_URL}/download`;

  return (
    <div className={`dl-layout ${isDark ? 'dark' : 'light'}`}>
      <Head>
        <title>تحميل تطبيق مداد | أندرويد • آيفون • هواوي • ويندوز</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="description" content="حمّل تطبيق مداد التعليمي من Google Play أو App Store أو AppGallery، أو نزّل نسخة الويندوز للكمبيوتر." />
        <link rel="canonical" href={pageUrl} />
        <meta property="og:type" content="website" />
        <meta property="og:title" content="تحميل تطبيق مداد" />
        <meta property="og:description" content="متوفر على Google Play وApp Store وAppGallery وويندوز." />
        <meta property="og:url" content={pageUrl} />
        <meta property="og:image" content={`${BASE_URL}/medaad-logo.png`} />
      </Head>

      <button className="theme-toggle-btn" onClick={toggleTheme} aria-label="تبديل المظهر">
        {isDark ? <SunIcon /> : <MoonIcon />}
      </button>

      <div className="bg-shape shape-1" />
      <div className="bg-shape shape-2" />

      <main className="dl-container">
        <header className="dl-header">
          <div className="logo-wrap">
            {logoFailed ? (
              <div className="logo-fallback">مداد</div>
            ) : (
              <img src="/medaad-logo.png" alt="مداد" className="brand-logo" onError={() => setLogoFailed(true)} />
            )}
          </div>
          <h1>حمّل تطبيق مداد</h1>
          <p className="dl-sub">اختر المتجر المناسب لجهازك وابدأ رحلتك التعليمية في ثواني.</p>

          {recommended && (
            <div className="quick-cta">
              <span className="quick-text">اكتشفنا إن جهازك <strong>{recommended.sub}</strong></span>
              <a className="dl-btn" href={recommended.info.url} target="_blank" rel="noopener noreferrer">
                <DownloadIcon /> {recommended.cta}
              </a>
            </div>
          )}
        </header>

        {!anyAvailable && (
          <p className="dl-empty">روابط التحميل ستتوفر قريباً. تابعنا لمعرفة موعد الإطلاق.</p>
        )}

        <section className="dl-grid" aria-label="روابط التحميل">
          {PLATFORMS.map(({ key, title, sub, cta, accent, Icon }) => {
            const info = links?.[key];
            const available = !!info?.url;
            const isRec = detected === key && available;
            return (
              <article
                key={key}
                className={`dl-card${isRec ? ' recommended' : ''}${available ? '' : ' unavailable'}`}
                style={{ '--accent': accent }}
              >
                {isRec && <span className="rec-badge">الأنسب لجهازك</span>}

                <div className="card-head">
                  <span className="platform-icon"><Icon /></span>
                  <div>
                    <h2>{title}</h2>
                    <p className="platform-sub">{sub}</p>
                  </div>
                </div>

                <div className="card-meta">
                  {available && info.version && <span className="ver-pill">الإصدار {info.version}</span>}
                  {available && info.updatedAt && <span className="upd-text">آخر تحديث: {info.updatedAt}</span>}
                  {available && info.size && <span className="upd-text">الحجم: <bdi dir="ltr">{info.size}</bdi></span>}
                  {!available && <span className="upd-text">غير متاح حالياً</span>}
                </div>

                {available ? (
                  <a className="dl-btn" href={info.url} target="_blank" rel="noopener noreferrer">
                    <DownloadIcon /> {cta}
                  </a>
                ) : (
                  <span className="dl-btn disabled" aria-disabled="true">قريباً</span>
                )}

                {key === 'windows' && available && info.fileKind === 'zip' && (
                  <ol className="steps">
                    <li>حمّل الملف المضغوط (ZIP).</li>
                    <li>انقر عليه بزر الماوس الأيمن واختر «استخراج الكل».</li>
                    <li>افتح المجلد الناتج وشغّل ملف التطبيق.</li>
                  </ol>
                )}
                {key === 'windows' && available && info.fileKind === 'installer' && (
                  <ol className="steps">
                    <li>حمّل ملف التثبيت.</li>
                    <li>شغّله واتبع خطوات التثبيت.</li>
                  </ol>
                )}
              </article>
            );
          })}
        </section>

        <section className="dl-section" aria-labelledby="features-title">
          <h2 id="features-title" className="sec-title">مميزات التطبيق</h2>
          <div className="feat-grid">
            {FEATURES.map((f) => (
              <div key={f.icon} className="feat-card">
                <span className="feat-icon"><FeatureIcon name={f.icon} /></span>
                <div>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="feat-more">وهناك مزايا أخرى كثيرة ستكتشفها أثناء الاستخدام الفعلي للمنصة.</p>
        </section>

        <footer className="dl-footer">
          <nav className="footer-links">
            <Link href="/privacy-policy">سياسة الخصوصية</Link>
            <span aria-hidden="true">•</span>
            <Link href="/terms-of-service">شروط الاستخدام</Link>
          </nav>
          <p>جميع الحقوق محفوظة © {new Date().getFullYear()} منصة مداد التعليمية</p>
        </footer>
      </main>

      <style jsx global>{`
        .dl-layout.dark {
          --bg-base: #121212; --bg-surface: #1a1a1a; --bg-elevated: #242424;
          --border: #333333; --border-accent: #6b5e43;
          --gold: #bda878; --gold-hover: #d6c598; --gold-dim: rgba(189,168,120,0.15);
          --text-primary: #f5f5f5; --text-secondary: #a3a3a3; --text-muted: #737373;
          --btn-text: #1a1a1a; --bg-shape: rgba(189,168,120,0.06);
          --shadow: 0 10px 30px rgba(0,0,0,0.5);
        }
        .dl-layout.light {
          --bg-base: #f8f9fa; --bg-surface: #ffffff; --bg-elevated: #f1f5f9;
          --border: #e2e8f0; --border-accent: #bda878;
          --gold: #a6905d; --gold-hover: #8a7649; --gold-dim: rgba(166,144,93,0.12);
          --text-primary: #0f172a; --text-secondary: #475569; --text-muted: #94a3b8;
          --btn-text: #ffffff; --bg-shape: rgba(166,144,93,0.08);
          --shadow: 0 10px 30px rgba(0,0,0,0.06);
        }

        body { margin: 0; font-family: 'Segoe UI', Tahoma, Arial, sans-serif; direction: rtl; }
        #__next { background-color: transparent !important; }

        .dl-layout {
          min-height: 100vh; width: 100%;
          background-color: var(--bg-base) !important;
          color: var(--text-primary);
          transition: background 0.4s ease, color 0.4s ease;
          position: relative; overflow-x: hidden;
        }

        .bg-shape { position: fixed; border-radius: 50%; background: var(--bg-shape); filter: blur(100px); z-index: 0; animation: dl-float 10s infinite ease-in-out alternate; pointer-events: none; }
        .shape-1 { width: 600px; height: 600px; top: -150px; right: -150px; }
        .shape-2 { width: 500px; height: 500px; bottom: -100px; left: -150px; animation-delay: -5s; }
        @keyframes dl-float { 0% { transform: translate(0,0) scale(1); } 100% { transform: translate(30px,40px) scale(1.1); } }

        .theme-toggle-btn {
          position: fixed; top: 25px; left: 25px; z-index: 50;
          width: 48px; height: 48px; border-radius: 50%;
          display: flex; align-items: center; justify-content: center;
          background: var(--bg-surface); color: var(--gold);
          border: 1px solid var(--border); cursor: pointer;
          box-shadow: 0 4px 15px rgba(0,0,0,0.1); transition: all 0.3s;
        }
        .theme-toggle-btn:hover { transform: rotate(15deg) scale(1.05); border-color: var(--gold); background: var(--gold-dim); }

        .dl-container { max-width: 960px; margin: 0 auto; padding: 56px 20px 28px; position: relative; z-index: 2; }

        .dl-header { text-align: center; margin-bottom: 40px; animation: dl-fade 0.7s ease forwards; }
        @keyframes dl-fade { from { opacity: 0; transform: translateY(-16px); } to { opacity: 1; transform: translateY(0); } }
        .logo-wrap { display: flex; justify-content: center; margin-bottom: 22px; }
        .brand-logo { max-height: 92px; object-fit: contain; filter: drop-shadow(0 8px 15px rgba(0,0,0,0.12)); }
        .logo-fallback { font-size: 2.6rem; font-weight: 900; color: var(--gold); }
        .dl-header h1 { font-size: 2.5rem; font-weight: 800; margin: 0 0 10px; }
        .dl-sub { color: var(--text-secondary); font-size: 1.1rem; margin: 0; line-height: 1.7; }

        .quick-cta {
          display: inline-flex; align-items: center; gap: 16px; flex-wrap: wrap; justify-content: center;
          margin-top: 26px; padding: 14px 18px;
          background: var(--gold-dim); border: 1px solid var(--border-accent); border-radius: 18px;
        }
        .quick-text { color: var(--text-primary); font-size: 0.98rem; }
        .quick-cta .dl-btn { width: auto; padding: 11px 22px; }

        .dl-empty {
          text-align: center; color: var(--text-secondary);
          background: var(--bg-surface); border: 1px dashed var(--border);
          border-radius: 16px; padding: 18px; margin: 0 0 24px;
        }

        .dl-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }

        .dl-card {
          position: relative; display: flex; flex-direction: column; gap: 16px;
          padding: 26px; border-radius: 22px;
          background: var(--bg-surface); border: 1px solid var(--border);
          box-shadow: var(--shadow);
          transition: transform 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease;
        }
        .dl-card:hover { transform: translateY(-4px); border-color: var(--border-accent); }
        .dl-card.recommended { border-color: var(--gold); box-shadow: 0 0 0 3px var(--gold-dim), var(--shadow); }
        .dl-card.unavailable { opacity: 0.75; }
        .dl-card.unavailable:hover { transform: none; border-color: var(--border); }

        .rec-badge {
          position: absolute; top: -12px; right: 22px;
          background: var(--gold); color: var(--btn-text);
          font-size: 0.78rem; font-weight: 700; padding: 4px 12px; border-radius: 999px;
        }

        .card-head { display: flex; align-items: center; gap: 16px; }
        .platform-icon {
          width: 58px; height: 58px; flex-shrink: 0; border-radius: 16px;
          display: flex; align-items: center; justify-content: center;
          color: var(--accent); background: var(--gold-dim);
        }
        @supports (background: color-mix(in srgb, red 10%, transparent)) {
          .platform-icon { background: color-mix(in srgb, var(--accent) 14%, transparent); }
        }
        .card-head h2 { margin: 0; font-size: 1.3rem; font-weight: 800; }
        .platform-sub { margin: 4px 0 0; color: var(--text-secondary); font-size: 0.95rem; }

        .card-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; min-height: 28px; }
        .ver-pill {
          background: var(--bg-elevated); border: 1px solid var(--border);
          color: var(--gold); font-weight: 700; font-size: 0.85rem;
          padding: 4px 12px; border-radius: 999px; direction: rtl;
        }
        .upd-text { color: var(--text-muted); font-size: 0.85rem; }

        .dl-btn {
          display: inline-flex; align-items: center; justify-content: center; gap: 10px;
          box-sizing: border-box; width: 100%; padding: 14px 20px; border-radius: 14px; border: none;
          background: var(--gold); color: var(--btn-text);
          font-size: 1rem; font-weight: 700; font-family: inherit; text-decoration: none; cursor: pointer;
          transition: background 0.2s ease, transform 0.2s ease;
        }
        .dl-btn:hover { background: var(--gold-hover); transform: translateY(-1px); }
        .dl-btn:focus-visible, .theme-toggle-btn:focus-visible, .footer-links a:focus-visible { outline: 3px solid var(--gold); outline-offset: 3px; }
        .dl-btn.disabled { background: var(--bg-elevated); color: var(--text-muted); border: 1px dashed var(--border); cursor: not-allowed; }
        .dl-btn.disabled:hover { background: var(--bg-elevated); transform: none; }

        .steps { margin: 0; padding: 14px 32px 0 0; border-top: 1px dashed var(--border); color: var(--text-secondary); font-size: 0.92rem; line-height: 1.9; }

        .dl-section { margin-top: 64px; }
        .sec-title { display: flex; align-items: center; justify-content: center; gap: 10px; margin: 0 0 24px; font-size: 1.6rem; font-weight: 800; }

        .feat-icon {
          width: 52px; height: 52px; flex-shrink: 0; border-radius: 14px;
          display: flex; align-items: center; justify-content: center;
          color: var(--gold); background: var(--gold-dim);
        }
        .feat-card h3 { margin: 0 0 6px; font-size: 1.05rem; font-weight: 800; }
        .feat-card p { margin: 0; color: var(--text-secondary); font-size: 0.93rem; line-height: 1.8; }

        .feat-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
        .feat-card {
          display: flex; align-items: flex-start; gap: 16px; padding: 20px; border-radius: 20px;
          background: var(--bg-surface); border: 1px solid var(--border);
          transition: border-color 0.25s ease, transform 0.25s ease;
        }
        .feat-card:hover { border-color: var(--border-accent); transform: translateY(-2px); }
        .feat-more { text-align: center; color: var(--text-secondary); margin: 22px 0 0; font-size: 0.95rem; }

        .dl-footer { text-align: center; margin-top: 48px; color: var(--text-muted); font-size: 0.88rem; }
        .footer-links { display: flex; justify-content: center; gap: 12px; margin-bottom: 10px; }
        .footer-links a { color: var(--text-secondary); text-decoration: underline; text-underline-offset: 4px; }
        .footer-links a:hover { color: var(--gold); }
        .dl-footer p { margin: 0; }

        @media (max-width: 720px) {
          .dl-container { padding-top: 84px; }
          .dl-grid, .feat-grid { grid-template-columns: 1fr; }
          .dl-section { margin-top: 48px; }
          .dl-header h1 { font-size: 2rem; }
          .theme-toggle-btn { top: 16px; left: 16px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .bg-shape, .dl-header { animation: none; }
          .dl-card, .dl-btn, .theme-toggle-btn { transition: none; }
        }
      `}</style>
    </div>
  );
}
