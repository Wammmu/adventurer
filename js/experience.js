/* Persistent BGM controls and the entrance gate. No network upload of local audio. */
(() => {
  'use strict';
  const get = id => document.getElementById(id);
  const audio = get('bgm-audio');
  const panel = get('bgm-panel');
  const toggle = get('bgm-toggle');
  const play = get('bgm-play');
  const trackSelect = get('bgm-track');
  const status = get('bgm-status');
  const volume = get('bgm-volume');
  const progress = get('bgm-progress');
  const gate = get('entry-gate');
  const config = window.VELONIA_AUDIO || { tracks: [], volume: 0.35 };
  const tracks = (config.tracks || []).filter(t => t && t.src && t.title).map(t => ({ ...t }));
  let localUrl = null;
  let opening = false;
  let gateTimer;
  let currentTrack = 0;
  const settingsKey = 'velonia-bgm-settings-v1';
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(settingsKey)) || {}; } catch {}
  const clamp = n => Math.min(1, Math.max(0, n));
  audio.volume = clamp(Number.isFinite(saved.volume) ? saved.volume : config.volume ?? 0.35);
  audio.muted = saved.muted === true;
  audio.loop = saved.loop !== false;

  function saveSettings() {
    try { localStorage.setItem(settingsKey, JSON.stringify({ volume: audio.volume, muted: audio.muted, loop: audio.loop })); } catch {}
  }
  function formatTime(value) {
    if (!Number.isFinite(value) || value < 0) return '0:00';
    const seconds = Math.floor(value);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }
  function updateControls() {
    const playing = !audio.paused && !audio.ended;
    play.textContent = playing ? '일시정지' : '재생';
    play.setAttribute('aria-label', playing ? 'BGM 일시정지' : 'BGM 재생');
    get('bgm-toggle-label').textContent = playing ? 'BGM 재생 중' : 'BGM';
    toggle.classList.toggle('is-playing', playing);
    get('bgm-mute').textContent = audio.muted ? '음소거 해제' : '음소거';
    get('bgm-mute').setAttribute('aria-pressed', String(audio.muted));
    get('bgm-loop').textContent = audio.loop ? '반복 켜짐' : '반복 꺼짐';
    get('bgm-loop').setAttribute('aria-pressed', String(audio.loop));
    volume.value = String(Math.round(audio.volume * 100));
    get('bgm-volume-label').textContent = `${Math.round(audio.volume * 100)}%`;
    const duration = Number.isFinite(audio.duration) ? audio.duration : 0;
    progress.disabled = duration <= 0;
    progress.value = duration > 0 ? String(audio.currentTime / duration * 100) : '0';
    get('bgm-time').textContent = `${formatTime(audio.currentTime)} / ${formatTime(duration)}`;
  }
  function fillTracks() {
    trackSelect.replaceChildren();
    if (!tracks.length) {
      const option = document.createElement('option');
      option.textContent = '등록된 기본 BGM이 없습니다';
      trackSelect.append(option);
    } else tracks.forEach((track, index) => {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = track.title;
      trackSelect.append(option);
    });
    trackSelect.disabled = tracks.length === 0;
    play.disabled = tracks.length === 0;
  }
  function selectTrack(index) {
    if (!tracks[index]) return;
    audio.pause();
    currentTrack = index;
    trackSelect.value = String(index);
    audio.src = tracks[index].src;
    audio.load();
    status.textContent = tracks[index].title;
    updateControls();
  }
  async function startMusic() {
    if (!tracks.length) { status.textContent = '내 음원을 선택하면 재생할 수 있습니다.'; return; }
    try {
      await audio.play();
      status.textContent = tracks[currentTrack].title;
    } catch (error) {
      if (error.name === 'AbortError') return;
      status.textContent = error.name === 'NotAllowedError'
        ? '재생 버튼을 눌러 음악을 시작해 주세요.'
        : '음원을 재생할 수 없습니다. 파일 형식이나 경로를 확인해 주세요.';
    }
    updateControls();
  }
  function setPanel(open) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) get('bgm-close').focus();
  }
  toggle.addEventListener('click', () => setPanel(panel.hidden));
  get('bgm-close').addEventListener('click', () => { setPanel(false); toggle.focus(); });
  panel.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); setPanel(false); toggle.focus(); }
  });
  play.addEventListener('click', () => audio.paused ? startMusic() : audio.pause());
  get('bgm-mute').addEventListener('click', () => { audio.muted = !audio.muted; saveSettings(); updateControls(); });
  get('bgm-loop').addEventListener('click', () => { audio.loop = !audio.loop; saveSettings(); updateControls(); });
  volume.addEventListener('input', () => { audio.volume = clamp(Number(volume.value) / 100); saveSettings(); updateControls(); });
  progress.addEventListener('input', () => {
    if (Number.isFinite(audio.duration) && audio.duration > 0) audio.currentTime = audio.duration * Number(progress.value) / 100;
    updateControls();
  });
  trackSelect.addEventListener('change', () => { const wasPlaying = !audio.paused; selectTrack(Number(trackSelect.value)); if (wasPlaying) startMusic(); });
  get('bgm-file').addEventListener('change', e => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('audio/') && !/\.(mp3|ogg|wav|m4a|aac|flac)$/i.test(file.name)) {
      status.textContent = '지원되는 오디오 파일을 선택해 주세요.';
      e.target.value = '';
      return;
    }
    audio.pause();
    if (localUrl) URL.revokeObjectURL(localUrl);
    localUrl = URL.createObjectURL(file);
    const oldLocal = tracks.findIndex(t => t.local);
    const track = { title: file.name, src: localUrl, local: true };
    if (oldLocal >= 0) tracks[oldLocal] = track; else tracks.push(track);
    fillTracks();
    selectTrack(oldLocal >= 0 ? oldLocal : tracks.length - 1);
    startMusic();
  });
  ['play', 'pause', 'ended', 'volumechange', 'timeupdate', 'loadedmetadata', 'durationchange', 'emptied'].forEach(event => audio.addEventListener(event, updateControls));
  audio.addEventListener('error', () => { status.textContent = '음원을 불러올 수 없습니다. 다른 음원을 선택해 주세요.'; updateControls(); });
  window.addEventListener('pagehide', () => { audio.pause(); });
  window.addEventListener('beforeunload', () => { if (localUrl) URL.revokeObjectURL(localUrl); });
  fillTracks();
  if (tracks.length) selectTrack(0);
  updateControls();

  function finishEntry() {
    clearTimeout(gateTimer);
    if (gate.open) gate.close();
    document.body.classList.remove('at-gate');
    gate.classList.remove('opening');
    get('open-gate').disabled = false;
    opening = false;
    get('main').focus({ preventScroll: true });
  }
  function enter(animate) {
    if (opening) return;
    opening = true;
    get('open-gate').disabled = true;
    // Start inside the entrance click to preserve the browser's user activation.
    // Both entry buttons start music; animation is the only difference.
    if (tracks.length && audio.paused) startMusic();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animate || reduced) { finishEntry(); return; }
    gate.classList.add('opening');
    document.body.classList.add('world-unfolding');
    gateTimer = setTimeout(finishEntry, 1550);
  }
  function showEntry() {
    if (gate.open) return;
    document.body.classList.add('at-gate');
    document.body.classList.remove('world-unfolding');
    gate.showModal();
    get('open-gate').focus();
  }
  get('open-gate').addEventListener('click', () => enter(true));
  get('skip-gate').addEventListener('click', () => enter(false));
  gate.addEventListener('cancel', e => { e.preventDefault(); if (opening) finishEntry(); else enter(false); });
  get('replay-intro').addEventListener('click', showEntry);
  // Show the gate on every document load, including reloads and direct links.
  // Hash navigation within the open site does not restart the introduction.
  showEntry();
  window.addEventListener('pageshow', event => { if (event.persisted) showEntry(); });
})();
