import { describe, expect, it, vi } from "vitest";
import { createAction } from "../src/action.ts";

describe("createAction", () => {
  it("drops a second call while one runs, and takes the next one after it", async () => {
    let fail = () => {};
    const task = vi.fn(
      () => new Promise<void>((_resolve, reject) => (fail = () => reject(new Error("no")))),
    );
    const { run } = createAction();
    const first = run(task);
    await run(task);
    expect(task).toHaveBeenCalledTimes(1);
    fail();
    await first;
    void run(task);
    expect(task).toHaveBeenCalledTimes(2);
  });
});
