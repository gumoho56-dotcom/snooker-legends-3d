import test from 'node:test';
import assert from 'node:assert/strict';
import { createAppStore } from '../src/state/appStore.js';

test('app store merges state and returns immutable snapshots', () => {
  const store = createAppStore({ screen: 'home', ready: false });
  store.setState({ ready: true });

  const snapshot = store.getState();
  snapshot.screen = 'settings';

  assert.deepEqual(store.getState(), { screen: 'home', ready: true });
});

test('app store notifies subscribers and supports unsubscribe', () => {
  const store = createAppStore({ count: 0 });
  const updates = [];
  const unsubscribe = store.subscribe((state) => updates.push(state.count));

  store.setState({ count: 1 });
  unsubscribe();
  store.setState({ count: 2 });

  assert.deepEqual(updates, [1]);
});

test('app store rejects invalid updates', () => {
  const store = createAppStore();
  assert.throws(() => store.setState(null), /objects/);
  assert.throws(() => store.setState([]), /objects/);
});
