// As each month begins, what it pays partners is ready for staff to approve.
export default { cron: "30 6 1 * *", call: "payout.prepare", input: {} };
