import { ProviderContext, SettingsField } from "../types";

export const getSettingsSchema = async function ({
  providerContext,
}: {
  providerContext: ProviderContext;
}): Promise<SettingsField[]> {
  return [
    {
      key: "t_hash_t",
      type: "text",
      label: "NetMirror Session Cookie (t_hash_t)",
      description:
        "Optional: Paste a verified t_hash_t session cookie if you already have one, or leave blank to auto-unlock via sponsor ad verification.",
      placeholder: "e.g. 4d82...::e19a...",
      defaultValue: "",
    },
    {
      key: "baseUrlOverride",
      type: "text",
      label: "Custom Mirror Domain",
      description:
        "Optional: Custom NetMirror mirror domain (leave blank to auto-detect; fallback: https://net89.cc)",
      placeholder: "https://net89.cc",
      defaultValue: "",
    },
    {
      key: "clearCache",
      type: "button",
      label: "Clear Cache & Reset Session",
      description:
        "Clear cached mirror domain, Cloudflare clearance, and auto-verified session token.",
    },
  ];
};

export const onSettingsAction = async function ({
  key,
  providerContext,
}: {
  key: string;
  providerContext: ProviderContext;
}): Promise<void> {
  if (key === "clearCache" && providerContext.kvStore) {
    await providerContext.kvStore.delete("t_hash_t_data");
    await providerContext.kvStore.delete("netmirror_base_url");
    try {
      const keys = await providerContext.kvStore.keys?.();
      if (Array.isArray(keys)) {
        for (const k of keys) {
          if (k.startsWith("netmirror_cf:")) {
            await providerContext.kvStore.delete(k);
          }
        }
      }
    } catch {}
  }
};
