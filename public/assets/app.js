'use strict';
// Kirim link ke /api/download, tampilkan daftar file yang bisa diunduh.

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
    const response = await fetch('/api/download?url=' + encodeURIComponent(pageLink));
    const resultData = await response.json().catch(() => null);
    if (!response.ok || !resultData || !resultData.status) throw new Error((resultData && resultData.message) || 'Gagal mengambil data.');
    showStatus('');
    showResult(resultData);
  } catch (error) {
    showStatus(error.message || 'Gagal mengambil data. Coba lagi nanti.', true);
  } finally {
    submitButton.disabled = false;
  }
});
