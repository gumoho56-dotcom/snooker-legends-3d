const DEFAULT_SETTINGS = Object.freeze({
  musicVolume: 35,
  effectsVolume: 70,
  graphicsQuality: 'medium',
  cameraSensitivity: 50,
  language: 'th',
  displayMode: 'auto',
  clothColor: 'classic-green',
  cueStyle: 'classic-wood',
  cueSensitivity: 'normal',
  customPullDistance: 180,
  aimingMode: 'independent',
  aimingSensitivity: 1,
});

export function getSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem('snooker-settings') ?? '{}');
    return { ...DEFAULT_SETTINGS, ...stored };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  const merged = { ...getSettings(), ...settings };
  try {
    localStorage.setItem('snooker-settings', JSON.stringify(merged));
  } catch {
    // Settings remain available for the current session.
  }
  return merged;
}
