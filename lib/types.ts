export type Site = "kirke" | "skole";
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
  links?: { label: string; url: string }[];
};
