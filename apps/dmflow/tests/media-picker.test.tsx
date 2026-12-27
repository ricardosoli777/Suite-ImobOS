import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { MediaPicker } from "../frontend/components/flow-editor/media-picker";
describe("blocos de mídia sem campo de URL", () => {
  it.each(["image", "audio", "video"])("%s oferece arquivo e biblioteca", (kind) => {
    const html = renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><MediaPicker kind={kind} onChange={() => {}} /></QueryClientProvider>);
    expect(html).toContain('type="file"'); expect(html).toContain("Reutilizar arquivo salvo");
    expect(html).not.toContain("https://"); expect(html).not.toContain("URL da"); expect(html).not.toContain('type="url"');
    expect(html).toContain(`Até ${kind === "image" ? 8 : 25} MB`);
  });
});
