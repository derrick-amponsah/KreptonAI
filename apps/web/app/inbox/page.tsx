import { redirect } from "next/navigation";

/** The Inbox is now Messages. Old links and bookmarks land there. */
export default function InboxPage() {
  redirect("/messages");
}
