export const SENSITIVITY_PRESETS = Object.freeze({
  'very-sensitive': { label: 'ไวมาก', maxPullPixels: 72 },
  sensitive: { label: 'ไว', maxPullPixels: 110 },
  normal: { label: 'ปกติ', maxPullPixels: 160 },
  precise: { label: 'แม่นยำ', maxPullPixels: 220 },
  'long-pull': { label: 'ลากยาว', maxPullPixels: 300 },
  custom: { label: 'กำหนดเอง', maxPullPixels: 180 },
});

export function getMaxPullPixels(preset = 'normal', customPull = 180) {
  if (preset === 'custom') {
    return Math.max(80, Math.min(340, Number(customPull) || 180));
  }
  return SENSITIVITY_PRESETS[preset]?.maxPullPixels
    ?? SENSITIVITY_PRESETS.normal.maxPullPixels;
}

export function calculatePullDistance(deltaPixels, maxPullPixels) {
  const maximum = Math.max(1, Number(maxPullPixels) || 160);
  return Math.max(0, Math.min(1, Number(deltaPixels) / maximum));
}

export function mapPullDistanceToPower(pullDistance) {
  const pull = Math.max(0, Math.min(1, Number(pullDistance) || 0));
  return Math.round((0.08 + 0.92 * pull ** 0.88) * 1000) / 1000;
}
