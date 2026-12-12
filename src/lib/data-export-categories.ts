/** Kinds of data a person can pick for an export. Shared by the account page and the server. */
export const DATA_EXPORT_CATEGORIES = [
  { id: "profile", label: "Profile & account", hint: "Username, bio, settings, email" },
  { id: "things", label: "My Things", hint: "Things you posted" },
  { id: "quotes", label: "Quotes", hint: "Quotes you posted" },
  { id: "comments", label: "Comments", hint: "Comments you wrote" },
  { id: "votes", label: "Votes", hint: "Your Same / Nah votes" },
  { id: "connections", label: "Watchers & Watching", hint: "Who you watch and who watches you" },
  { id: "feedback", label: "Feedback", hint: "Feedback you sent" },
  { id: "mentions", label: "Mentions", hint: "Mentions you made" },
] as const;

export type DataExportCategory = (typeof DATA_EXPORT_CATEGORIES)[number]["id"];

export const ALL_DATA_EXPORT_CATEGORIES: DataExportCategory[] = DATA_EXPORT_CATEGORIES.map(
  (item) => item.id,
);
