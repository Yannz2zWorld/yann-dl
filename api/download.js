'use strict';
// Server Yann Downloader. Halaman cuma kirim POST ke "/" (diarahkan ke sini lewat vercel.json), alamat /api langsung = 404.
//   { action: 'config' }            -> site key Turnstile + udah lolos verifikasi atau belum
//   { action: 'verify', token }     -> cek token Turnstile ke Cloudflare, kasih cookie lolos 30 menit
//   { action: 'download', url }     -> ambil file dari link (wajib lolos verifikasi kalau Turnstile aktif)
// Alamat Yannz API diambil dari env YANNZ_API_BASE, nggak ditulis di kode. Turnstile aktif kalau env TURNSTILE_SITE_KEY & TURNSTILE_SECRET_KEY diisi.
//
// Link dicek platform-nya, terus endpoint kategori downloader Yannz API dicoba satu-satu:
// endpoint platform itu dulu (semua versinya), lalu semua endpoint AIO. Berhenti di endpoint pertama yang ngasih file.
// Hasilnya dirapikan jadi daftar file: video, audio, gambar, atau file lain (apk, zip, dokumen, ...).

const crypto = require('crypto');

const API_BASE = process.env.YANNZ_API_BASE;
const TURNSTILE_SITE_KEY = process.env.TURNSTILE_SITE_KEY;
const TURNSTILE_SECRET_KEY = process.env.TURNSTILE_SECRET_KEY;
const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const PASS_COOKIE_NAME = 'yd_pass';
const PASS_SECONDS = 30 * 60;
const REQUEST_TIMEOUT_MS = 30000;
// batas waktu total semua percobaan (fungsi Vercel maksimal 60 detik)
const TOTAL_TIME_LIMIT_MS = 55000;
const MAX_FILES = 40;

const AIO_ENDPOINTS = ['/api/downloader/aio', '/api/download/aio-v3', '/api/download/aio-v2', '/api/download/aio'];
const YOUTUBE_AUDIO_ENDPOINTS = ['/api/downloader/ytmp3', '/api/download/ytmp3-v2', '/api/downloader/v1/ytmp3', '/api/download/ytmp3'];

const PLATFORMS = [
  { name: 'TikTok', pattern: /(^|\.)tiktok\.com$/, endpoints: ['/api/downloader/tiktok', '/api/download/tiktok-v2', '/api/download/tiktok'] },
  { name: 'Instagram', pattern: /(^|\.)instagram\.com$/, endpoints: ['/api/downloader/instagram', '/api/download/instagram-v2', '/api/downloader/v1/instagram', '/api/downloader/v2/instagram', '/api/download/instagram'] },
  { name: 'YouTube', pattern: /(^|\.)(youtube\.com|youtu\.be)$/, endpoints: ['/api/downloader/aio', '/api/downloader/ytmp4', '/api/downloader/savetube', '/api/downloader/v1/ytmp4', '/api/download/ytmp4'], audioEndpoints: YOUTUBE_AUDIO_ENDPOINTS },
  { name: 'Facebook', pattern: /(^|\.)(facebook\.com|fb\.watch|fb\.com)$/, endpoints: ['/api/downloader/facebook', '/api/download/facebook-v2', '/api/download/facebook'] },
  { name: 'X / Twitter', pattern: /(^|\.)(twitter\.com|x\.com)$/, endpoints: ['/api/downloader/twitter', '/api/downloader/twitter-v2'] },
  { name: 'Threads', pattern: /(^|\.)threads\.(net|com)$/, endpoints: ['/api/downloader/threads', '/api/downloader/threads-v2'] },
  { name: 'Pinterest', pattern: /(^|\.)(pinterest\.[a-z.]+|pin\.it)$/, endpoints: ['/api/downloader/pinterest', '/api/download/pinterest-v3', '/api/download/pinterest', '/api/download/pinterest-v2'] },
  { name: 'Spotify', pattern: /(^|\.)spotify\.com$/, endpoints: ['/api/downloader/spotify', '/api/downloader/spotify-v2', '/api/downloader/v1/spotify'] },
  { name: 'SoundCloud', pattern: /(^|\.)soundcloud\.com$/, endpoints: ['/api/downloader/soundcloud', '/api/download/soundcloud'] },
  { name: 'Apple Music', pattern: /^music\.apple\.com$/, endpoints: ['/api/downloader/applemusic'] },
  { name: 'CapCut', pattern: /(^|\.)capcut\.com$/, endpoints: ['/api/downloader/capcut', '/api/download/capcut-v2', '/api/download/capcut'] },
  { name: 'Douyin', pattern: /(^|\.)(douyin\.com|iesdouyin\.com)$/, endpoints: ['/api/downloader/douyin', '/api/downloader/v1/douyin', '/api/download/douyin'] },
  { name: 'RedNote', pattern: /(^|\.)(xiaohongshu\.com|xhslink\.com)$/, endpoints: ['/api/downloader/rednote', '/api/download/rednote'] },
  { name: 'Likee', pattern: /(^|\.)likee\.(video|com)$/, endpoints: ['/api/downloader/likee', '/api/download/likee'] },
  { name: 'Snack Video', pattern: /(^|\.)snackvideo\.com$/, endpoints: ['/api/downloader/snackvideo', '/api/downloader/snackvideo-v2'] },
  { name: 'Cocofun', pattern: /(^|\.)cocofun\.com$/, endpoints: ['/api/downloader/cocofun'] },
  { name: 'Bilibili', pattern: /(^|\.)(bilibili\.(com|tv)|b23\.tv)$/, endpoints: ['/api/downloader/bilibili'] },
  { name: 'Smule', pattern: /(^|\.)smule\.com$/, endpoints: ['/api/downloader/smule'] },
  { name: 'Videy', pattern: /(^|\.)videy\.co$/, endpoints: ['/api/downloader/videy', '/api/downloader/videy-v2'] },
  { name: 'MP4Upload', pattern: /(^|\.)mp4upload\.com$/, endpoints: ['/api/download/mp4upload', '/api/download/mp4upload-v2'] },
  { name: 'MediaFire', pattern: /(^|\.)mediafire\.com$/, endpoints: ['/api/downloader/mediafire', '/api/download/mediafire-v2', '/api/download/mediafire'] },
  { name: 'Google Drive', pattern: /^drive\.google\.com$/, endpoints: ['/api/downloader/googledrive'] },
  { name: 'MEGA', pattern: /(^|\.)mega\.(nz|io)$/, endpoints: ['/api/downloader/mega'] },
  { name: 'Terabox', pattern: /(^|\.)(terabox\.com|1024terabox\.com|teraboxapp\.com)$/, endpoints: ['/api/downloader/terabox', '/api/download/terabox'] },
  { name: 'Sfile', pattern: /(^|\.)sfile\.mobi$/, endpoints: ['/api/downloader/sfile', '/api/download/sfile'] },
  { name: 'Pixeldrain', pattern: /(^|\.)pixeldrain\.com$/, endpoints: ['/api/download/pixeldrain'] },
  { name: 'KrakenFiles', pattern: /(^|\.)krakenfiles\.com$/, endpoints: ['/api/downloader/krakenfiles', '/api/download/krakenfiles'] },
  { name: 'GitHub', pattern: /^github\.com$/, endpoints: ['/api/downloader/github', '/api/download/github-v2'] },
  { name: 'Scribd', pattern: /(^|\.)scribd\.com$/, endpoints: ['/api/downloader/scribd'] },
  { name: 'APKMODY', pattern: /(^|\.)apkmody\.[a-z]+$/, endpoints: ['/api/download/apkmody'] },
  { name: 'HappyMod', pattern: /(^|\.)happymod\.[a-z]+$/, endpoints: ['/api/download/happymod'] }
];

const VIDEO_PATTERN = /video|mp4|webm|mov|m3u8|nowatermark|nowm|watermark|\bhd\b|\bsd\b/i;
const AUDIO_PATTERN = /audio|music|mp3|m4a|opus|ogg|wav|flac|sound/i;
const IMAGE_PATTERN = /image|photo|picture|jpe?g|png|webp|gif|slide/i;
const THUMBNAIL_KEYS = /^(thumbnail|thumb|cover|poster|origin_cover|dynamic_cover)$/i;
const TITLE_KEYS = /^(title|caption|desc|description|filename|file_name|name)$/i;
const SKIPPED_LINK_KEYS = /^(source|webpage|page|original_url|author_url|profile|share_url|avatar|creator|website)$/i;
const PLAIN_LINK_KEYS = /^(url|link|download|downloadurl|download_url|dl|src|href)$/i;

function findPlatform(pageUrl) {
  const hostName = pageUrl.hostname.replace(/^(www|m|mobile)\./, '').toLowerCase();
  return PLATFORMS.find((platform) => platform.pattern.test(hostName)) || { name: 'Link lain', endpoints: [] };
}

async function callEndpoint(endpointPath, pageUrl, timeLeftMs) {
  const response = await fetch(API_BASE + endpointPath + '?url=' + encodeURIComponent(pageUrl), {
    headers: { Accept: 'application/json', 'User-Agent': 'YannDownloader/1.0' },
    signal: AbortSignal.timeout(Math.min(REQUEST_TIMEOUT_MS, timeLeftMs))
  });
  const responseJson = await response.json().catch(() => null);
  if (!response.ok || !responseJson || responseJson.status === false) {
    throw new Error((responseJson && responseJson.message) || 'Gagal mengambil data dari link ini.');
  }
  return responseJson.result !== undefined ? responseJson.result : responseJson;
}

function readMediaType(parentObject, keyName, fileUrl) {
  // nama key yang jelas audio (contoh: { type: 'video', mp3: '...' }) menang dari type milik induknya
  if (/^(mp3|audio|music|music_url)$/i.test(keyName || '')) return 'audio';
  // jenis yang ditulis jelas sama sumbernya dipakai duluan
  const statedType = parentObject && String(parentObject.type || parentObject.mediaType || parentObject.media_type || '').toLowerCase();
  if (['video', 'audio', 'image', 'photo'].includes(statedType)) return statedType === 'photo' ? 'image' : statedType;
  const mimeText = parentObject ? String(parentObject.mimeType || parentObject.mime || parentObject.mimetype || '') : '';
  if (/^video\//i.test(mimeText)) return 'video';
  if (/^audio\//i.test(mimeText)) return 'audio';
  if (/^image\//i.test(mimeText)) return 'image';

  const cleanUrl = fileUrl.split('?')[0];
  if (/\.(mp3|m4a|opus|ogg|wav|flac|aac)$/i.test(cleanUrl) || /mime(_type)?=audio/i.test(fileUrl)) return 'audio';
  if (/\.(jpe?g|png|webp|gif|heic|bmp)$/i.test(cleanUrl)) return 'image';
  if (/\.(mp4|webm|mov|mkv|m3u8|3gp)$/i.test(cleanUrl) || /mime(_type)?=video/i.test(fileUrl)) return 'video';
  if (/\.(apk|xapk|zip|rar|7z|pdf|docx?|xlsx?|pptx?|txt|exe|iso|tgz|tar|gz)$/i.test(cleanUrl)) return 'file';

  const hintText = keyName + ' ' + (parentObject ? [parentObject.ext, parentObject.extension, parentObject.format, parentObject.quality, parentObject.label].filter(Boolean).join(' ') : '');
  if (AUDIO_PATTERN.test(hintText)) return 'audio';
  if (IMAGE_PATTERN.test(hintText)) return 'image';
  if (VIDEO_PATTERN.test(hintText)) return 'video';
  return 'file';
}

// platform yang videonya biasa ada watermark. Di platform lain video dianggap tanpa watermark.
const WATERMARK_PLATFORMS = ['TikTok', 'Douyin', 'CapCut', 'Likee', 'Snack Video', 'Cocofun', 'RedNote'];

function readFileLabel(parentObject, keyName) {
  const keyLabel = PLAIN_LINK_KEYS.test(keyName) ? '' : keyName;
  // type kayak "nowatermark" / "hd" dipakai buat label, type umum (video, audio, ...) nggak
  const typeLabel = parentObject && typeof parentObject.type === 'string' && !/^(video|audio|image|photo|file)$/i.test(parentObject.type) ? parentObject.type : '';
  const labelText = parentObject
    ? (parentObject.label || parentObject.qualityLabel || parentObject.quality || parentObject.resolution || parentObject.filename || parentObject.name || typeLabel || keyLabel)
    : keyLabel;
  return String(labelText || '').slice(0, 60);
}

// detail file buat ditampilin: resolusi, watermark, ada suara atau nggak, format, bitrate
function describeFile(parentObject, keyName, fileType, fileUrl, platformName) {
  const hintText = [keyName, readFileLabel(parentObject, keyName), parentObject && parentObject.qualityLabel, parentObject && parentObject.quality, parentObject && parentObject.resolution, parentObject && parentObject.type]
    .filter(Boolean).join(' ').toLowerCase();
  const mimeText = parentObject ? String(parentObject.mimeType || parentObject.mime || parentObject.mimetype || '').toLowerCase() : '';

  let resolution = null;
  let resolutionText = '';
  const pixelMatch = hintText.match(/(\d{3,4})p\b/);
  if (pixelMatch) resolution = Number(pixelMatch[1]);
  else if (parentObject && Number(parentObject.height) > 0) resolution = Number(parentObject.height);
  if (resolution) resolutionText = resolution + 'p';
  else if (/4k|2160/.test(hintText)) { resolution = 2160; resolutionText = '4K'; }
  else if (/fhd|full ?hd/.test(hintText)) { resolution = 1080; resolutionText = '1080p'; }
  else if (/(^|[^a-z])hd([^a-z]|$)|_hd|hd_/.test(hintText)) { resolution = 720; resolutionText = 'HD'; }
  else if (/(^|[^a-z])sd([^a-z]|$)/.test(hintText)) { resolution = 480; resolutionText = 'SD'; }

  // watermark: false = tanpa WM, true = ada WM, null = belum pasti
  let watermark = null;
  if (/no_?watermark|nowm|without.?watermark|tanpa.?wm|no.?wm/.test(hintText)) watermark = false;
  else if (/watermark|(^|[^a-z])wm([^a-z]|$)/.test(hintText)) watermark = true;
  else if (!WATERMARK_PLATFORMS.includes(platformName)) watermark = false;

  // video YouTube yang cuma gambar (tanpa audio)
  let hasAudio = true;
  if (fileType === 'video' && parentObject) {
    if (parentObject.qualityLabel && !parentObject.audioQuality && parentObject.is_audio !== true) hasAudio = false;
    if (/codecs=/.test(mimeText) && !/mp4a|opus|vorbis|aac|ac-3/.test(mimeText)) hasAudio = false;
    if (parentObject.hasAudio === false || parentObject.has_audio === false) hasAudio = false;
  }

  const urlExtension = (fileUrl.split('?')[0].match(/\.([a-z0-9]{2,5})$/i) || [])[1];
  const mimeExtension = (mimeText.match(/^[a-z]+\/([a-z0-9]+)/) || [])[1];
  // mimeType video lebih dipercaya, karena ada sumber yang nulis ext m4a buat video mp4
  const extension = String((fileType === 'video' && mimeText.startsWith('video/') && mimeExtension) || (parentObject && (parentObject.extension || parentObject.ext)) || urlExtension || mimeExtension || '').toLowerCase().slice(0, 5);

  let bitrate = null;
  const kbpsMatch = hintText.match(/(\d{2,4})\s?kbps/);
  if (kbpsMatch) bitrate = Number(kbpsMatch[1]);
  else if (parentObject && Number(parentObject.bitrate) > 0 && fileType === 'audio') bitrate = Math.round(Number(parentObject.bitrate) / 1000);

  return { label: readFileLabel(parentObject, keyName), resolution, resolutionText, watermark, hasAudio, extension, bitrate };
}

// jalan ke semua isi hasil, kumpulkan link file + judul + thumbnail. Bentuk hasil tiap sumber beda-beda.
function collectFiles(resultValue, pageUrl, platformName) {
  const files = [];
  const seenUrls = new Set([pageUrl]);
  let title = '';
  let thumbnail = '';

  function walk(currentValue, keyName, parentObject) {
    if (typeof currentValue === 'string') {
      if (!/^https?:\/\//i.test(currentValue)) {
        if (!title && TITLE_KEYS.test(keyName) && currentValue.trim().length > 1) title = currentValue.trim();
        return;
      }
      if (THUMBNAIL_KEYS.test(keyName)) {
        if (!thumbnail) thumbnail = currentValue;
        return;
      }
      if (SKIPPED_LINK_KEYS.test(keyName) || seenUrls.has(currentValue) || files.length >= MAX_FILES) return;
      seenUrls.add(currentValue);
      const fileType = readMediaType(parentObject, keyName, currentValue);
      files.push({ url: currentValue, type: fileType, ...describeFile(parentObject, keyName, fileType, currentValue, platformName) });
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
  return { title: title.slice(0, 200), thumbnail, files };
}

// video: resolusi terbesar dulu, yang ada suara & tanpa WM didahulukan, mp4 sebelum format lain.
// Video yang sama persis (resolusi, WM, suara sama) cukup 1. Audio: bitrate terbesar dulu.
function sortFiles(files) {
  const typeOrder = ['video', 'audio', 'image', 'file'];
  const watermarkOrder = (fileItem) => (fileItem.watermark === false ? 0 : fileItem.watermark === null ? 1 : 2);
  files.sort((firstFile, secondFile) =>
    (typeOrder.indexOf(firstFile.type) - typeOrder.indexOf(secondFile.type))
    || ((secondFile.resolution || 0) - (firstFile.resolution || 0))
    || (Number(secondFile.hasAudio) - Number(firstFile.hasAudio))
    || (watermarkOrder(firstFile) - watermarkOrder(secondFile))
    || (Number(secondFile.extension === 'mp4') - Number(firstFile.extension === 'mp4'))
    || ((secondFile.bitrate || 0) - (firstFile.bitrate || 0)));
  const seenVideos = new Set();
  return files.filter((fileItem) => {
    if (fileItem.type !== 'video' || !fileItem.resolution) return true;
    const videoKey = [fileItem.resolution, fileItem.watermark, fileItem.hasAudio].join('|');
    if (seenVideos.has(videoKey)) return false;
    seenVideos.add(videoKey);
    return true;
  });
}

// coba endpoint satu-satu sampai ada yang ngasih file. null = semua gagal.
async function tryEndpoints(endpointPaths, pageUrl, platformName, startedAt, triedPaths, problems) {
  for (const endpointPath of endpointPaths) {
    if (triedPaths.has(endpointPath)) continue;
    const timeLeftMs = TOTAL_TIME_LIMIT_MS - (Date.now() - startedAt);
    if (timeLeftMs < 3000) break;
    triedPaths.add(endpointPath);
    try {
      const collected = collectFiles(await callEndpoint(endpointPath, pageUrl, timeLeftMs), pageUrl, platformName);
      if (collected.files.length) return collected;
      problems.push(endpointPath + ': file nggak ditemukan');
    } catch (error) {
      problems.push(endpointPath + ': ' + (error.name === 'TimeoutError' ? 'kelamaan' : error.message));
    }
  }
  return null;
}

const isTurnstileOn = () => Boolean(TURNSTILE_SITE_KEY && TURNSTILE_SECRET_KEY);

function signPass(expiresAt) {
  return crypto.createHmac('sha256', 'yann-dl-pass:' + TURNSTILE_SECRET_KEY).update(String(expiresAt)).digest('hex');
}

function hasPass(request) {
  if (!isTurnstileOn()) return true;
  const cookieMatch = String(request.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + PASS_COOKIE_NAME + '=(\\d+)\\.([a-f0-9]{64})'));
  if (!cookieMatch || Number(cookieMatch[1]) < Date.now()) return false;
  const expectedSign = Buffer.from(signPass(cookieMatch[1]), 'hex');
  const givenSign = Buffer.from(cookieMatch[2], 'hex');
  return expectedSign.length === givenSign.length && crypto.timingSafeEqual(expectedSign, givenSign);
}

async function checkTurnstileToken(token, request) {
  const formBody = new URLSearchParams({ secret: TURNSTILE_SECRET_KEY, response: token });
  const visitorIp = String(request.headers['x-forwarded-for'] || '').split(',')[0].trim();
  if (visitorIp) formBody.set('remoteip', visitorIp);
  const verifyResponse = await fetch(TURNSTILE_VERIFY_URL, { method: 'POST', body: formBody, signal: AbortSignal.timeout(10000) });
  const verifyJson = await verifyResponse.json().catch(() => null);
  return Boolean(verifyJson && verifyJson.success);
}

async function readBody(request) {
  if (request.body && typeof request.body === 'object') return request.body;
  try {
    return JSON.parse(typeof request.body === 'string' ? request.body : '{}');
  } catch {
    return {};
  }
}

async function handleConfig(request, response) {
  return response.status(200).json({ status: true, siteKey: isTurnstileOn() ? TURNSTILE_SITE_KEY : null, verified: hasPass(request) });
}

async function handleVerify(request, response, requestBody) {
  if (!isTurnstileOn()) return response.status(200).json({ status: true });
  const token = String(requestBody.token || '');
  if (!token || !(await checkTurnstileToken(token, request).catch(() => false))) {
    return response.status(403).json({ status: false, message: 'Verifikasi gagal. Coba lagi ya.' });
  }
  const expiresAt = Date.now() + PASS_SECONDS * 1000;
  response.setHeader('Set-Cookie', `${PASS_COOKIE_NAME}=${expiresAt}.${signPass(expiresAt)}; Max-Age=${PASS_SECONDS}; Path=/; SameSite=Strict; Secure; HttpOnly`);
  return response.status(200).json({ status: true });
}

async function handleDownload(request, response, requestBody) {
  if (!hasPass(request)) return response.status(403).json({ status: false, needVerify: true, message: 'Verifikasi keamanan dulu ya.' });
  if (!API_BASE) {
    console.error('YANNZ_API_BASE belum diisi di env');
    return response.status(503).json({ status: false, message: 'Server lagi disiapkan. Coba lagi nanti.' });
  }

  let pageUrl;
  try {
    pageUrl = new URL(String(requestBody.url || '').trim());
    if (!/^https?:$/.test(pageUrl.protocol)) throw new Error('bukan http');
  } catch {
    return response.status(400).json({ status: false, message: 'Link nggak valid.' });
  }

  const platform = findPlatform(pageUrl);
  const startedAt = Date.now();
  const triedPaths = new Set();
  const problems = [];
  const collected = await tryEndpoints([...platform.endpoints, ...AIO_ENDPOINTS], pageUrl.href, platform.name, startedAt, triedPaths, problems);
  if (!collected) {
    console.error('Semua endpoint gagal untuk', platform.name, problems.join(' | '));
    return response.status(502).json({ status: false, message: 'Belum bisa ambil file dari link ini. Pastikan linknya publik, atau coba lagi nanti.' });
  }

  // YouTube: kalau belum ada audio, ambil juga versi audionya
  if (platform.audioEndpoints && !collected.files.some((fileItem) => fileItem.type === 'audio')) {
    const audioCollected = await tryEndpoints(platform.audioEndpoints, pageUrl.href, platform.name, startedAt, triedPaths, problems);
    if (audioCollected) {
      const knownUrls = new Set(collected.files.map((fileItem) => fileItem.url));
      collected.files.push(...audioCollected.files.filter((fileItem) => !knownUrls.has(fileItem.url)));
    }
  }

  return response.status(200).json({ status: true, platform: platform.name, title: collected.title, thumbnail: collected.thumbnail, files: sortFiles(collected.files).slice(0, MAX_FILES) });
}

module.exports = async function handleRequest(request, response) {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method !== 'POST') return response.status(404).json({ status: false, message: 'Nggak ditemukan.' });
  const requestBody = await readBody(request);
  if (requestBody.action === 'config') return handleConfig(request, response);
  if (requestBody.action === 'verify') return handleVerify(request, response, requestBody);
  if (requestBody.action === 'download') return handleDownload(request, response, requestBody);
  return response.status(400).json({ status: false, message: 'Permintaan nggak dikenal.' });
};
