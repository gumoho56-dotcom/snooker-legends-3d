export const BOT_MATCH_STATES = Object.freeze({
  MATCH_SETUP: 'MATCH_SETUP',
  HUMAN_TURN: 'HUMAN_TURN',
  HUMAN_AIMING: 'HUMAN_AIMING',
  HUMAN_SHOOTING: 'HUMAN_SHOOTING',
  WAITING_FOR_BALLS: 'WAITING_FOR_BALLS',
  VALIDATING_SHOT: 'VALIDATING_SHOT',
  BOT_TURN: 'BOT_TURN',
  BOT_ANALYZING: 'BOT_ANALYZING',
  BOT_AIMING: 'BOT_AIMING',
  BOT_SHOOTING: 'BOT_SHOOTING',
  MATCH_FINISHED: 'MATCH_FINISHED',
});

const TRANSITIONS = Object.freeze({
  MATCH_SETUP: ['HUMAN_TURN'],
  HUMAN_TURN: ['HUMAN_AIMING', 'MATCH_FINISHED'],
  HUMAN_AIMING: ['HUMAN_SHOOTING', 'HUMAN_TURN'],
  HUMAN_SHOOTING: ['WAITING_FOR_BALLS'],
  WAITING_FOR_BALLS: ['VALIDATING_SHOT'],
  VALIDATING_SHOT: ['HUMAN_TURN', 'BOT_TURN', 'MATCH_FINISHED'],
  BOT_TURN: ['BOT_ANALYZING', 'MATCH_FINISHED'],
  BOT_ANALYZING: ['BOT_AIMING', 'BOT_TURN'],
  BOT_AIMING: ['BOT_SHOOTING', 'BOT_TURN'],
  BOT_SHOOTING: ['WAITING_FOR_BALLS'],
  MATCH_FINISHED: [],
});

export class BotMatchStateMachine {
  constructor() {
    this.state = BOT_MATCH_STATES.MATCH_SETUP;
  }

  transition(nextState) {
    if (nextState === this.state) return this.state;
    if (!TRANSITIONS[this.state]?.includes(nextState)) {
      throw new Error(`ไม่สามารถเปลี่ยนสถานะจาก ${this.state} ไป ${nextState}`);
    }
    this.state = nextState;
    return this.state;
  }

  is(state) {
    return this.state === state;
  }
}
