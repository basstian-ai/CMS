export type Site = "kirke" | "skole";
export type Person = { group: string; name: string; role: string; photo?: string };
export type ContentItem = {
  id: string;
  site: Site;
  kind: "page" | "post" | "sermon" | "event";
  path: string;
  title: string;
  summary: string;
  body: string;
  date?: string;
  end?: string;
  speaker?: string;
  audio?: string;
  image?: string;
  people?: Person[];
  links?: { label: string; url: string }[];
};
