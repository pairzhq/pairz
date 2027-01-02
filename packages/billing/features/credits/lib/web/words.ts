/** Words of Billing's, to be changed by the app (`billing.<key>`). */
import { defineWords } from "pairz/web/words";

export const PHRASES = {
  // Its tab, in the org's Settings
  tab: "Billing",
  // What the org uses that it isn't charged for, against its limit
  uncharged: "Work you aren't charged for",
  unchargedUsed: "{percent} used this month",
  unchargedAbout:
    "Some agents work at no charge, up to a limit each month. It starts over {day}. While you have credits, everything else works past it.",
  unchargedReached:
    "Those agents have stopped until {day}. Everything that uses credits keeps working.",
  unchargedLimitReached: "Limit reached",
  unchargedNearLimit: "Near the limit",
  unchargedCost: "For staff: it cost {cost} of {limit}.",
};

export const say = defineWords("billing", PHRASES);
