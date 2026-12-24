export const BOT_DIFFICULTIES = Object.freeze({
  easy: {
    label: 'ง่าย',
    candidateLimit: 1,
    thinkingMs: 1200,
    angleError: 0.09,
    powerError: 0.12,
  },
  normal: {
    label: 'ปานกลาง',
    candidateLimit: 3,
    thinkingMs: 820,
    angleError: 0.045,
    powerError: 0.065,
  },
  hard: {
    label: 'ยาก',
    candidateLimit: 6,
    thinkingMs: 580,
    angleError: 0.022,
    powerError: 0.032,
  },
  expert: {
    label: 'เซียน',
    candidateLimit: 12,
    thinkingMs: 380,
    angleError: 0.008,
    powerError: 0.014,
  },
});

export function getBotDifficulty(difficulty) {
  return BOT_DIFFICULTIES[difficulty] ?? BOT_DIFFICULTIES.normal;
}
