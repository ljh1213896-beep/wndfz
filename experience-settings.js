const musicPreference = 'warm-house-music-muted';

export function musicMuted() {
  return sessionStorage.getItem(musicPreference) === 'true';
}

export function setMusicMuted(muted) {
  sessionStorage.setItem(musicPreference, String(muted));
}

export function syncExperienceMusic(audio) {
  const sync = () => { audio.muted = musicMuted(); };
  sync();
  window.addEventListener('storage', event => {
    if (event.key === musicPreference) sync();
  });
}

export function experienceCommand(command) {
  if (window === window.parent) return false;
  return !window.parent.dispatchEvent(new CustomEvent('warm-house-command', {
    cancelable:true, detail:command,
  }));
}
