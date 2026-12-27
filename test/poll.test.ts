import { describe, expect, it, vi } from "vitest";
import { createPoll } from "../src/poll.ts";

describe("createPoll", () => {
  it("skips a tick while waiting, and drops an answer older than a newer call", async () => {
    const answers: Array<(value: number) => void> = [];
    const read = vi.fn(() => new Promise<number>((resolve) => answers.push(resolve)));
    const apply = vi.fn();
    const { refresh, tick } = createPoll(read, apply, () => {});
    tick();
    tick();
    expect(read).toHaveBeenCalledTimes(1);
    const newer = refresh();
    answers[1]!(2);
    await newer;
    answers[0]!(1);
    await Promise.resolve();
    expect(apply.mock.calls).toEqual([[2]]);
    tick();
    expect(read).toHaveBeenCalledTimes(3);
  });
});
