import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type EmailAttachment, Kazuni, encodeBase64 } from "../src/index";

const BASE_URL = "https://api.test.local";
const PDF = new TextEncoder().encode("%PDF-1.7 signed");

function accepted(): Response {
  return new Response(JSON.stringify({ id: "email_1", status: "queued" }), {
    status: 202,
    headers: { "content-type": "application/json" },
  });
}

describe("send.email attachments", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue(accepted());
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function sentBody(): Record<string, unknown> {
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    return JSON.parse(init.body as string);
  }

  const base = {
    from: "Luwawa <signing@luwawa.app>",
    to: "signer@example.com",
    subject: "Signed",
    html: "<p>Signed</p>",
  };

  it("sends a base64 string attachment unchanged", async () => {
    const attachment: EmailAttachment = {
      filename: "Offer.pdf",
      contentType: "application/pdf",
      content: "JVBERi0xLjc=",
    };
    await new Kazuni({ apiKey: "cl_test_key", baseUrl: BASE_URL }).send.email({
      ...base,
      attachments: [attachment],
    });

    expect(sentBody().attachments).toEqual([attachment]);
  });

  it("base64-encodes Uint8Array content before sending", async () => {
    await new Kazuni({ apiKey: "cl_test_key", baseUrl: BASE_URL }).send.email({
      ...base,
      attachments: [{ filename: "Offer.pdf", contentType: "application/pdf", content: PDF }],
    });

    expect(sentBody().attachments).toEqual([
      {
        filename: "Offer.pdf",
        contentType: "application/pdf",
        content: Buffer.from(PDF).toString("base64"),
      },
    ]);
  });

  it("base64-encodes a Node Buffer", async () => {
    const buffer = Buffer.from("name,amount\nA,1\n");
    await new Kazuni({ apiKey: "cl_test_key", baseUrl: BASE_URL }).send.email({
      ...base,
      attachments: [{ filename: "totals.csv", contentType: "text/csv", content: buffer }],
    });

    expect((sentBody().attachments as { content: string }[])[0]?.content).toBe(
      buffer.toString("base64"),
    );
  });

  it("omits attachments from the body when none are given", async () => {
    await new Kazuni({ apiKey: "cl_test_key", baseUrl: BASE_URL }).send.email(base);
    expect(sentBody()).not.toHaveProperty("attachments");
  });
});

describe("encodeBase64", () => {
  it("matches Node's encoding for arbitrary bytes", () => {
    const bytes = new Uint8Array(70_000).map((_, i) => (i * 31) % 256);
    expect(encodeBase64(bytes)).toBe(Buffer.from(bytes).toString("base64"));
  });

  it("encodes a subarray view without the surrounding bytes", () => {
    const whole = new TextEncoder().encode("xxHELLOxx");
    expect(encodeBase64(whole.subarray(2, 7))).toBe(Buffer.from("HELLO").toString("base64"));
  });

  it("encodes without Buffer, as in browsers and edge runtimes", () => {
    vi.stubGlobal("Buffer", undefined);
    try {
      expect(encodeBase64(new TextEncoder().encode("Kazuni"))).toBe("S2F6dW5p");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
