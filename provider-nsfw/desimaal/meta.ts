import { cleanText, makeMovieMeta } from "../cxxxCommon";
import { throwProviderError } from "../../providers/providerErrors";
import type { Info, ProviderContext } from "../../providers/types";
import { desimaalApiGet } from "./posts";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  provider?: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const id = String(link || "").replace(/\/+$/, "").split("/").pop() || "";
    if (!id) throw new Error("Missing video ID");
    const json = await desimaalApiGet(providerContext, `/videos/${encodeURIComponent(id)}`);
    const o = json?.data;
    if (!o) throw new Error("Video not found");

    const title = cleanText(o.title) || "Video";
    const series = cleanText(o.series);
    const models = Array.isArray(o.models) ? o.models.map((m: any) => cleanText(m)).filter(Boolean) : [];
    const tags = Array.isArray(o.tags) ? o.tags.map((t: any) => cleanText(t)).filter(Boolean) : [];
    const duration = cleanText(o.duration);
    const plays = Number(o.play_count || 0);

    const plotLines: string[] = [];
    if (series) plotLines.push(`Series: ${series}`);
    if (models.length > 0) plotLines.push(`Cast: ${models.join(", ")}`);
    if (duration && duration !== "00:00") plotLines.push(`Duration: ${duration}`);
    if (plays > 0) plotLines.push(`${plays} views`);

    return makeMovieMeta({
      title,
      link: id,
      image: cleanText(o.thumbnail),
      synopsis: plotLines.join("\n") || title,
      tags: Array.from(new Set([...tags, ...models])).slice(0, 20),
      cast: models,
    });
  } catch (err) {
    throwProviderError("Desimaal", "getMeta", err);
  }
};
