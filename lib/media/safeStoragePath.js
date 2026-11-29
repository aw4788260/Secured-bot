// lib/media/safeStoragePath.js
// ===================================================================
// 🔒 حارس مسارات التخزين (storage/*) — يمنع Path Traversal نهائياً
// ===================================================================
// يُستخدم في كل نقطة تقرأ ملفاً من القرص باسم يأتي من المستخدم أو من قاعدة بيانات
// يستطيع مستخدم تعديلها (file-proxy / get-image / get-pdf).
//
// القاعدة: لا نثق في الاسم، ولا نثق في path.join وحده.
//   1) الاسم يجب أن يكون اسم ملف "مسطّح" (بدون / أو \ أو أحرف تحكم أو نقطة في أوله)
//   2) نحلّ المسار الحقيقي (realpath) — يكشف الـ symlinks
//   3) نتأكد أن المسار الحقيقي داخل مجلد النوع المطلوب فقط، وأنه ملف عادي
// ===================================================================

import fs from 'fs';
import path from 'path';

// المجلدات المسموح بقراءتها عبر هذه الدالة (قائمة بيضاء)
const ALLOWED_DIRS = new Set(['receipts', 'pdfs', 'exam_images']);

/**
 * هل الاسم اسم ملف مسطّح وآمن؟ (لا يفحص وجود الملف)
 */
export function isSafeFilename(name) {
  return (
    typeof name === 'string' &&
    name.length > 0 &&
    name.length <= 255 &&
    !name.startsWith('.') &&            // يمنع .env و .. و الملفات المخفية
    !/[\\/\x00-\x1f]/.test(name) &&      // يمنع / و \ وأحرف التحكم (بما فيها NUL)
    path.basename(name) === name
  );
}

/**
 * يرجع المسار الحقيقي للملف داخل storage/<type>/ أو null إن كان غير آمن/غير موجود.
 */
export function resolveStorageFile(type, filename) {
  if (typeof type !== 'string' || !ALLOWED_DIRS.has(type)) return null;
  if (!isSafeFilename(filename)) return null;

  try {
    const baseDir = fs.realpathSync(path.join(process.cwd(), 'storage', type));
    const realFile = fs.realpathSync(path.join(baseDir, filename));

    // لازم يكون الملف داخل المجلد فعلاً (يغلق أي هروب عبر symlink)
    if (!realFile.startsWith(baseDir + path.sep)) return null;
    if (!fs.statSync(realFile).isFile()) return null;

    return realFile;
  } catch {
    return null; // غير موجود / لا صلاحية → نفس النتيجة
  }
}
