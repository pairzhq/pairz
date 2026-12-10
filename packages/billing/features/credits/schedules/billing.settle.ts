// Each day, what's come due is written: the trial, this period's credits, a waiver that ended.
export default { cron: "20 0 * * *", call: "billing.settle", input: {} };
