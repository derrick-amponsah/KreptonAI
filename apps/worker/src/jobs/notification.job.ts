import type { Job } from "bullmq";
import nodemailer from "nodemailer";
import { systemDb } from "@krepton/db";

const mail = nodemailer.createTransport(process.env.SMTP_URL ?? "smtp://localhost:1025");

/** Account emails, and enquiry and paid-order alerts to the business (ENQ-03). */
export async function notificationJob(job: Job<{ enquiryId?: string; orderId?: string; workspaceId?: string; to?: string; subject?: string; text?: string; replyTo?: string }>) {
  // Account emails from the API: verification and password reset links (AUTH).
  if (job.name === "notify.email" && job.data.to && job.data.subject && job.data.text) {
    await mail.sendMail({ from: process.env.EMAIL_FROM, to: job.data.to, subject: job.data.subject, text: job.data.text, ...(job.data.replyTo ? { replyTo: job.data.replyTo } : {}) });
  }
  if (job.name === "notify.enquiry" && job.data.enquiryId) {
    const e = await systemDb.enquiry.findUniqueOrThrow({ where: { id: job.data.enquiryId }, include: { form: true, project: true } });
    const p = e.payloadJson as { name: string; contact: string; message: string };
    await mail.sendMail({ from: process.env.EMAIL_FROM, to: e.form.recipientEmail, subject: `New enquiry for ${e.project.name}`, text: `${p.name} (${p.contact}) wrote:\n\n${p.message}` });
  }
  if (job.name === "notify.order_paid" && job.data.orderId) {
    const o = await systemDb.order.findUniqueOrThrow({ where: { id: job.data.orderId }, include: { project: { include: { enquiryForms: true } } } });
    const to = o.project.enquiryForms[0]?.recipientEmail;
    if (to) await mail.sendMail({ from: process.env.EMAIL_FROM, to, subject: `Order ${o.reference} is paid`, text: `Order ${o.reference} was confirmed by your payment provider. You can fulfil it now.` });
  }
}
