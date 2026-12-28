/** A poll that takes longer than this no longer holds back the next one. */
const STALLED_MS = 10_000;

/**
 * Wraps a read of the server's state. Only the answer to the newest call is applied, and
 * `tick` skips its turn while a call is still waiting.
 */
export function createPoll<T>(
  read: () => Promise<T>,
  apply: (value: T) => void,
  fail: (e: unknown) => void,
) {
  let latest = 0;
  let since = 0; // when the call being waited for began; 0 when none is
  const refresh = async () => {
    const mine = ++latest;
    since = Date.now();
    try {
      const value = await read();
      if (mine === latest) apply(value);
    } catch (e) {
      if (mine === latest) fail(e);
    } finally {
      if (mine === latest) since = 0;
    }
  };
  const tick = () => {
    if (!since || Date.now() - since > STALLED_MS) void refresh();
  };
  return { refresh, tick };
}
