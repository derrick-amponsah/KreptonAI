import { esc } from "./escape";

/** Minimal enquiry form; the edge posts it to the API and shows "Received" only after it's stored. */
export function enquiryForm(notice: string, recipient = ""): string {
  return `<section id="enquiry" class="s-enquiry"><h2>Send an enquiry</h2>
<form method="post" action="/_krepton/enquiry">
<label>Your name<input name="name" required maxlength="120"></label>
<label>Phone or email<input name="contact" required maxlength="160"></label>
<label>Message<textarea name="message" required maxlength="2000"></textarea></label>
<input name="website" tabindex="-1" autocomplete="off" class="hp" aria-hidden="true">
<p class="notice">${recipient ? `Your message goes to ${esc(recipient)}. ` : ""}${esc(notice)}</p>
<button class="btn" type="submit">Send enquiry</button></form></section>`;
}
