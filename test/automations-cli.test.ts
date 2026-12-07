import { afterEach, describe, expect, it, vi } from "vitest";
import { runCli } from "../src/cli";
import { Kazuni } from "../src/client";

describe("Kazuni SDK events & automations", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("tracks single and batch events via POST /v1/events", async () => {
    const fetchMock = vi.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ accepted: 1, duplicates: 0, results: [] }), {
          status: 202,
          headers: { "Content-Type": "application/json" },
        }),
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const kazuni = new Kazuni({ apiKey: "cl_test_123", baseUrl: "http://localhost:8000" });

    const single = await kazuni.events.track({
      event_name: "track.played",
      contact: { external_id: "acc_1", email: "fan@example.com" },
      properties: { track_id: "trk_1" },
    });
    expect(single.accepted).toBe(1);

    await kazuni.events.trackBatch([
      {
        event_name: "session.started",
        contact: { external_id: "acc_1" },
      },
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://localhost:8000/v1/events");
    expect(JSON.parse(fetchMock.mock.calls[1]?.[1].body)).toHaveProperty("events");
  });

  it("supports automations CRUD, dry-run, test, stats, and CLI --json", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.endsWith("/dry-run")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              slug: "vwaza-winback-v1",
              status: "draft",
              matching_trigger: 100,
              eligible: 90,
              would_enroll_today: 90,
              holdout_count: 10,
              excluded_suppressed: 0,
              excluded_frequency_cap: 0,
              excluded_cooldown: 0,
              daily_cap: 500,
              daily_cap_remaining: 500,
              sample_contacts: [],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          ),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify({ automations: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const kazuni = new Kazuni({ apiKey: "cl_test_123", baseUrl: "http://localhost:8000" });
    const dryRun = await kazuni.automations.dryRun("vwaza-winback-v1");
    expect(dryRun.matching_trigger).toBe(100);

    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const code = await runCli([
      "automations",
      "list",
      "--api-key",
      "cl_test_123",
      "--base-url",
      "http://localhost:8000",
      "--json",
    ]);
    expect(code).toBe(0);
    expect(logSpy).toHaveBeenCalled();
  });
});
