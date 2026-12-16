// 🪟 نقطة نهاية جديدة بالكامل — بديل Firebase Crashlytics لنسخة Windows.
// الـ Flutter يرسل لها من core/services/crash_reporter.dart.
//
// ⚠️ محتاج جدول جديد في Supabase قبل ما تشتغل (شغّل مرة واحدة):
//
//   create table client_error_reports (
//     id bigint generated always as identity primary key,
//     user_id bigint references users(id) on delete set null,
//     platform text not null default 'windows',
//     app_version text,
//     fatal boolean not null default false,
//     message text,
//     reason text,
//     stack text,
//     breadcrumbs jsonb,
//     custom_keys jsonb,
//     occurred_at timestamptz,
//     created_at timestamptz not null default now()
//   );
//   create index client_error_reports_created_at_idx on client_error_reports (created_at desc);
//
import { supabase } from '../../../../lib/core/supabaseClient';
import jwt from 'jsonwebtoken';
import { isWindowsAppRequest } from '../../../../lib/auth/authHelperWindows';

const clip = (v, max) => (typeof v === 'string' ? v.slice(0, max) : v);

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, message: 'Method not allowed' });
  }

  if (!isWindowsAppRequest(req)) {
    return res.status(403).json({ success: false, message: 'Invalid app signature' });
  }

  // فحص ناعم: المستخدم مش شرط يكون مسجّل دخول (ممكن الخطأ يحصل قبل تسجيل
  // الدخول)، فلو مفيش توكن صالح نسجّل التقرير من غير user_id.
  let userId = null;
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const decoded = jwt.verify(authHeader.split(' ')[1], process.env.JWT_SECRET);
      userId = decoded?.userId || null;
    } catch (e) {
      // توكن غير صالح/منتهي — يُسجَّل بدون user_id
    }
  }

  const body = req.body || {};
  if (!body.message) {
    return res.status(400).json({ success: false, message: 'Missing message' });
  }

  try {
    const breadcrumbs = Array.isArray(body.breadcrumbs) ? body.breadcrumbs.slice(0, 30) : [];
    const customKeys = (body.custom_keys && typeof body.custom_keys === 'object') ? body.custom_keys : {};

    const { error } = await supabase.from('client_error_reports').insert({
      user_id: userId,
      platform: 'windows',
      app_version: clip(body.app_version, 50) || null,
      fatal: body.fatal === true,
      message: clip(body.message, 1000),
      reason: clip(body.reason, 500) || null,
      stack: clip(body.stack, 6000) || null,
      breadcrumbs,
      custom_keys: customKeys,
      occurred_at: body.occurred_at || new Date().toISOString(),
    });

    if (error) throw error;

    return res.status(200).json({ success: true });
  } catch (err) {
    // فشل التسجيل نفسه مش لازم يوصّل خطأ كبير للعميل — بس نسجّله في اللوج
    // السيرفري العادي (مش فايدة نرجّعه كـ 500 ونخلي العميل يعيد المحاولة).
    console.error('[windows/report-client-error] insert failed:', err.message);
    return res.status(200).json({ success: false });
  }
}
