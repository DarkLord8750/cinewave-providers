// HDPlay4u's native watch page gates stream URLs behind an obfuscated v2 PoW/anti-bot challenge
// and playdrive.vip returns HTTP 403. Instead of bypassing that gate, delegate playback lookup
// by verified IMDb/TMDB ID to the shared autoEmbed stream resolver.
export { getStream } from "../autoEmbed/stream";
