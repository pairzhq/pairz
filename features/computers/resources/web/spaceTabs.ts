// The computer, then what goes with it: its environment (and the apps', apps/web.tsx).
export default {
  computer: {
    title: "Computer",
    view: "computer.space",
    icon: "computer",
    order: 40,
    own: "Computers",
  },
  env: { title: "Environment", view: "env.space", icon: "lock", under: "computer", order: 10 },
};
