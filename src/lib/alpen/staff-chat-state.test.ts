import assert from "node:assert/strict";
import test from "node:test";
import { addHiddenMessageId, insertChatEmoji, parseHiddenMessageIds } from "./staff-chat-state.ts";

test("hidden chat messages are read as unique IDs", () => {
  assert.deepEqual(parseHiddenMessageIds(null), []);
  assert.deepEqual(parseHiddenMessageIds('["first","first","second"]'), ["first", "second"]);
});

test("invalid hidden-message data is reported", () => {
  assert.throws(() => parseHiddenMessageIds('{"message":"hidden"}'));
  assert.throws(() => parseHiddenMessageIds('["", 4]'));
});

test("hiding a message preserves existing IDs without duplicates", () => {
  assert.deepEqual(addHiddenMessageId(["first", "second"], "first"), ["first", "second"]);
  assert.deepEqual(addHiddenMessageId(["first"], "second"), ["first", "second"]);
});

test("emoji insertion respects the selection and character limit", () => {
  assert.deepEqual(insertChatEmoji("helloWorld", "😀", 5, 5), {
    text: "hello😀World",
    cursor: 7,
  });
  assert.equal(insertChatEmoji("a".repeat(799), "😀", 799, 799), null);
});
