// lib/media/uploadSessionLedger.js
// ===================================================================
// 🔒 سجل جلسات رفع Bunny: (GUID ← المعلم الذي أنشأ الجلسة)
// ===================================================================
// المشكلة: create-upload-session كان يتحقق من ملكية الفصل ثم "ينسى" من أنشأ
// الـ GUID. فكان confirm-upload يكتفي بالتأكد أن الفيديو موجود في مكتبة Bunny
// (مشتركة بين كل المدرسين) ⇒ من عرف GUID جلسة رفع لم تُحفظ بعد (أو فيديو يتيم)
// يقدر يؤكده باسمه. وcancel-upload كان يحذف أي GUID بلا صف في الداتابيز.
//
// الحل: تسجيل الجلسة عند إنشائها (باسم المعلم المصادَق عليه)، ثم لا يقبل
// confirm/cancel إلا GUID مسجَّلاً لنفس المعلم.
//
// دورة حياة السجل (لا يحتاج cron):
//   - يُنشأ عند create-upload-session.
//   - يُحذف فور نجاح confirm-upload (releaseUploadSession) — لأن الملكية تصبح مسجّلة
//     بشكل دائم في صف الفيديو نفسه (videos) ويحميها فحص bunnyIdBelongsToOtherTeacher.
//   - يُحذف عند cancel-upload.
//   - الجلسات المهجورة (التطبيق أُغلق ولم يؤكد/يلغِ) تُنظَّف تلقائياً: كل جلسة جديدة تحذف
//     السجلات الأقدم من 3 أيام (أقصى صلاحية لتوقيع الرفع 48 ساعة).
//
// فترة سماح اختيارية للجلسات التي بدأت "قبل" النشر (تطبيقات برفع جارٍ):
//   UPLOAD_LEDGER_GRACE_UNTIL=2026-12-02T00:00:00Z
// حتى هذا التاريخ تُقبل الـ GUIDs غير المسجَّلة (السلوك القديم). بعده: صارم.
// غير مضبوطة = صارم فوراً.
// ===================================================================

import { supabase } from '../core/supabaseClient';

const TABLE = 'bunny_upload_sessions';
const STALE_AFTER_MS = 3 * 24 * 60 * 60 * 1000; // أقصى صلاحية لتوقيع الرفع 48 ساعة + هامش

function graceActive() {
  const until = Date.parse(process.env.UPLOAD_LEDGER_GRACE_UNTIL || '');
  return Number.isFinite(until) && Date.now() < until;
}

function isMissingTable(err) {
  return !!err && (err.code === '42P01' || err.code === 'PGRST205' || /does not exist|schema cache/i.test(err.message || ''));
}

/** يسجّل جلسة رفع جديدة باسم المعلم. يرجع { ok } أو { ok:false, error } */
export async function recordUploadSession({ bunnyVideoId, teacherId, chapterId }) {
  const { error } = await supabase.from(TABLE).insert({
    bunny_video_id: String(bunnyVideoId),
    teacher_id: String(teacherId),
    chapter_id: chapterId === null || chapterId === undefined ? null : String(chapterId),
  });
  if (error) {
    if (isMissingTable(error)) {
      console.error('🚨 [uploadSessionLedger] جدول bunny_upload_sessions غير موجود — شغّل sql/2026-11-29_bunny_upload_sessions.sql في Supabase');
    }
    return { ok: false, error };
  }

  // 🧹 تنظيف تلقائي للجلسات المهجورة (best effort — لا يؤثر على نجاح التسجيل)
  try {
    await supabase.from(TABLE).delete().lt('created_at', new Date(Date.now() - STALE_AFTER_MS).toISOString());
  } catch { /* غير حرج */ }

  return { ok: true };
}

/** هل هذا الـ GUID محفوظ فعلاً في videos ولدى هذا المعلم فقط؟ (إعادة محاولة confirm بعد حذف السجل) */
async function videoAlreadySavedByTeacher(bunnyVideoId, teacherId) {
  const { data, error } = await supabase
    .from('videos')
    .select('id, chapters ( subjects ( courses ( teacher_id ) ) )')
    .eq('bunny_video_id', String(bunnyVideoId))
    .limit(50);
  if (error || !data || data.length === 0) return false;
  return data.every((v) => {
    const t = v.chapters?.subjects?.courses?.teacher_id;
    return t !== null && t !== undefined && String(t) === String(teacherId);
  });
}

/**
 * هل هذا الـ GUID من جلسة رفع أنشأها هذا المعلم؟
 * @returns {{ok: true, grace?: boolean} | {ok: false, reason: 'other_teacher' | 'no_session' | 'ledger_error'}}
 */
export async function checkUploadSessionOwner(bunnyVideoId, teacherId) {
  const { data, error } = await supabase
    .from(TABLE)
    .select('teacher_id')
    .eq('bunny_video_id', String(bunnyVideoId))
    .limit(1);

  if (error) {
    if (isMissingTable(error)) console.error('🚨 [uploadSessionLedger] جدول bunny_upload_sessions غير موجود');
    return graceActive() ? { ok: true, grace: true } : { ok: false, reason: 'ledger_error' };
  }

  const row = data?.[0];
  if (row) {
    return String(row.teacher_id) === String(teacherId) ? { ok: true } : { ok: false, reason: 'other_teacher' };
  }

  // لا سجل: قد يكون الفيديو أُكِّد فعلاً (السجل يُحذف بعد التأكيد) وهذه إعادة محاولة لطلب ضاع رده.
  // مسموح فقط إن كان الفيديو محفوظاً لدى هذا المعلم نفسه — لا يمنح أي قدرة جديدة.
  if (await videoAlreadySavedByTeacher(bunnyVideoId, teacherId)) return { ok: true, saved: true };

  return graceActive() ? { ok: true, grace: true } : { ok: false, reason: 'no_session' };
}

/** حذف سجل الجلسة (بعد نجاح confirm، أو بعد الإلغاء/الفشل) — best effort */
export async function releaseUploadSession(bunnyVideoId) {
  try {
    await supabase.from(TABLE).delete().eq('bunny_video_id', String(bunnyVideoId));
  } catch { /* غير حرج */ }
}
