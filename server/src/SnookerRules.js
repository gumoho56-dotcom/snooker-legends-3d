export const BALL_VALUES = Object.freeze({
  red: 1,
  yellow: 2,
  green: 3,
  brown: 4,
  blue: 5,
  pink: 6,
  black: 7,
  cue: 0,
});

export const COLOR_SEQUENCE = Object.freeze([
  'yellow',
  'green',
  'brown',
  'blue',
  'pink',
  'black',
]);

function firstContactType(match, firstContact) {
  if (!firstContact) return null;
  return match.balls.find((ball) => ball.id === firstContact)?.type ?? null;
}

export function evaluateShot(match, shotResult) {
  const {
    potEvents = [],
    firstContact = null,
    cueBallPotted = false,
  } = shotResult;
  const pottedTypes = potEvents
    .filter((event) => event.ballType !== 'cue')
    .map((event) => event.ballType);
  const firstContactTypeValue = firstContactType(match, firstContact);
  const target = match.currentTarget;
  const redsRemain = match.redsRemaining > 0;
  let foul = false;
  let foulPoints = 4;
  let points = 0;
  let nextTarget = target;
  let redsRemaining = match.redsRemaining;
  let frameComplete = false;
  let nextTurn = (match.turnIndex + 1) % match.players.length;

  if (cueBallPotted || !firstContactTypeValue) {
    foul = true;
  } else if (target === 'red') {
    if (firstContactTypeValue !== 'red') {
      foul = true;
      foulPoints = Math.max(4, BALL_VALUES[firstContactTypeValue] ?? 4);
    } else {
      const redCount = pottedTypes.filter((type) => type === 'red').length;
      const wrongColor = pottedTypes.find((type) => type !== 'red');
      if (wrongColor) {
        foul = true;
        foulPoints = Math.max(4, BALL_VALUES[wrongColor] ?? 4);
      } else {
        points = redCount;
        redsRemaining -= redCount;
        nextTarget = redCount > 0 ? 'color' : 'red';
        if (redCount > 0) {
          match.requiredColor = COLOR_SEQUENCE.find(
            (type) => match.balls.some(
              (ball) => ball.active && ball.type === type,
            ),
          ) ?? null;
        }
        if (redCount > 0) nextTurn = match.turnIndex;
      }
    }
  } else if (target === 'color') {
    const targetColor = match.requiredColor
      ?? COLOR_SEQUENCE.find(
        (type) => match.balls.some(
          (ball) => ball.active && ball.type === type,
        ),
      );
    if (firstContactTypeValue !== targetColor) {
      foul = true;
      foulPoints = Math.max(4, BALL_VALUES[firstContactTypeValue] ?? 4);
    } else {
      const targetPotted = pottedTypes.includes(targetColor);
      const wrongPot = pottedTypes.find((type) => type !== targetColor);
      if (!targetPotted || wrongPot) {
        foul = true;
        foulPoints = Math.max(4, BALL_VALUES[wrongPot ?? targetColor] ?? 4);
      } else {
        points = BALL_VALUES[targetColor];
        nextTarget = redsRemaining > 0 ? 'red' : 'color';
        match.requiredColor = redsRemaining > 0
          ? null
          : COLOR_SEQUENCE[COLOR_SEQUENCE.indexOf(targetColor) + 1] ?? null;
        nextTurn = match.turnIndex;
      }
    }
  } else {
    const targetColor = target;
    if (firstContactTypeValue !== targetColor) {
      foul = true;
      foulPoints = Math.max(4, BALL_VALUES[firstContactTypeValue] ?? 4);
    } else if (!pottedTypes.includes(targetColor)) {
      nextTurn = (match.turnIndex + 1) % match.players.length;
    } else {
      const wrongPot = pottedTypes.find((type) => type !== targetColor);
      if (wrongPot) {
        foul = true;
        foulPoints = Math.max(4, BALL_VALUES[wrongPot] ?? 4);
      } else {
        points = BALL_VALUES[targetColor];
        const nextIndex = COLOR_SEQUENCE.indexOf(targetColor) + 1;
        nextTarget = COLOR_SEQUENCE[nextIndex] ?? null;
        nextTurn = match.turnIndex;
        frameComplete = !nextTarget;
      }
    }
  }

  if (foul) {
    points = 0;
    nextTurn = (match.turnIndex + 1) % match.players.length;
  }

  return {
    foul,
    foulPoints,
    points,
    nextTarget,
    redsRemaining,
    nextTurn,
    frameComplete,
    pottedTypes,
    firstContactType: firstContactTypeValue,
  };
}
