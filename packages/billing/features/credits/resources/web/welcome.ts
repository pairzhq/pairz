// Chat's welcome, for who runs a team org: it comes with no credits, so a plan first.
export default {
  plan: {
    title: "Choose a plan",
    description: "Your agents start working once the org has credits.",
    view: "billing.setup",
    order: 5,
    roles: ["owner", "admin"],
    orgs: ["team"],
  },
};
