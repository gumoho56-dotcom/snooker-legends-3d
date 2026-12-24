import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BotMatchStateMachine,
  BOT_MATCH_STATES,
} from '../src/game/BotMatchStateMachine.js';

test('bot match state machine prevents invalid turn transitions', () => {
  const machine = new BotMatchStateMachine();
  machine.transition(BOT_MATCH_STATES.HUMAN_TURN);
  machine.transition(BOT_MATCH_STATES.HUMAN_AIMING);
  machine.transition(BOT_MATCH_STATES.HUMAN_SHOOTING);
  machine.transition(BOT_MATCH_STATES.WAITING_FOR_BALLS);
  machine.transition(BOT_MATCH_STATES.VALIDATING_SHOT);
  machine.transition(BOT_MATCH_STATES.BOT_TURN);

  assert.equal(machine.state, BOT_MATCH_STATES.BOT_TURN);
  assert.throws(
    () => machine.transition(BOT_MATCH_STATES.HUMAN_SHOOTING),
    /ไม่สามารถเปลี่ยนสถานะ/,
  );
});
