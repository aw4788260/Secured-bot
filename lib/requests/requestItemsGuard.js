// lib/requests/requestItemsGuard.js
// ===================================================================
// 🔒 حارس عناصر طلبات الاشتراك (subscription_requests.requested_data)
// ===================================================================
// المشكلة التي يغلقها:
//   - request-course.js كان يثق في id/type/price/title القادمة من العميل، ويحدد
//     المدرس من "أول عنصر" فقط ⇒ يمكن لطلب أن يحمل كورسات مدرسين مختلفين.
//   - الموافقة (ويب + تطبيق) كانت تمنح "كل" العناصر دون التحقق أنها تخص
//     المدرس الموافق ⇒ دخول لمحتوى مدرس آخر (فيديوهات + PDFs) دون دفع له.
//
// الحل في طبقتين:
//   1) normalizeCart: عند إنشاء الطلب نعيد بناء السلة من قاعدة البيانات
//      (عنوان/سعر حقيقيان) ونفرض نفس قاعدة التطبيق: كورس كامل واحد، أو مواد
//      من كورس واحد فقط — ولا خلط.
//   2) findForeignGrantItems: عند الموافقة لا نمنح إلا ما يملكه المدرس
//      (أو فريقه إن كان قائداً) — وإلا نرفض الموافقة.
// ===================================================================

import { supabase } from '../core/supabaseClient';
import { getTeacherTeamContext } from '../teachers/teamHelper';

const MAX_ITEMS = 50;

const isScalarId = (v) =>
  (typeof v === 'number' && Number.isFinite(v)) ||
  (typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v));

/**
 * يتحقق من السلة القادمة من العميل ويعيد بناءها من قاعدة البيانات.
 * @returns {Promise<{error: string} | {items: Array, teacherId: any}>}
 */
export async function normalizeCart(selectedItems) {
  if (!Array.isArray(selectedItems) || selectedItems.length === 0) return { error: 'السلة فارغة' };
  if (selectedItems.length > MAX_ITEMS) return { error: 'عدد العناصر المطلوبة أكبر من المسموح.' };

  const seen = new Set();
  const courseIds = [];
  const subjectIds = [];

  for (const raw of selectedItems) {
    if (!raw || typeof raw !== 'object' || !isScalarId(raw.id)) return { error: 'عنصر غير صالح في السلة.' };
    if (raw.type !== 'course' && raw.type !== 'subject') return { error: 'نوع عنصر غير مدعوم في السلة.' };

    const key = `${raw.type}_${raw.id}`;
    if (seen.has(key)) continue; // التكرار لا يضاعف السعر
    seen.add(key);
    (raw.type === 'course' ? courseIds : subjectIds).push(raw.id);
  }

  // نفس قيد التطبيق (course_details_screen): كورس كامل واحد، أو مواد من كورس واحد
  if (courseIds.length > 0 && subjectIds.length > 0) {
    return { error: 'لا يمكن الجمع بين كورس كامل ومواد في طلب واحد.' };
  }
  if (courseIds.length > 1) return { error: 'لا يمكن طلب أكثر من كورس في طلب واحد.' };

  // ── كورس كامل ──
  if (courseIds.length === 1) {
    const { data: course, error } = await supabase
      .from('courses')
      .select('id, title, price, teacher_id')
      .eq('id', courseIds[0])
      .maybeSingle();
    if (error || !course) return { error: 'الكورس المطلوب غير موجود.' };

    return {
      teacherId: course.teacher_id ?? null,
      items: [{ id: course.id, type: 'course', title: course.title, price: course.price ?? 0, parent_course: course.title }],
    };
  }

  // ── مواد من كورس واحد ──
  const { data: subjects, error: subErr } = await supabase
    .from('subjects')
    .select('id, title, price, course_id, courses ( title, teacher_id )')
    .in('id', subjectIds);
  if (subErr || !subjects || subjects.length !== subjectIds.length) {
    return { error: 'إحدى المواد المطلوبة غير موجودة.' };
  }
  if (new Set(subjects.map((s) => String(s.course_id))).size !== 1) {
    return { error: 'لا يمكن طلب مواد من أكثر من كورس في طلب واحد.' };
  }

  const items = subjectIds.map((id) => {
    const s = subjects.find((x) => String(x.id) === String(id));
    return { id: s.id, type: 'subject', title: s.title, price: s.price ?? 0, parent_course: s.courses?.title || 'Unknown' };
  });
  return { items, teacherId: subjects[0].courses?.teacher_id ?? null };
}

/**
 * عناصر الطلب (كورس/مادة) التي "لا" يملكها هذا المدرس (ولا فريقه إن كان قائداً).
 * أي خطأ في الاستعلام = اعتبار العنصر غريباً (fail-closed).
 * الأنواع الأخرى لا تُمنح أصلاً في مسارات الموافقة فتُتجاهل.
 */
export async function findForeignGrantItems(teacherId, items) {
  const list = Array.isArray(items) ? items : [];
  const grantable = list.filter((i) => i && (i.type === 'course' || i.type === 'subject') && i.id !== null && i.id !== undefined);
  if (grantable.length === 0) return [];
  if (!teacherId) return grantable;

  // المدرسون المسموح بهم: المدرس نفسه + (لو قائد فريق) كل مدرسي فريقه
  const allowed = new Set([String(teacherId)]);
  try {
    const ctx = await getTeacherTeamContext(teacherId);
    if (ctx?.isLeader) (ctx.teamTeacherIds || []).forEach((id) => allowed.add(String(id)));
  } catch { /* نكتفي بالمدرس نفسه */ }

  const courseIds = [...new Set(grantable.filter((i) => i.type === 'course').map((i) => i.id))];
  const subjectIds = [...new Set(grantable.filter((i) => i.type === 'subject').map((i) => i.id))];

  const courseOwner = new Map();
  const subjectOwner = new Map();

  if (courseIds.length) {
    const { data } = await supabase.from('courses').select('id, teacher_id').in('id', courseIds);
    (data || []).forEach((c) => courseOwner.set(String(c.id), c.teacher_id));
  }
  if (subjectIds.length) {
    const { data } = await supabase.from('subjects').select('id, courses ( teacher_id )').in('id', subjectIds);
    (data || []).forEach((s) => subjectOwner.set(String(s.id), s.courses?.teacher_id));
  }

  return grantable.filter((i) => {
    const owner = (i.type === 'course' ? courseOwner : subjectOwner).get(String(i.id));
    return !(owner !== null && owner !== undefined && allowed.has(String(owner)));
  });
}
