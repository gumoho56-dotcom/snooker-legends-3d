export function createAppStore(initialState = {}) {
  let state = { ...initialState };
  const listeners = new Set();

  function getState() {
    return { ...state };
  }

  function setState(update) {
    if (!update || typeof update !== 'object' || Array.isArray(update)) {
      throw new TypeError('App state updates must be objects');
    }

    const previousState = state;
    state = { ...state, ...update };
    listeners.forEach((listener) => listener(getState(), previousState));
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') {
      throw new TypeError('State listeners must be functions');
    }

    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return { getState, setState, subscribe };
}
