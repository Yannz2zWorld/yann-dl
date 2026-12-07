'use strict';
// Semua permintaan dikirim POST ke "/" (alamat halaman sendiri). Sebelum lolos verifikasi Cloudflare, kolom link dikunci (abu-abu).

const downloadForm = document.getElementById('downloadForm');
const linkInput = document.getElementById('linkInput');
const pasteButton = document.getElementById('pasteButton');
const submitButton = document.getElementById('submitButton');
const statusText = document.getElementById('statusText');
const resultBox = document.getElementById('resultBox');
const thumbImage = document.getElementById('thumbImage');
const platformText = document.getElementById('platformText');
const titleText = document.getElementById('titleText');
const fileList = document.getElementById('fileList');
const verifyBox = document.getElementById('verifyBox');
const turnstileBox = document.getElementById('turnstileBox');
const TURNSTILE_SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileReady';

const TYPE_NAMES = { video: 'Video', audio: 'Audio', image: 'Gambar', file: 'File' };

function showStatus(message, isError = false) {
  statusText.textContent = message;
  statusText.classList.toggle('is-error', isError);
  statusText.hidden = !message;
}

function makePlayer(fileItem) {
  const player = document.createElement(fileItem.type === 'audio' ? 'audio' : 'video');
  player.className = 'player';
  player.src = fileItem.url;
  player.controls = true;
  player.preload = 'metadata';
  player.setAttribute('playsinline', '');
  player.referrerPolicy = 'no-referrer';
  player.addEventListener('error', () => {
    const notice = document.createElement('p');
    notice.className = 'player-note';
    notice.textContent = 'Nggak bisa diputar di sini, langsung unduh aja.';
    player.replaceWith(notice);
  });
  return player;
}

function makeFileRow(fileItem) {
  const row = document.createElement('li');
  const rowTop = document.createElement('div');
  rowTop.className = 'file-row';
  if (fileItem.type === 'image') {
    const preview = document.createElement('img');
    preview.className = 'preview';
    preview.src = fileItem.url;
    preview.alt = '';
    preview.loading = 'lazy';
    preview.referrerPolicy = 'no-referrer';
    rowTop.append(preview);
  } else {
    const typeText = document.createElement('span');
    typeText.className = 'file-type';
    typeText.textContent = TYPE_NAMES[fileItem.type] || 'File';
    rowTop.append(typeText);
  }
  const labelText = document.createElement('span');
  labelText.className = 'file-label';
  labelText.textContent = fileItem.label || TYPE_NAMES[fileItem.type];
  rowTop.append(labelText);

  // video & audio bisa diputar dulu sebelum diunduh, gambar bisa dibuka besar
  if (fileItem.type === 'video' || fileItem.type === 'audio' || fileItem.type === 'image') {
    const viewButton = document.createElement('button');
    viewButton.type = 'button';
    viewButton.className = 'file-view';
    viewButton.textContent = fileItem.type === 'image' ? 'Lihat' : 'Putar';
    viewButton.addEventListener('click', () => {
      const shownView = row.querySelector('.player, .player-note, .large-image');
      if (shownView) {
        shownView.remove();
        viewButton.textContent = fileItem.type === 'image' ? 'Lihat' : 'Putar';
        return;
      }
      if (fileItem.type === 'image') {
        const largeImage = document.createElement('img');
        largeImage.className = 'large-image';
        largeImage.src = fileItem.url;
        largeImage.alt = '';
        largeImage.referrerPolicy = 'no-referrer';
        row.append(largeImage);
      } else {
        const player = makePlayer(fileItem);
        row.append(player);
        player.play().catch(() => {});
      }
      viewButton.textContent = 'Tutup';
    });
    rowTop.append(viewButton);
  }

  const downloadLink = document.createElement('a');
  downloadLink.className = 'file-get';
  downloadLink.href = fileItem.url;
  downloadLink.target = '_blank';
  downloadLink.rel = 'noopener noreferrer';
  downloadLink.referrerPolicy = 'no-referrer';
  downloadLink.download = '';
  downloadLink.textContent = 'Unduh';
  rowTop.append(downloadLink);
  row.append(rowTop);
  return row;
}

function showResult(resultData) {
  platformText.textContent = resultData.platform;
  titleText.textContent = resultData.title || 'Tanpa judul';
  thumbImage.hidden = !resultData.thumbnail;
  if (resultData.thumbnail) thumbImage.src = resultData.thumbnail;
  fileList.replaceChildren(...resultData.files.map(makeFileRow));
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
