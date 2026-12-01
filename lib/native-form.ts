/** A browser can submit the HTML before React attaches its JSON submit handler. */
export function nativeFormResponse(request: Request) {
  const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (type !== "application/x-www-form-urlencoded") return;
  return new Response(
    "Skjemaet ble ikke behandlet. Aktiver JavaScript og åpne siden på nytt.\n" +
    "The form was not processed. Enable JavaScript and reopen the page.",
    { status: 415, headers: { "Cache-Control": "private, no-store" } },
  );
}
