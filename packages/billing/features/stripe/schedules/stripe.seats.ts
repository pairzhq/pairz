// Each day, a subscription's seats brought to the org's people.
export default { cron: "40 0 * * *", call: "stripe.seats", input: {} };
