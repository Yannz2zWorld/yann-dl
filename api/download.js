'use strict';
// GET /api/download?url=<link>
// Pilih endpoint Yannz API sesuai platform link, ambil hasilnya, terus rapikan jadi daftar file (video / audio / gambar).
// Kalau endpoint platform gagal atau nggak ada file, dicoba lagi lewat endpoint AIO.
// Cadangan per sumber (dinonic, nexray, kyzz, ...) udah diurus Yannz API sendiri.

const API_BASE = 'https://apiz2z.web.id';
const AIO_ENDPOINT = '/api/downloader/aio';
const REQUEST_TIMEOUT_MS = 50000;
const MAX_FILES = 40;

const PLATFORMS = [
  { name: 'TikTok', pattern: /(^|\.)tiktok\.com$/, endpoint: '/api/downloader/tiktok' },
  { name: 'Instagram', pattern: /(^|\.)instagram\.com$/, endpoint: '/api/downloader/instagram' },
  { name: 'YouTube', pattern: /(^|\.)(youtube\.com|youtu\.be)$/, endpoint: AIO_ENDPOINT },
  { name: 'Facebook', pattern: /(^|\.)(facebook\.com|fb\.watch|fb\.com)$/, endpoint: '/api/downloader/facebook' },
  { name: 'X / Twitter', pattern: /(^|\.)(twitter\.com|x\.com)$/, endpoint: '/api/downloader/twitter' },
  { name: 'Threads', pattern: /(^|\.)threads\.(net|com)$/, endpoint: '/api/downloader/threads' },
  { name: 'Pinterest', pattern: /(^|\.)(pinterest\.[a-z.]+|pin\.it)$/, endpoint: '/api/downloader/pinterest' },
  { name: 'Spotify', pattern: /(^|\.)spotify\.com$/, endpoint: '/api/downloader/spotify' },
  { name: 'SoundCloud', pattern: /(^|\.)soundcloud\.com$/, endpoint: '/api/downloader/soundcloud' },
  { name: 'Apple Music', pattern: /^music\.apple\.com$/, endpoint: '/api/downloader/applemusic' },
  { name: 'CapCut', pattern: /(^|\.)capcut\.com$/, endpoint: '/api/downloader/capcut' },
  { name: 'Douyin', pattern: /(^|\.)(douyin\.com|iesdouyin\.com)$/, endpoint: '/api/downloader/douyin' },
  { name: 'RedNote', pattern: /(^|\.)(xiaohongshu\.com|xhslink\.com)$/, endpoint: '/api/downloader/rednote' },
  { name: 'Likee', pattern: /(^|\.)likee\.(video|com)$/, endpoint: '/api/downloader/likee' },
  { name: 'Snack Video', pattern: /(^|\.)snackvideo\.com$/, endpoint: '/api/downloader/snackvideo' },
  { name: 'Bilibili', pattern: /(^|\.)(bilibili\.(com|tv)|b23\.tv)$/, endpoint: '/api/downloader/bilibili' },
  { name: 'Smule', pattern: /(^|\.)smule\.com$/, endpoint: '/api/downloader/smule' },
  { name: 'Videy', pattern: /(^|\.)videy\.co$/, endpoint: '/api/downloader/videy' },
  { name: 'MediaFire', pattern: /(^|\.)mediafire\.com$/, endpoint: '/api/downloader/mediafire' },
  { name: 'Google Drive', pattern: /^drive\.google\.com$/, endpoint: '/api/downloader/googledrive' },
  { name: 'MEGA', pattern: /(^|\.)mega\.(nz|io)$/, endpoint: '/api/downloader/mega' },
  { name: 'Terabox', pattern: /(^|\.)(terabox\.com|1024terabox\.com|teraboxapp\.com)$/, endpoint: '/api/downloader/terabox' },
  { name: 'Sfile', pattern: /(^|\.)sfile\.mobi$/, endpoint: '/api/downloader/sfile' },
  { name: 'Pixeldrain', pattern: /(^|\.)pixeldrain\.com$/, endpoint: '/api/download/pixeldrain' },
  { name: 'KrakenFiles', pattern: /(^|\.)krakenfiles\.com$/, endpoint: '/api/downloader/krakenfiles' }
];

const VIDEO_PATTERN = /video|mp4|webm|mov|m3u8|nowatermark|nowm|watermark|\bhd\b|\bsd\b/i;
const AUDIO_PATTERN = /audio|music|mp3|m4a|opus|ogg|wav|flac|sound/i;
const IMAGE_PATTERN = /image|photo|picture|jpe?g|png|webp|gif|slide/i;
const THUMBNAIL_KEYS = /^(thumbnail|thumb|cover|poster|origin_cover|dynamic_cover)$/i;
const TITLE_KEYS = /^(title|caption|desc|description|filename)$/i;
const SKIPPED_LINK_KEYS = /^(source|webpage|page|original_url|author_url|profile|share_url|avatar)$/i;

function findPlatform(pageUrl) {
  const hostName = pageUrl.hostname.replace(/^(www|m)\./, '').toLowerCase();
  return PLATFORMS.find((platform) => platform.pattern.test(hostName)) || { name: 'Link lain', endpoint: AIO_ENDPOINT };
}

async function callEndpoint(endpointPath, pageUrl) {
  const response = await fetch(API_BASE + endpointPath + '?url=' + encodeURIComponent(pageUrl), {
    headers: { Accept: 'application/json', 'User-Agent': 'YannDownloader/1.0' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  });
  const responseJson = await response.json().catch(() => null);
  if (!response.ok || !responseJson || responseJson.status === false) {
    throw new Error((responseJson && responseJson.message) || 'Gagal mengambil data dari link ini.');
  }
  return responseJson.result !== undefined ? responseJson.result : responseJson;
}

function readMediaType(hintText, fileUrl) {
  const cleanUrl = fileUrl.split('?')[0];
  if (/\.(mp3|m4a|opus|ogg|wav|flac|aac)$/i.test(cleanUrl) || /mime(_type)?=audio/i.test(fileUrl)) return 'audio';
  if (/\.(jpe?g|png|webp|gif|heic)$/i.test(cleanUrl)) return 'image';
  if (/\.(mp4|webm|mov|mkv|m3u8)$/i.test(cleanUrl) || /mime(_type)?=video/i.test(fileUrl)) return 'video';
  if (AUDIO_PATTERN.test(hintText)) return 'audio';
  if (IMAGE_PATTERN.test(hintText)) return 'image';
  if (VIDEO_PATTERN.test(hintText)) return 'video';
  return 'file';
}

// jalan ke semua isi hasil, kumpulkan link file + judul + thumbnail. Bentuk hasil tiap sumber beda-beda.
function collectFiles(resultValue, pageUrl) {
  const files = [];
  const seenUrls = new Set([pageUrl]);
  let title = '';
  let thumbnail = '';

  function walk(currentValue, keyName, parentObject) {
    if (typeof currentValue === 'string') {
      if (!/^https?:\/\//i.test(currentValue)) {
        if (!title && TITLE_KEYS.test(keyName) && currentValue.trim()) title = currentValue.trim();
        return;
      }
      if (THUMBNAIL_KEYS.test(keyName)) {
        if (!thumbnail) thumbnail = currentValue;
        return;
      }
      if (SKIPPED_LINK_KEYS.test(keyName) || seenUrls.has(currentValue) || files.length >= MAX_FILES) return;
      seenUrls.add(currentValue);
      const parentHint = parentObject
        ? [parentObject.type, parentObject.mimeType, parentObject.mime, parentObject.ext, parentObject.extension, parentObject.quality, parentObject.label].filter(Boolean).join(' ')
        : '';
      // nama key umum (url, link, ...) nggak dipakai buat label, nanti diganti nama jenis file di halaman
      const keyLabel = /^(url|link|download|downloadurl|download_url|src|href)$/i.test(keyName) ? '' : keyName;
      const labelText = parentObject ? (parentObject.label || parentObject.qualityLabel || parentObject.quality || parentObject.type || keyLabel) : keyLabel;
      files.push({ url: currentValue, type: readMediaType(keyName + ' ' + parentHint, currentValue), label: String(labelText || '').slice(0, 40) });
      return;
    }
    if (Array.isArray(currentValue)) {
      for (const itemValue of currentValue) walk(itemValue, keyName, parentObject);
      return;
    }
    if (currentValue && typeof currentValue === 'object') {
      for (const [childKey, childValue] of Object.entries(currentValue)) {
        // thumbnail bentuk object (contoh: { url, type }) -> ambil url-nya
        if (THUMBNAIL_KEYS.test(childKey) && childValue && typeof childValue === 'object' && typeof childValue.url === 'string') {
          if (!thumbnail) thumbnail = childValue.url;
          continue;
        }
        walk(childValue, childKey, currentValue);
      }
    }
  }

  walk(resultValue, '', null);
  const typeOrder = ['video', 'audio', 'image', 'file'];
  files.sort((firstFile, secondFile) => typeOrder.indexOf(firstFile.type) - typeOrder.indexOf(secondFile.type));
  return { title: title.slice(0, 200), thumbnail, files };
}

module.exports = async function handleDownload(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'GET') return response.status(405).json({ status: false, message: 'Pakai GET.' });

  let pageUrl;
  try {
    pageUrl = new URL(String(request.query.url || '').trim());
    if (!/^https?:$/.test(pageUrl.protocol)) throw new Error('bukan http');
  } catch {
    return response.status(400).json({ status: false, message: 'Link nggak valid.' });
  }

  const platform = findPlatform(pageUrl);
  try {
    let collected;
    try {
      collected = collectFiles(await callEndpoint(platform.endpoint, pageUrl.href), pageUrl.href);
      if (!collected.files.length) throw new Error('File nggak ditemukan di link ini.');
    } catch (platformError) {
      if (platform.endpoint === AIO_ENDPOINT) throw platformError;
      collected = collectFiles(await callEndpoint(AIO_ENDPOINT, pageUrl.href), pageUrl.href);
      if (!collected.files.length) throw new Error('File nggak ditemukan di link ini.');
    }
    return response.status(200).json({ status: true, platform: platform.name, ...collected });
  } catch (error) {
    const isTimeout = error && error.name === 'TimeoutError';
    return response.status(502).json({ status: false, message: isTimeout ? 'Server kelamaan jawab. Coba lagi nanti.' : (error.message || 'Gagal mengambil data.') });
  }
};
