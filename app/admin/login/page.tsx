import { redirect } from "next/navigation";
import { getSite } from "../../../lib/site";
import { currentEditor } from "../../../lib/cms/auth";
import LoginForm from "./form";
export default async function Login({
  searchParams,
}: {
  searchParams: Promise<{ retur?: string }>;
}) {
  const report = (await searchParams).retur === "rapport";
  if (!report && (await currentEditor(getSite()))) redirect("/admin");
  return (
    <section className="bk-login">
      <h1>Logg inn</h1>
      <p>Bruk din personlige redaktørkonto.</p>
      <LoginForm report={report} />
    </section>
  );
}
