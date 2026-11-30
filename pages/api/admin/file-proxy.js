import fs from 'fs';
import path from 'path';
import { supabase } from '../../../lib/core/supabaseClient';
import { verifyDashboardSession } from '../../../lib/auth/dashboardHelper';
import { checkUserAccess } from '../../../lib/auth/authHelper';
import { verifyTeacher } from '../../../lib/teachers/teacherAuth'; // 📱 مدرس/مشرف عبر التطبيق (Bearer)
import { checkFlashcardImageAccess } from '../../../lib/access/flashcardAccess'; // 🗂️ حماية صور الفلاش كاردس
import { isSafeFilename, resolveStorageFile } from '../../../lib/media/safeStoragePath';

// ===================================================================
// 🔒 file-proxy — تقديم ملفات storage/{receipts,pdfs,exam_images}
// ===================================================================
// الطبقات (بالترتيب):
//   1) مصادقة: كوكي الداشبورد (مدرس/سوبر أدمن) أو توكن التطبيق + بصمة الجهاز
//   2) تحقق من المدخلات: type من قائمة بيضاء، filename اسم مسطّح (لا Path Traversal)
//   3) تحقق من الملكية/الاشتراك لهذا الملف تحديداً:
//        - سوبر أدمن: كل شيء
//        - مدرس: فقط ملفات كورساته (وإيصالات طلبات كورساته)
//        - طالب (تطبيق): فقط ما يملك وصولاً إليه (pdf/exam/flashcard) أو إيصاله هو
//   4) مسار حقيقي (realpath) داخل المجلد المسموح فقط
//   5) Cache-Control خاص (private) — لا يُخزَّن في CDN/بروكسي مشترك
// أي رفض بعد المصادقة يرجع 404 (لا نؤكد وجود ملفات الآخرين).
// ===================================================================

export const config = {
  api: { responseLimit: false, externalResolver: true },
};

const VALID_TYPES = ['receipts', 'pdfs', 'exam_images'];
const MAX_REFS = 50; // أقصى عدد صفوف مرجعية نفحصها لنفس الملف (الملفات المنسوخة تتكرر)
const FRESH_UPLOAD_WINDOW_MS = 24 * 60 * 60 * 1000; // صورة غير مرتبطة بأي سؤال: تُخدم فقط خلال 24 ساعة من رفعها

const MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.pdf': 'application/pdf',
};

const sameId = (a, b) => a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);

// ───────────────────────────────────────────────────────────────────
// 👨‍🏫 صلاحية قراءة الملف من الداشبورد
// ───────────────────────────────────────────────────────────────────
async function dashboardCanRead(user, type, filename, realPath) {
  if (user.isSuperAdmin) return true;
  const teacherId = user.teacherId;
  if (!teacherId) return false;

  // 🧾 إيصال: لازم يكون ضمن طلب اشتراك موجّه لهذا المدرس (نفس فلتر requests.js)
  if (type === 'receipts') {
    const { data, error } = await supabase
      .from('subscription_requests')
      .select('id')
      .eq('payment_file_path', filename)
      .eq('teacher_id', teacherId)
      .limit(1);
    return !error && !!data?.length;
  }

  // 📄 PDF: ملف → فصل → مادة → كورس → المدرس
  if (type === 'pdfs') {
    const { data, error } = await supabase
      .from('pdfs')
      .select('id, chapters ( subjects ( courses ( teacher_id ) ) )')
      .eq('file_path', filename)
      .limit(MAX_REFS);
    if (error) return false; // فشل الاستعلام = رفض
    return (data || []).some((r) => sameId(r.chapters?.subjects?.courses?.teacher_id, teacherId));
  }

  // 🖼️ صورة (سؤال امتحان أو بطاقة فلاش كارد)
  const [q, f, b] = await Promise.all([
    supabase.from('questions').select('exams ( subjects ( courses ( teacher_id ) ) )').eq('image_file_id', filename).limit(MAX_REFS),
    supabase.from('flashcards').select('flashcard_decks ( subjects ( courses ( teacher_id ) ) )').eq('front_image_file_id', filename).limit(MAX_REFS),
    supabase.from('flashcards').select('flashcard_decks ( subjects ( courses ( teacher_id ) ) )').eq('back_image_file_id', filename).limit(MAX_REFS),
  ]);
  if (q.error || f.error || b.error) return false; // فشل الاستعلام = رفض

  const owners = [
    ...(q.data || []).map((r) => r.exams?.subjects?.courses?.teacher_id),
    ...(f.data || []).map((r) => r.flashcard_decks?.subjects?.courses?.teacher_id),
    ...(b.data || []).map((r) => r.flashcard_decks?.subjects?.courses?.teacher_id),
  ];

  if (owners.length === 0) {
    // غير مرتبطة بأي سؤال/بطاقة: غالباً صورة رُفعت للتو ولم يُحفظ الامتحان بعد (معاينة المحرر).
    // نسمح فقط إن كانت حديثة؛ الصور اليتيمة القديمة لا تُخدم لأحد غير السوبر أدمن.
    try { return Date.now() - fs.statSync(realPath).mtimeMs < FRESH_UPLOAD_WINDOW_MS; } catch { return false; }
  }
  return owners.some((o) => sameId(o, teacherId));
}

// ───────────────────────────────────────────────────────────────────
// 📱 صلاحية قراءة الملف من التطبيق (توكن + بصمة جهاز تم التحقق منهما قبل الوصول هنا)
// ───────────────────────────────────────────────────────────────────
async function appCanRead(req, type, filename) {
  // 🧾 الإيصال: (1) صاحب الطلب (2) مدرس/مشرف الطلب عبر التطبيق — تطبيق المدرس
  //    (student_requests_screen) يعرض الإيصالات من هنا بتوكن Bearer.
  if (type === 'receipts') {
    const userId = req.headers['x-user-id'];
    if (!userId) return false;

    const { data: rows, error } = await supabase
      .from('subscription_requests')
      .select('id, user_id, teacher_id, requested_data')
      .eq('payment_file_path', filename)
      .limit(MAX_REFS);
    if (error || !rows?.length) return false;

    // 1) الطالب صاحب الطلب
    if (rows.some((r) => sameId(r.user_id, userId))) return true;

    // 2) مدرس أو مشرف (moderator) — نفس مصادقة teacher/students.js
    const auth = await verifyTeacher(req);
    if (auth.error) return false;
    const tid = auth.teacherId;
    if (rows.some((r) => sameId(r.teacher_id, tid))) return true;

    // 3) طلبات قديمة بلا teacher_id: نفس fallback الموجود في mode=requests
    //    (نطابق عبر عناصر الطلب: كورس/مادة يملكها هذا المدرس)
    const legacy = rows.filter((r) => r.teacher_id === null || r.teacher_id === undefined);
    if (!legacy.length) return false;

    const { data: myCourses } = await supabase.from('courses').select('id').eq('teacher_id', tid);
    const myCourseIds = (myCourses || []).map((c) => c.id);
    if (!myCourseIds.length) return false;
    const { data: mySubjects } = await supabase.from('subjects').select('id').in('course_id', myCourseIds);
    const mySubjectIds = (mySubjects || []).map((s) => s.id);

    return legacy.some((r) =>
      (Array.isArray(r.requested_data) ? r.requested_data : []).some((item) =>
        (item?.type === 'course' && myCourseIds.some((id) => sameId(id, item.id))) ||
        (item?.type === 'subject' && mySubjectIds.some((id) => sameId(id, item.id)))
      )
    );
  }

  // 📄 PDF: نفس فحص الاشتراك الذي يستخدمه get-pdf
  if (type === 'pdfs') {
    const { data, error } = await supabase.from('pdfs').select('id').eq('file_path', filename).limit(10);
    if (error) return false;
    for (const row of data || []) {
      if (await checkUserAccess(req, row.id, 'pdf')) return true;
    }
    return false;
  }

  // 🖼️ صورة سؤال: نفس فحص get-image (وصول للامتحان) — ثم الفلاش كارد
  const { data: qs, error: qErr } = await supabase.from('questions').select('exam_id').eq('image_file_id', filename).limit(10);
  if (qErr) return false;
  if (qs?.length) {
    for (const row of qs) {
      if (await checkUserAccess(req, row.exam_id, 'exam')) return true;
    }
    return false;
  }
  const fc = await checkFlashcardImageAccess(req, filename);
  return fc.referenced && fc.allowed; // صورة غير مرتبطة بأي شيء لا تُخدم لطالب
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).send('Method Not Allowed');
  }

  // ── 1) المصادقة ─────────────────────────────────────────────────
  // أ) الداشبورد (كوكي admin_session) — نفس المنطق المركزي لباقي الـ APIs
  const session = await verifyDashboardSession(req);
  const dashboardUser = session.error ? null : session.user;

  // ب) التطبيق (توكن + بصمة الجهاز + App Check)
  if (!dashboardUser) {
    const appOk = await checkUserAccess(req);
    if (!appOk) return res.status(403).send('Forbidden: Access Denied');
  }
  const actor = dashboardUser ? `dashboard:${dashboardUser.id}` : `app:${req.headers['x-user-id']}`;

  // ── 2) المدخلات ─────────────────────────────────────────────────
  const { type, filename } = req.query;
  if (typeof type !== 'string' || typeof filename !== 'string' || !VALID_TYPES.includes(type)) {
    return res.status(400).send('Invalid request');
  }
  if (!isSafeFilename(filename)) {
    console.warn(`🚨 [file-proxy] unsafe filename blocked | actor=${actor} | type=${type} | filename=${JSON.stringify(filename).slice(0, 120)}`);
    return res.status(400).send('Invalid request');
  }

  // ── 3) المسار الحقيقي داخل المجلد المسموح فقط ───────────────────
  const realPath = resolveStorageFile(type, filename);
  if (!realPath) return res.status(404).send('File not found');

  // ── 4) الملكية / الاشتراك لهذا الملف تحديداً ────────────────────
  let allowed = false;
  try {
    allowed = dashboardUser
      ? await dashboardCanRead(dashboardUser, type, filename, realPath)
      : await appCanRead(req, type, filename);
  } catch (err) {
    console.error(`❌ [file-proxy] authorization error | actor=${actor} | ${err.message}`);
    allowed = false; // أي خطأ = رفض
  }
  if (!allowed) {
    console.warn(`⛔ [file-proxy] not allowed | actor=${actor} | type=${type} | filename=${filename}`);
    return res.status(404).send('File not found'); // 404 لا 403: لا نؤكد وجود ملفات الآخرين
  }

  // ── 5) الإرسال ──────────────────────────────────────────────────
  const ext = path.extname(filename).toLowerCase();
  const contentType = MIME[ext];

  res.setHeader('Content-Type', contentType || 'application/octet-stream');
  if (!contentType) res.setHeader('Content-Disposition', 'attachment'); // امتداد غير معروف: تنزيل لا عرض
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // 🔒 كان public+immutable سنة: أي CDN/بروكسي مشترك كان يمكنه تقديم إيصالات/ملفات خاصة بلا مصادقة
  res.setHeader('Cache-Control', type === 'exam_images' ? 'private, max-age=86400' : 'private, no-store');

  try { res.setHeader('Content-Length', fs.statSync(realPath).size); } catch { /* غير حرج */ }

  const stream = fs.createReadStream(realPath);
  stream.on('error', (e) => {
    console.error(`❌ [file-proxy] stream error: ${e.message}`);
    if (!res.headersSent) res.status(500).end();
    else res.destroy();
  });
  stream.pipe(res);
}
