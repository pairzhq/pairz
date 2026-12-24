// Each day, payouts not sent yet go again, and those sent are asked after.
export default { cron: "50 6 * * *", call: "payout.check", input: {} };
