import { type RequestConfig, request } from "../request";
import type { RequestOptions } from "../types";
import type { PushPlatform, WebPushSubscription } from "./push-tokens";

export interface EventPushTokenInput {
  platform: PushPlatform;
  token: string;
  app_id?: string;
  subscription?: WebPushSubscription;
}

export interface EventContactInput {
  external_id?: string;
  email?: string;
  phone?: string;
  first_name?: string;
  last_name?: string;
  attributes?: Record<string, string | number | boolean>;
  push_token?: EventPushTokenInput;
}

export interface TrackEventParams {
  idempotency_key?: string;
  event_name: string;
  occurred_at?: string;
  contact: EventContactInput;
  properties?: Record<string, unknown>;
}

export interface TrackEventResultItem {
  idempotency_key: string | null;
  status: "accepted" | "duplicate";
  event_id: string;
  contact_id: string;
  exited_enrollments: string[];
  enrolled_automations: string[];
}

export interface TrackEventsResponse {
  accepted: number;
  duplicates: number;
  results: TrackEventResultItem[];
}

export class Events {
  #config: RequestConfig;

  constructor(config: RequestConfig) {
    this.#config = config;
  }

  track(event: TrackEventParams, options?: RequestOptions): Promise<TrackEventsResponse> {
    return request<TrackEventsResponse>(this.#config, "POST", "/v1/events", event, options);
  }

  trackBatch(events: TrackEventParams[], options?: RequestOptions): Promise<TrackEventsResponse> {
    return request<TrackEventsResponse>(this.#config, "POST", "/v1/events", { events }, options);
  }
}
