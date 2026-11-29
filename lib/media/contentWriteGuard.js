// lib/media/contentWriteGuard.js
// ===================================================================
// 🔒 حارس كتابة المحتوى (create/update) وربط فيديوهات Bunny
// ===================================================================
// المشكلة التي يغلقها (mass assignment):
//   content.js كان يمرّر data القادمة من العميل كما هي إلى Supabase ⇒ مدرس يقدر
//   يضبط bunny_video_id على أي GUID (ثم يحذفه فيُدمَّر فيديو مدرس آخر من Bunny،
//   أو يعيد نشره في كورسه)، أو file_path على مسار غريب، أو teacher_id.
// ===================================================================

import { supabase } from '../core/supabaseClient';
import { resolveStorageFile } from './safeStoragePath';

// حقول لا يحددها إلا السيرفر (لا الويب ولا التطبيق يرسلانها في create/update)
const SERVER_ONLY_FIELDS = {
  videos: ['bunny_video_id', 'encoding_status'],
  courses: ['teacher_id'],
};

/** يحذف الحقول المحجوزة للسيرفر (+ id في الإنشاء) من كائن البيانات — in place */
export function stripServerOnlyFields(type, obj, { isCreate = false } = {}) {
  if (!obj || typeof obj !== 'object') return obj;
  for (const f of SERVER_ONLY_FIELDS[type] || []) delete obj[f];
  if (isCreate) delete obj.id;
  return obj;
}

/**
 * file_path لملف PDF: لازم اسم مسطّح لملف موجود فعلاً في storage/pdfs،
 * وغير مرتبط بكورس مدرس آخر. (التطبيق يرسله بعد /upload — لذلك نتحقق ولا نحذف)
 */
export async function validatePdfFilePath(teacherId, filePath, { skipOwnership = false } = {}) {
  if (!resolveStorageFile('pdfs', filePath)) {
    return { ok: false, error: 'ملف الـ PDF غير موجود على السيرفر. أعد رفعه.' };
  }
  if (skipOwnership) return { ok: true };

  const { data, error } = await supabase
    .from('pdfs')
    .select('id, chapters ( subjects ( courses ( teacher_id ) ) )')
    .eq('file_path', filePath)
    .limit(50);
  if (error) return { ok: false, error: 'تعذر التحقق من الملف.' };

  const usedByOther = (data || []).some((r) => {
    const t = r.chapters?.subjects?.courses?.teacher_id;
    return t === null || t === undefined || String(t) !== String(teacherId);
  });
  return usedByOther ? { ok: false, error: 'هذا الملف مرتبط بمحتوى آخر ولا يمكن استخدامه.' } : { ok: true };
}

/**
 * هل هذا الـ GUID مسجَّل بالفعل لدى مدرس آخر؟ (يمنع خطف/إعادة نشر/العبث بفيديوهات الغير)
 * أي خطأ في الاستعلام = true (fail-closed).
 */
export async function bunnyIdBelongsToOtherTeacher(bunnyVideoId, teacherId) {
  const { data, error } = await supabase
    .from('videos')
    .select('id, chapters ( subjects ( courses ( teacher_id ) ) )')
    .eq('bunny_video_id', bunnyVideoId)
    .limit(50);
  if (error) return true;
  return (data || []).some((v) => {
    const t = v.chapters?.subjects?.courses?.teacher_id;
    return t === null || t === undefined || String(t) !== String(teacherId);
  });
}
