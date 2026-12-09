import { afterEach, describe, expect, it, vi } from "vitest";
import { Kazuni } from "../src/client";

describe("PushTokens resource", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("registers and removes push tokens", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ contact_id: "c_1", platform: "fcm", active: true }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ removed: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );

    const kazuni = new Kazuni({ apiKey: "cl_test_123", baseUrl: "https://api.usekazuni.com" });

    const reg = await kazuni.pushTokens.register({
      external_id: "usr_42",
      platform: "fcm",
      token: "fcm_tok_abc",
      app_id: "vwaza-music-android",
    });
    expect(reg).toEqual({ contact_id: "c_1", platform: "fcm", active: true });

    const rem = await kazuni.pushTokens.remove({
      platform: "fcm",
      token: "fcm_tok_abc",
    });
    expect(rem).toEqual({ removed: true });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.usekazuni.com/v1/contacts/push-tokens");
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe("POST");
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe("DELETE");
  });
});
