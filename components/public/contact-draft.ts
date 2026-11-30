export type DraftFields = {
  name: string;
  email: string;
  subject: string;
  message: string;
};
export function contactDraft(
  recipient: string | undefined,
  fields: DraftFields,
  english: boolean,
): string | undefined {
  if (
    !recipient ||
    !/^mailto:[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(recipient)
  )
    return undefined;
  const subject =
    fields.subject.trim().replace(/[\r\n]/g, " ") ||
    (english ? "Website enquiry" : "Henvendelse fra nettstedet");
  const signature = [fields.name.trim(), fields.email.trim()]
    .filter(Boolean)
    .join("\r\n");
  const body = [fields.message.trim(), signature]
    .filter(Boolean)
    .join("\r\n\r\n");
  return (
    recipient +
    "?subject=" +
    encodeURIComponent(subject) +
    "&body=" +
    encodeURIComponent(body)
  );
}
