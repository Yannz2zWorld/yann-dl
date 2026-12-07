'use strict';
// Semua permintaan dikirim POST ke "/" (alamat halaman sendiri). Sebelum lolos verifikasi Cloudflare, kolom link dikunci (abu-abu).

const downloadForm = document.getElementById('downloadForm');
const linkInput = document.getElementById('linkInput');
const pasteButton = document.getElementById('pasteButton');
const submitButton = document.getElementById('submitButton');
const statusText = document.getElementById('statusText');
const resultBox = document.getElementById('resultBox');
const platformText = document.getElementById('platformText');
const titleText = document.getElementById('titleText');
const viewerBox = document.getElementById('viewerBox');
const videoGroup = document.getElementById('videoGroup');
const videoOptions = document.getElementById('videoOptions');
const videoDownload = document.getElementById('videoDownload');
const audioGroup = document.getElementById('audioGroup');
const audioList = document.getElementById('audioList');
const imageGroup = document.getElementById('imageGroup');
const imageGrid = document.getElementById('imageGrid');
const otherGroup = document.getElementById('otherGroup');
const otherList = document.getElementById('otherList');
const verifyBox = document.getElementById('verifyBox');
const turnstileBox = document.getElementById('turnstileBox');
const TURNSTILE_SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileReady';

function showStatus(message, isError = false) {
  statusText.textContent = message;
  statusText.classList.toggle('is-error', isError);
  statusText.hidden = !message;
}

function readWatermarkText(watermark) {
  if (watermark === false) return 'Tanpa WM';
  if (watermark === true) return 'Ada WM';
  return 'WM belum pasti';
}

function makeTag(tagText, tagKind = '') {
  const tag = document.createElement('span');
  tag.className = 'tag' + (tagKind ? ' tag-' + tagKind : '');
  tag.textContent = tagText;
  return tag;
}

function makeDownloadLink(fileUrl, linkText, linkClass) {
  const downloadLink = document.createElement('a');
  downloadLink.className = linkClass;
  downloadLink.href = fileUrl;
  downloadLink.target = '_blank';
  downloadLink.rel = 'noopener noreferrer';
  downloadLink.referrerPolicy = 'no-referrer';
  downloadLink.download = '';
  downloadLink.textContent = linkText;
  return downloadLink;
}

function makeImage(imageUrl, imageClass) {
  const imageElement = document.createElement('img');
  imageElement.className = imageClass;
  imageElement.src = imageUrl;
  imageElement.alt = '';
  imageElement.loading = 'lazy';
  imageElement.referrerPolicy = 'no-referrer';
  return imageElement;
}

function makeMediaPlayer(mediaType, mediaUrl, posterUrl) {
  const player = document.createElement(mediaType === 'audio' ? 'audio' : 'video');
  player.className = mediaType === 'audio' ? 'audio-player' : 'video-player';
  player.controls = true;
  player.preload = 'metadata';
  player.referrerPolicy = 'no-referrer';
  if (mediaType === 'video') {
    player.setAttribute('playsinline', '');
    if (posterUrl) player.poster = posterUrl;
  }
  player.src = mediaUrl;
  player.addEventListener('error', () => {
    if (player.nextElementSibling && player.nextElementSibling.classList.contains('player-note')) return;
    const notice = document.createElement('p');
    notice.className = 'player-note';
    notice.textContent = 'Nggak bisa diputar di browser, tapi tetap bisa didownload.';
    player.after(notice);
  });
  return player;
}

// tampilan video di atas, pilihan resolusi di bawahnya, tombol download ikut resolusi yang dipilih
function showVideos(videoFiles, posterUrl) {
  const player = makeMediaPlayer('video', (videoFiles.find((videoFile) => videoFile.hasAudio) || videoFiles[0]).url, posterUrl);
  viewerBox.append(player);
  videoOptions.replaceChildren();

  function chooseVideo(videoFile, optionButton) {
    for (const otherButton of videoOptions.children) otherButton.setAttribute('aria-checked', String(otherButton === optionButton));
    const playerNote = viewerBox.querySelector('.player-note');
    if (playerNote) playerNote.remove();
    if (player.src !== videoFile.url) player.src = videoFile.url;
    videoDownload.href = videoFile.url;
    videoDownload.textContent = 'Download ' + (videoFile.resolutionText || 'video') + ' · ' + readWatermarkText(videoFile.watermark) + (videoFile.hasAudio ? '' : ' · tanpa suara');
  }

  videoFiles.forEach((videoFile) => {
    const optionButton = document.createElement('button');
    optionButton.type = 'button';
    optionButton.className = 'choose-option';
    optionButton.setAttribute('role', 'radio');
    const resolutionLabel = document.createElement('strong');
    resolutionLabel.textContent = videoFile.resolutionText || 'Biasa';
    optionButton.append(resolutionLabel, makeTag(readWatermarkText(videoFile.watermark), videoFile.watermark === false ? 'good' : videoFile.watermark === true ? 'warn' : ''));
    if (!videoFile.hasAudio) optionButton.append(makeTag('Tanpa suara', 'warn'));
    if (videoFile.extension) optionButton.append(makeTag(videoFile.extension.toUpperCase()));
    optionButton.addEventListener('click', () => chooseVideo(videoFile, optionButton));
    videoOptions.append(optionButton);
  });
  // pilihan awal: resolusi terbesar yang ada suaranya
  const firstWithAudio = Math.max(0, videoFiles.findIndex((videoFile) => videoFile.hasAudio));
  chooseVideo(videoFiles[firstWithAudio], videoOptions.children[firstWithAudio]);
  videoGroup.hidden = false;
}

function makeFileRow(fileItem, rowLabel, withPlayer) {
  const row = document.createElement('li');
  const rowTop = document.createElement('div');
  rowTop.className = 'file-row';
  const labelText = document.createElement('span');
  labelText.className = 'file-label';
  labelText.textContent = rowLabel;
  rowTop.append(labelText, makeDownloadLink(fileItem.url, 'Download', 'file-get'));
  row.append(rowTop);
  if (withPlayer) row.append(makeMediaPlayer('audio', fileItem.url));
  return row;
}

function showResult(resultData) {
  platformText.textContent = resultData.platform;
  titleText.textContent = resultData.title || 'Tanpa judul';
  viewerBox.replaceChildren();
  for (const groupElement of [videoGroup, audioGroup, imageGroup, otherGroup]) groupElement.hidden = true;

  const videoFiles = resultData.files.filter((fileItem) => fileItem.type === 'video');
  const audioFiles = resultData.files.filter((fileItem) => fileItem.type === 'audio');
  const imageFiles = resultData.files.filter((fileItem) => fileItem.type === 'image');
  const otherFiles = resultData.files.filter((fileItem) => fileItem.type === 'file');

  if (videoFiles.length) showVideos(videoFiles, resultData.thumbnail);
  else if (imageFiles.length) viewerBox.append(makeImage(imageFiles[0].url, 'viewer-image'));
  else if (resultData.thumbnail) viewerBox.append(makeImage(resultData.thumbnail, 'viewer-image'));
  viewerBox.hidden = !viewerBox.childElementCount;

  if (audioFiles.length) {
    audioList.replaceChildren(...audioFiles.map((audioFile, audioNumber) => {
      const audioDetails = ['Audio', audioFile.bitrate ? audioFile.bitrate + ' kbps' : '', audioFile.extension ? audioFile.extension.toUpperCase() : ''].filter(Boolean).join(' · ');
      return makeFileRow(audioFile, audioDetails, audioNumber === 0);
    }));
    audioGroup.hidden = false;
  }
  if (imageFiles.length) {
    imageGrid.replaceChildren(...imageFiles.map((imageFile, imageNumber) => {
      const imageCard = document.createElement('div');
      imageCard.className = 'image-card';
      imageCard.append(makeImage(imageFile.url, 'image-thumb'), makeDownloadLink(imageFile.url, 'Download ' + (imageNumber + 1), 'file-get'));
      return imageCard;
    }));
    imageGroup.hidden = false;
  }
  if (otherFiles.length) {
    otherList.replaceChildren(...otherFiles.map((otherFile) => makeFileRow(otherFile, otherFile.label || 'File', false)));
    otherGroup.hidden = false;
  }
  resultBox.hidden = false;
}

async function sendRequest(requestBody) {
  const response = await fetch('/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(requestBody)
  });
  const responseJson = await response.json().catch(() => null);
  if (!response.ok || !responseJson || !responseJson.status) {
    const requestError = new Error((responseJson && responseJson.message) || 'Gagal mengambil data.');
    requestError.needVerify = Boolean(responseJson && responseJson.needVerify);
    throw requestError;
  }
  return responseJson;
}

function setLocked(isLocked) {
  downloadForm.classList.toggle('is-locked', isLocked);
  linkInput.disabled = isLocked;
  pasteButton.disabled = isLocked;
  submitButton.disabled = isLocked;
  verifyBox.hidden = !isLocked;
}

let turnstileSiteKey = null;
let turnstileWidgetId = null;

function showTurnstile() {
  setLocked(true);
  if (window.turnstile) {
    if (turnstileWidgetId === null) {
      turnstileWidgetId = window.turnstile.render(turnstileBox, {
        sitekey: turnstileSiteKey,
        theme: 'dark',
        language: 'id',
        callback: async (token) => {
          try {
            await sendRequest({ action: 'verify', token });
            setLocked(false);
            showStatus('');
            linkInput.focus();
          } catch (error) {
            showStatus(error.message, true);
            window.turnstile.reset(turnstileWidgetId);
          }
        },
        'error-callback': () => showStatus('Verifikasi Cloudflare gagal dimuat. Muat ulang halaman ya.', true)
      });
    } else {
      window.turnstile.reset(turnstileWidgetId);
    }
    return;
  }
  window.onTurnstileReady = showTurnstile;
  if (!document.querySelector('script[data-turnstile]')) {
    const turnstileScript = document.createElement('script');
    turnstileScript.src = TURNSTILE_SCRIPT_URL;
    turnstileScript.async = true;
    turnstileScript.dataset.turnstile = '1';
    document.head.append(turnstileScript);
  }
}

async function startPage() {
  try {
    const pageConfig = await sendRequest({ action: 'config' });
    turnstileSiteKey = pageConfig.siteKey;
    if (turnstileSiteKey && !pageConfig.verified) showTurnstile();
    else setLocked(false);
  } catch {
    showStatus('Server lagi sibuk. Muat ulang halaman sebentar lagi.', true);
  }
}

pasteButton.addEventListener('click', async () => {
  try {
    linkInput.value = (await navigator.clipboard.readText()).trim();
    linkInput.focus();
  } catch {
    showStatus('Browser nggak ngizinin baca clipboard. Tempel manual ya.', true);
  }
});

downloadForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const pageLink = linkInput.value.trim();
  if (!/^https?:\/\/\S+$/i.test(pageLink)) {
    showStatus('Link nggak valid. Contoh: https://www.tiktok.com/@user/video/123', true);
    return;
  }
  resultBox.hidden = true;
  submitButton.disabled = true;
  showStatus('Mengambil data… (kalau satu sumber error, otomatis dicoba sumber lain)');
  try {
    const resultData = await sendRequest({ action: 'download', url: pageLink });
    showStatus('');
    showResult(resultData);
  } catch (error) {
    // verifikasi udah lewat 30 menit -> kunci lagi & minta verifikasi ulang
    if (error.needVerify && turnstileSiteKey) {
      showStatus('Verifikasi keamanan udah habis, verifikasi lagi ya.', true);
      showTurnstile();
      return;
    }
    showStatus(error.message || 'Gagal mengambil data. Coba lagi nanti.', true);
  } finally {
    if (!downloadForm.classList.contains('is-locked')) submitButton.disabled = false;
  }
});

startPage();
