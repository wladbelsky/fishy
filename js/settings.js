'use strict';
/* Browser-only settings drawer. Inside Wallpaper Engine this does nothing — WE has its own UI. */
if (!window.wallpaperRegisterAudioListener) {
  const g = document.getElementById('gear');
  if (g) g.hidden = false;
}
