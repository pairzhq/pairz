// Chat's welcome, for who runs the org: choosing its tier as they start.
export default {
  tiers: {
    title: "How hard should your agents think?",
    description: "Pick the default for new chats. Anyone can switch a chat's tier as they " +
      "write, and you can change this any time in your org's settings.",
    view: "tiers.setup",
    order: 30,
    roles: ["owner", "admin"],
  },
};
