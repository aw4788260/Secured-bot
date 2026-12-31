// pages/prices.js — صفحة الأسعار العامة (بدون تسجيل دخول)
// المدرس يختار: عدد الكورسات + عدد الطلاب + عدد ساعات الكورس → يظهر له السعر.
// كل الاختيارات والأسعار يحددها السوبر أدمن من /admin/super/pricing-plans.
import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import medaadLogo from '../styles/medaad-logo.png';
import {
  courseTierLabel,
  studentTierLabel,
  hoursLabel,
  getPlanPrice,
} from '../lib/teachers/pricingPlans';

const fmtPrice = (n) => Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

function ChoiceGroup({ step, title, options, value, onChange }) {
  return (
    <section className="pr-group">
      <h2 className="pr-group-title"><span className="pr-step">{step}</span>{title}</h2>
      <div className="pr-chips" role="radiogroup" aria-label={title}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={value === o.id}
            className={`pr-chip ${value === o.id ? 'on' : ''}`}
            onClick={() => onChange(o.id)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </section>
  );
}

export default function PricesPage() {
  const [state, setState] = useState({ loading: true, error: '', enabled: true, plans: null, contactUrl: '' });
  const [courseId, setCourseId] = useState(null);
  const [studentId, setStudentId] = useState(null);
  const [hoursId, setHoursId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/public/get-pricing-plans');
        const data = await res.json();
        if (cancelled) return;
        if (!res.ok || !data.success) throw new Error(data.error || 'failed');
        setState({ loading: false, error: '', enabled: data.enabled !== false, plans: data.plans || null, contactUrl: data.contactUrl || '' });
      } catch (_) {
        if (!cancelled) setState((p) => ({ ...p, loading: false, error: 'تعذر تحميل الأسعار حالياً، حاول مرة أخرى بعد قليل.' }));
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const { plans } = state;

  const courseOptions = useMemo(() => (plans ? plans.courseTiers.map((t) => ({ id: t.id, label: courseTierLabel(t) })) : []), [plans]);
  const studentOptions = useMemo(() => (plans ? plans.studentTiers.map((t) => ({ id: t.id, label: studentTierLabel(t) })) : []), [plans]);
  const hoursOptions = useMemo(() => (plans ? plans.hoursOptions.map((h) => ({ id: h.id, label: hoursLabel(h) })) : []), [plans]);

  const labelOf = (opts, id) => opts.find((o) => o.id === id)?.label || '';
  const allChosen = !!(courseId && studentId && hoursId);
  const price = allChosen ? getPlanPrice(plans, courseId, studentId, hoursId) : null;

  const missing = [
    !courseId && 'عدد الكورسات',
    !studentId && 'عدد الطلاب',
    !hoursId && 'عدد ساعات الكورس',
  ].filter(Boolean);

  const pickCell = (sId, hId) => { setStudentId(sId); setHoursId(hId); };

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
          <p className="pr-sub">اختر عدد الكورسات وعدد الطلاب وعدد ساعات الكورس لتعرف السعر.</p>
        </header>

        {state.loading && <div className="pr-card pr-center">جاري تحميل الأسعار...</div>}

        {!state.loading && state.error && <div className="pr-card pr-center pr-err" role="alert">{state.error}</div>}

        {!state.loading && !state.error && !state.enabled && (
          <div className="pr-card pr-center">صفحة الأسعار غير متاحة حالياً. تواصل معنا لمعرفة التفاصيل.</div>
        )}

        {!state.loading && !state.error && state.enabled && plans && (
          <>
            <ChoiceGroup step="1" title="عدد الكورسات" options={courseOptions} value={courseId} onChange={setCourseId} />
            <ChoiceGroup step="2" title="عدد الطلاب" options={studentOptions} value={studentId} onChange={setStudentId} />
            <ChoiceGroup step="3" title="عدد ساعات الكورس" options={hoursOptions} value={hoursId} onChange={setHoursId} />

            {/* ── النتيجة ── */}
            <div className={`pr-card pr-result ${allChosen && price !== null ? 'ready' : ''}`} aria-live="polite">
              {!allChosen && (
                <p className="pr-hint">اختر {missing.join(' و')} لعرض السعر.</p>
              )}

              {allChosen && price !== null && (
                <>
                  <span className="pr-result-label">السعر</span>
                  <div className="pr-price">{fmtPrice(price)}<small>{plans.unitLabel}</small></div>
                  <p className="pr-picked">
                    {labelOf(courseOptions, courseId)} · {labelOf(studentOptions, studentId)} · {labelOf(hoursOptions, hoursId)}
                  </p>
                </>
              )}

              {allChosen && price === null && (
                <>
                  <p className="pr-hint">هذه الباقة غير متاحة حالياً. تواصل معنا وسنجد لك الأنسب.</p>
                  <p className="pr-picked">
                    {labelOf(courseOptions, courseId)} · {labelOf(studentOptions, studentId)} · {labelOf(hoursOptions, hoursId)}
                  </p>
                </>
              )}

              {plans.note && allChosen && <p className="pr-note">{plans.note}</p>}

              {state.contactUrl && allChosen && (
                <a className="pr-cta" href={state.contactUrl} target="_blank" rel="noopener noreferrer">تواصل معنا للاشتراك</a>
              )}
            </div>

            {/* ── جدول كل الأسعار لشريحة الكورسات المختارة ── */}
            {courseId && (
              <section className="pr-card">
                <h2 className="pr-table-title">كل الأسعار — {labelOf(courseOptions, courseId)}</h2>
                <div className="pr-table-scroll">
                  <table className="pr-table">
                    <thead>
                      <tr>
                        <th scope="col">عدد الطلاب</th>
                        {plans.hoursOptions.map((h) => (
                          <th key={h.id} scope="col" className={hoursId === h.id ? 'on' : ''}>{hoursLabel(h)}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {plans.studentTiers.map((s) => (
                        <tr key={s.id} className={studentId === s.id ? 'on' : ''}>
                          <th scope="row">{studentTierLabel(s)}</th>
                          {plans.hoursOptions.map((h) => {
                            const p = getPlanPrice(plans, courseId, s.id, h.id);
                            const selected = studentId === s.id && hoursId === h.id;
                            return (
                              <td key={h.id} className={selected ? 'sel' : ''}>
                                {p === null ? <span className="pr-na">—</span> : (
                                  <button type="button" className="pr-cell" onClick={() => pickCell(s.id, h.id)}>{fmtPrice(p)}</button>
                                )}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="pr-unit">الأسعار بوحدة: {plans.unitLabel}</p>
              </section>
            )}
          </>
        )}
      </div>

      <style jsx global>{`
        .pr-page { min-height: 100vh; background: #0d0d0d; color: #f1f1f1; direction: rtl; font-family: 'Tajawal', -apple-system, 'Segoe UI', Tahoma, sans-serif; padding: 28px 16px 70px; }
        .pr-wrap { max-width: 760px; margin: 0 auto; }
        .pr-header { text-align: center; margin-bottom: 26px; }
        .pr-logo { width: 130px; height: auto; filter: drop-shadow(0 0 10px rgba(220,167,66,.35)); }
        .pr-title { margin: 10px 0 6px; color: #dca742; font-size: 2.2rem; font-weight: 900; }
        .pr-sub { margin: 0; color: #b5b5b5; font-size: 1rem; line-height: 1.7; }

        .pr-group { margin-bottom: 22px; }
        .pr-group-title { display: flex; align-items: center; gap: 10px; margin: 0 0 12px; font-size: 1.05rem; font-weight: 800; color: #f1f1f1; }
        .pr-step { width: 26px; height: 26px; border-radius: 50%; background: rgba(220,167,66,.15); border: 1px solid rgba(220,167,66,.5); color: #dca742; display: inline-flex; align-items: center; justify-content: center; font-size: .85rem; }
        .pr-chips { display: flex; flex-wrap: wrap; gap: 10px; }
        .pr-chip { font-family: inherit; background: #1a1a1a; color: #e5e5e5; border: 1px solid #333; border-radius: 12px; padding: 12px 18px; font-size: 1rem; font-weight: 700; cursor: pointer; transition: all .2s; min-height: 46px; }
        .pr-chip:hover { border-color: #dca742; }
        .pr-chip:focus-visible, .pr-cell:focus-visible, .pr-cta:focus-visible { outline: 2px solid #dca742; outline-offset: 2px; }
        .pr-chip.on { background: linear-gradient(180deg, #fceebb 0%, #dca742 100%); color: #111; border-color: #dca742; box-shadow: 0 6px 18px rgba(220,167,66,.25); }

        .pr-card { background: #111; border: 1px solid #2c2c2c; border-radius: 18px; padding: 22px; margin-bottom: 22px; }
        .pr-center { text-align: center; color: #cfcfcf; }
        .pr-err { color: #fca5a5; border-color: rgba(239,68,68,.45); }

        .pr-result { text-align: center; border: 1px dashed #4a3b14; }
        .pr-result.ready { border: 2px solid #dca742; background: linear-gradient(145deg, #111, #1a1500); box-shadow: 0 0 36px rgba(220,167,66,.15); }
        .pr-result-label { color: #b5b5b5; font-weight: 700; font-size: .95rem; }
        .pr-price { display: flex; align-items: baseline; justify-content: center; flex-wrap: wrap; gap: 10px; color: #dca742; font-size: 3.4rem; font-weight: 900; line-height: 1.2; font-variant-numeric: tabular-nums; }
        .pr-price small { font-size: 1rem; color: #b5b5b5; font-weight: 700; }
        .pr-picked { margin: 8px 0 0; color: #cfcfcf; font-size: .95rem; line-height: 1.7; }
        .pr-hint { margin: 0; color: #cfcfcf; font-size: 1rem; line-height: 1.8; }
        .pr-note { margin: 14px 0 0; color: #b5b5b5; font-size: .9rem; line-height: 1.8; white-space: pre-line; }
        .pr-cta { display: inline-block; margin-top: 16px; background: linear-gradient(180deg, #fceebb 0%, #dca742 100%); color: #111; font-weight: 900; padding: 13px 26px; border-radius: 12px; font-size: 1.05rem; }

        .pr-table-title { margin: 0 0 14px; color: #dca742; font-size: 1.05rem; font-weight: 800; }
        .pr-table-scroll { overflow-x: auto; -webkit-overflow-scrolling: touch; }
        .pr-table { width: 100%; border-collapse: collapse; min-width: 420px; font-size: .95rem; }
        .pr-table th, .pr-table td { padding: 11px 8px; border-bottom: 1px solid #262626; text-align: center; }
        .pr-table thead th { color: #dca742; font-weight: 800; font-size: .85rem; white-space: nowrap; }
        .pr-table tbody th { text-align: right; color: #cfcfcf; font-weight: 700; white-space: nowrap; }
        .pr-table thead th.on { background: rgba(220,167,66,.12); }
        .pr-table tbody tr.on th { color: #dca742; }
        .pr-table td { font-variant-numeric: tabular-nums; }
        .pr-table td.sel { background: rgba(220,167,66,.2); }
        .pr-cell { font-family: inherit; background: none; border: none; color: #f1f1f1; font-weight: 800; font-size: 1rem; cursor: pointer; padding: 6px 10px; border-radius: 8px; }
        .pr-cell:hover { background: rgba(220,167,66,.15); }
        .pr-table td.sel .pr-cell { color: #dca742; }
        .pr-na { color: #666; }
        .pr-unit { margin: 12px 0 0; color: #8a8a8a; font-size: .8rem; }

        @media (max-width: 600px) {
          .pr-title { font-size: 1.8rem; }
          .pr-price { font-size: 2.8rem; }
          .pr-chip { flex: 1 1 calc(50% - 10px); padding: 12px 10px; }
          .pr-card { padding: 16px; }
        }
      `}</style>
    </div>
  );
}
