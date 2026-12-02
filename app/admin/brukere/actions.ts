"use server";

import { revalidatePath } from "next/cache";
import { getSite } from "../../../lib/site";
import { currentEditor } from "../../../lib/cms/auth";
import { addEditorAccount, changeEditorAccess } from "../../../lib/cms/editor-accounts";
import { CmsError } from "../../../lib/cms/model";

export type UserFormState = { error?: string; success?: string; email?: string };

export async function saveUserAccess(_: UserFormState, form: FormData): Promise<UserFormState> {
  const email = form.get("email");
  try {
    const site = getSite();
    const actor = await currentEditor(site);
    if (form.has("id")) {
      await changeEditorAccess(site, actor, form.get("id"), form.get("role"), form.get("revision"));
    } else {
      await addEditorAccount(site, actor, email, form.get("role"));
    }
    revalidatePath("/admin/brukere");
    return {
      success: form.has("id")
        ? "Tilgangen er lagret."
        : "Tilgangen er lagt til. Be brukeren åpne redaksjonen og be om en innloggingslenke.",
    };
  } catch (error) {
    return {
      email: typeof email === "string" ? email.slice(0, 254) : undefined,
      error: error instanceof CmsError ? error.message : "Kunne ikke lagre tilgangen. Prøv igjen.",
    };
  }
}
