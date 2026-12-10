// Starting one; then what agents wait on you for in other chats (on the rail too).
export default {
  start: { view: "new-thread", order: 0, rail: "new-thread.rail" },
  asks: { view: "chat.waiting", order: 5, rail: "chat.waiting.rail" },
};
