// pages/prices.js — صفحة الأسعار العامة (بدون تسجيل دخول)
// المدرس يختار من 3 قوائم منسدلة (عدد الكورسات / باقة الطلاب / باقة الساعات) ثم يضغط "عرض السعر".
// الصفحة بتحمّل القوائم فقط؛ السعر بيتجاب من الباك اند لاختيار واحد بس عند الضغط.
// كل الاختيارات والأسعار يحددها السوبر أدمن من /admin/super/pricing-plans.
import { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import medaadLogo from '../styles/medaad-logo.png';

const fmtPrice = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

function SelectField({ id, step, title, placeholder, value, onChange, children }) {
  return (
    <div className="pr-field">
      <label className="pr-group-title" htmlFor={id}><span className="pr-step">{step}</span>{title}</label>
      <div className="pr-select-wrap">
        <select id={id} className="pr-select" value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{placeholder}</option>
          {children}
        </select>
      </div>
    </div>
  );
}

export default function PricesPage() {
  const [state, setState] = useState({ loading: true, error: '', enabled: true, options: null });
  const [courses, setCourses] = useState('');
  const [studentId, setStudentId] = useState('');
  const [hoursId, setHoursId] = useState('');
  const [quote, setQuote] = useState({ status: 'idle', data: null, error: '' }); // idle | loading | done | error
  const reqId = useRef(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/public/get-pricing-plans');
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok || !data.success) throw new Error(data.error || 'failed');
        setState({ loading: false, error: '', enabled: data.enabled !== false, options: data.options || null });
      } catch (_) {
        if (!cancelled) setState((p) => ({ ...p, loading: false, error: 'تعذر تحميل الخيارات حالياً، حاول مرة أخرى بعد قليل.' }));
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // أي تغيير في الاختيار يمسح النتيجة القديمة (ويتجاهل أي طلب سعر لسه راجع)
  const resetQuote = useCallback(() => {
    reqId.current += 1;
    setQuote({ status: 'idle', data: null, error: '' });
  }, []);
  const pick = (setter) => (v) => { setter(v); resetQuote(); };

  const allChosen = !!(courses && studentId && hoursId);

  const showPrice = async () => {
    if (!allChosen || quote.status === 'loading') return;
    const myReq = ++reqId.current;
    setQuote({ status: 'loading', data: null, error: '' });
    try {
      const qs = new URLSearchParams({ courses, studentTierId: studentId, hoursId });
      const res = await fetch(`/api/public/get-plan-price?${qs.toString()}`);
      const data = await res.json();
      if (myReq !== reqId.current) return;
      if (!res.ok || !data.success) throw new Error(data.error || 'failed');
      setQuote({ status: 'done', data, error: '' });
    } catch (_) {
      if (myReq !== reqId.current) return;
      setQuote({ status: 'error', data: null, error: 'تعذر جلب السعر حالياً، حاول مرة أخرى.' });
    }
  };

  const { options } = state;
  const q = quote.data;

  return (
    <div className="pr-page">
      <Head>
        <title>الأسعار | مداد</title>
        <meta name="description" content="اعرف سعر باقتك حسب عدد الكورسات وعدد الطلاب وعدد ساعات الكورس." />
      </Head>

      <div className="pr-wrap">
        <header className="pr-header">
          <img src={medaadLogo.src} alt="مداد" className="pr-logo" />
          <h1 className="pr-title">الأسعار</h1>
          <p className="pr-sub">اختر إجمالي عدد الكورسات وباقة الطلاب وباقة الساعات ثم اضغط «عرض السعر».</p>
        </header>

        {state.loading && <div className="pr-card pr-center">جاري التحميل...</div>}

        {!state.loading && state.error && <div className="pr-card pr-center pr-err" role="alert">{state.error}</div>}

        {!state.loading && !state.error && !state.enabled && (
          <div className="pr-card pr-center">صفحة الأسعار غير متاحة حالياً. تواصل معنا لمعرفة التفاصيل.</div>
        )}

        {!state.loading && !state.error && state.enabled && options && (
          <>
            <div className="pr-card pr-form">
              <SelectField id="pr-courses" step="1" title="اجمالي عدد الكورسات المرفوعة ع المنصة" placeholder="اختر عدد الكورسات" value={courses} onChange={pick(setCourses)}>
                {options.courseCounts.map((n) => <option key={n} value={String(n)}>{n}</option>)}
              </SelectField>

              <SelectField id="pr-students" step="2" title="باقة عدد الطلاب" placeholder="اختر باقة الطلاب" value={studentId} onChange={pick(setStudentId)}>
                {options.studentTiers.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </SelectField>

              <SelectField id="pr-hours" step="3" title="باقة ساعات الكورس" placeholder="اختر باقة الساعات" value={hoursId} onChange={pick(setHoursId)}>
                {options.hoursOptions.map((h) => <option key={h.id} value={h.id}>{h.label}</option>)}
              </SelectField>

              <button type="button" className="pr-submit" onClick={showPrice} disabled={!allChosen || quote.status === 'loading'}>
                {quote.status === 'loading' ? 'جاري جلب السعر...' : 'عرض السعر'}
              </button>
            </div>

            {/* ── النتيجة ── */}
            <div aria-live="polite">
              {quote.status === 'error' && <div className="pr-card pr-center pr-err" role="alert">{quote.error}</div>}

              {quote.status === 'done' && q && !q.enabled && (
                <div className="pr-card pr-center">صفحة الأسعار غير متاحة حالياً. تواصل معنا لمعرفة التفاصيل.</div>
              )}

              {quote.status === 'done' && q && q.enabled && (
                <div className={`pr-card pr-result ${q.available ? 'ready' : ''}`}>
                  {q.available ? (
                    <>
                      <span className="pr-result-label">السعر</span>
                      <div className="pr-price">{fmtPrice(q.price)}<small>{q.unitLabel}</small></div>
                    </>
                  ) : (
                    <p className="pr-hint">هذه الباقة غير متاحة حالياً. تواصل معنا وسنجد لك الأنسب.</p>
                  )}
                  {q.labels && (
                    <p className="pr-picked">{q.labels.courses} · {q.labels.students} · {q.labels.hours}</p>
                  )}
                  {q.note && <p className="pr-note">{q.note}</p>}
                  {q.contactUrl && (
                    <a className="pr-cta" href={q.contactUrl} target="_blank" rel="noopener noreferrer">تواصل معنا للاشتراك</a>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <style jsx global>{`
        .pr-page { min-height: 100vh; background: #0d0d0d; color: #f1f1f1; direction: rtl; font-family: 'Tajawal', -apple-system, 'Segoe UI', Tahoma, sans-serif; padding: 28px 16px 70px; }
        .pr-wrap { max-width: 560px; margin: 0 auto; }
        .pr-header { text-align: center; margin-bottom: 26px; }
        .pr-logo { width: 130px; height: auto; filter: drop-shadow(0 0 10px rgba(220,167,66,.35)); }
        .pr-title { margin: 10px 0 6px; color: #dca742; font-size: 2.2rem; font-weight: 900; }
        .pr-sub { margin: 0; color: #b5b5b5; font-size: 1rem; line-height: 1.7; }

        .pr-card { background: #111; border: 1px solid #2c2c2c; border-radius: 18px; padding: 22px; margin-bottom: 22px; }
        .pr-center { text-align: center; color: #cfcfcf; }
        .pr-err { color: #fca5a5; border-color: rgba(239,68,68,.45); }

        .pr-form { display: flex; flex-direction: column; gap: 20px; }
        .pr-field { display: flex; flex-direction: column; gap: 10px; }
        .pr-group-title { display: flex; align-items: center; gap: 10px; margin: 0; font-size: 1.05rem; font-weight: 800; color: #f1f1f1; }
        .pr-step { width: 26px; height: 26px; border-radius: 50%; background: rgba(220,167,66,.15); border: 1px solid rgba(220,167,66,.5); color: #dca742; display: inline-flex; align-items: center; justify-content: center; font-size: .85rem; }

        .pr-select-wrap { position: relative; }
        .pr-select-wrap::after { content: ''; position: absolute; left: 16px; top: 50%; width: 8px; height: 8px; margin-top: -6px; border-left: 2px solid #dca742; border-bottom: 2px solid #dca742; transform: rotate(-45deg); pointer-events: none; }
        .pr-select { width: 100%; appearance: none; -webkit-appearance: none; font-family: inherit; background: #1a1a1a; color: #f1f1f1; border: 1px solid #333; border-radius: 12px; padding: 12px 16px 12px 42px; font-size: 1rem; font-weight: 700; min-height: 48px; cursor: pointer; transition: border-color .2s; }
        .pr-select:hover { border-color: #dca742; }
        .pr-select:focus-visible, .pr-submit:focus-visible, .pr-cta:focus-visible { outline: 2px solid #dca742; outline-offset: 2px; }
        .pr-select option { background: #1a1a1a; color: #f1f1f1; }

        .pr-submit { font-family: inherit; margin-top: 4px; background: linear-gradient(180deg, #fceebb 0%, #dca742 100%); color: #111; border: none; border-radius: 12px; padding: 14px 20px; font-size: 1.1rem; font-weight: 900; cursor: pointer; min-height: 50px; transition: opacity .2s, transform .1s; }
        .pr-submit:active:not(:disabled) { transform: scale(.98); }
        .pr-submit:disabled { opacity: .4; cursor: not-allowed; }

        .pr-result { text-align: center; }
        .pr-result.ready { border: 2px solid #dca742; background: linear-gradient(145deg, #111, #1a1500); box-shadow: 0 0 36px rgba(220,167,66,.15); }
        .pr-result-label { color: #b5b5b5; font-weight: 700; font-size: .95rem; }
        .pr-price { display: flex; align-items: baseline; justify-content: center; flex-wrap: wrap; gap: 10px; color: #dca742; font-size: 3.4rem; font-weight: 900; line-height: 1.2; font-variant-numeric: tabular-nums; }
        .pr-price small { font-size: 1rem; color: #b5b5b5; font-weight: 700; }
        .pr-picked { margin: 8px 0 0; color: #cfcfcf; font-size: .95rem; line-height: 1.7; }
        .pr-hint { margin: 0; color: #cfcfcf; font-size: 1rem; line-height: 1.8; }
        .pr-note { margin: 14px 0 0; color: #b5b5b5; font-size: .9rem; line-height: 1.8; white-space: pre-line; }
        .pr-cta { display: inline-block; margin-top: 16px; background: linear-gradient(180deg, #fceebb 0%, #dca742 100%); color: #111; font-weight: 900; padding: 13px 26px; border-radius: 12px; font-size: 1.05rem; text-decoration: none; }

        @media (max-width: 600px) {
          .pr-title { font-size: 1.8rem; }
          .pr-price { font-size: 2.8rem; }
          .pr-card { padding: 16px; }
        }
      `}</style>
    </div>
  );
}
