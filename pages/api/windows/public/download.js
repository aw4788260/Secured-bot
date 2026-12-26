// pages/api/windows/public/download.js
// ------------------------------------------------------------------
// 🪟 رابط التحميل الثابت لنسخة الويندوز.
// بيقرا مسار الملف من app_versions (platform = windows) ويحوّل (302) لرابط Bunny
// موقّع بتوكن مؤقت. ده الرابط اللي بيتخزن في store_url وبتفتحه صفحة /download
// وزر «تحديث الآن» في التطبيق، فمفيش رابط دائم للملف نفسه.
// ------------------------------------------------------------------
import { getAppVersionRow } from '../../../../lib/cache/appVersionCache';
import { buildSignedDownloadUrl, isValidWindowsPath } from '../../../../lib/media/bunnyStorage';

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', ['GET', 'HEAD']);
    return res.status(405).json({ message: 'Method not allowed' });
  }

  try {
    const { data, error } = await getAppVersionRow('windows');
    if (error || !data || !isValidWindowsPath(data.file_path)) {
      return res.status(404).json({ message: 'No Windows download available' });
    }

    const signedUrl = buildSignedDownloadUrl(data.file_path);
    res.setHeader('Cache-Control', 'no-store'); // التوكن مؤقت: ممنوع أي كاش للتحويل
    return res.redirect(302, signedUrl);
  } catch (err) {
    console.error('Windows download redirect error:', err.message);
    return res.status(500).json({ message: 'Internal server error' });
  }
}
