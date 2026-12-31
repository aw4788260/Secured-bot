// pages/api/public/get-pricing-plans.js
// ============================================================
// 💰 عام (بدون تسجيل دخول): خيارات القوائم المنسدلة لصفحة /prices
// ============================================================
// - بيرجّع القوائم فقط (أعداد الكورسات 1 2 3 ... / باقات الطلاب / باقات الساعات) — بدون أي أسعار.
// - السعر نفسه بيتجاب لاختيار واحد فقط من /api/public/get-plan-price.
// - الإعدادات تُقرأ من app_settings (مفتاح pricing_plans) ويُرجَع الافتراضي لو لم تُحفظ بعد.
// - لو السوبر أدمن عطّل الصفحة نرجّع { enabled: false } فقط.
// - مغطّى تلقائياً بسقف الـ IP الخاص بـ /api/public/ في rateLimitPolicies.js.
// ============================================================
import { getSettings } from '../../../lib/cache/appSettingsCache';
import { PRICING_PLANS_KEY, normalizePricingPlans, buildPlanOptions } from '../../../lib/teachers/pricingPlans';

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

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method Not Allowed' });

  try {
    const settings = await getSettings([PRICING_PLANS_KEY, 'support_whatsapp']);
    const { value: plans } = normalizePricingPlans(settings[PRICING_PLANS_KEY], { strict: false });

    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=60');

    if (!plans.enabled) return res.status(200).json({ success: true, enabled: false });

    // contactUrl: رابط الدعم الفني (support_whatsapp) — بيظهر للمدرس لو اختار "غير ذلك"، ولا يُرجَع إلا لو رابط http(s) سليم.
    return res.status(200).json({
      success: true,
      enabled: true,
      options: buildPlanOptions(plans),
      contactUrl: safeHttpUrl(settings['support_whatsapp']),
    });
  } catch (err) {
    console.error('Public Pricing Plans Error:', err);
    return res.status(500).json({ error: 'فشل جلب خيارات الأسعار' });
  }
}
