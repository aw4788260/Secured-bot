// pages/api/public/get-plan-price.js
// ============================================================
// 💰 عام (بدون تسجيل دخول): سعر اختيار واحد لصفحة /prices
// ============================================================
// GET /api/public/get-plan-price?courses=5&studentTierId=s2&hoursId=h40
// - يرجّع سعر الاختيار المحدد فقط (مش جدول الأسعار كله).
// - courses: رقم صحيح (عدد الكورسات) — السيرفر هو اللي يحدد شريحته.
// - studentTierId / hoursId: معرّفات الباقات اللي رجعت من /api/public/get-pricing-plans.
// - لو الباقة غير متاحة: success=true و available=false (مفيش سعر).
// - زر التواصل من support_whatsapp ولا يُرجَع إلا لو رابط http(s) سليم.
// - مغطّى بسقف الـ IP الخاص بـ /api/public/ في rateLimitPolicies.js.
// ============================================================
import { getSettings } from '../../../lib/cache/appSettingsCache';
import { PRICING_PLANS_KEY, PRICING_PLANS_LIMITS, normalizePricingPlans, lookupSelectionPrice } from '../../../lib/teachers/pricingPlans';

const ID_RE = /^[A-Za-z0-9_-]{1,24}$/;

function safeHttpUrl(raw) {
  if (typeof raw !== 'string') return '';
  const s = raw.trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : '';
  } catch (_) {
    return '';
  }
}

const one = (v) => (Array.isArray(v) ? v[0] : v);

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method Not Allowed' });

  const coursesRaw = String(one(req.query.courses) ?? '').trim();
  const studentTierId = String(one(req.query.studentTierId) ?? '').trim();
  const hoursId = String(one(req.query.hoursId) ?? '').trim();

  const courses = /^\d{1,7}$/.test(coursesRaw) ? Number(coursesRaw) : NaN;
  if (!Number.isInteger(courses) || courses < 1 || courses > PRICING_PLANS_LIMITS.maxCount || !ID_RE.test(studentTierId) || !ID_RE.test(hoursId)) {
    return res.status(400).json({ error: 'اختيار غير صالح' });
  }

  try {
    const settings = await getSettings([PRICING_PLANS_KEY, 'support_whatsapp']);
    const { value: plans } = normalizePricingPlans(settings[PRICING_PLANS_KEY], { strict: false });

    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=60');

    if (!plans.enabled) return res.status(200).json({ success: true, enabled: false });

    const result = lookupSelectionPrice(plans, courses, studentTierId, hoursId);
    if (!result.found) return res.status(400).json({ error: 'اختيار غير صالح' });

    return res.status(200).json({
      success: true,
      enabled: true,
      available: result.price !== null,
      price: result.price,
      unitLabel: plans.unitLabel,
      note: plans.note || '',
      labels: result.labels,
      contactUrl: safeHttpUrl(settings['support_whatsapp']),
    });
  } catch (err) {
    console.error('Public Plan Price Error:', err);
    return res.status(500).json({ error: 'فشل جلب السعر' });
  }
}
