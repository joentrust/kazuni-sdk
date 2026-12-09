import { type RequestConfig, request } from "../request";

export type PushPlatform = "fcm" | "apns" | "web_push";

export interface WebPushSubscription {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface RegisterPushTokenParams {
  external_id?: string;
  email?: string;
  phone?: string;
  platform: PushPlatform;
  token: string;
  app_id?: string;
  subscription?: WebPushSubscription;
}

export interface RegisterPushTokenResponse {
  contact_id: string;
  platform: PushPlatform;
  active: boolean;
}

export interface RemovePushTokenParams {
  platform: PushPlatform;
  token: string;
}

export interface RemovePushTokenResponse {
  removed: boolean;
}

export class PushTokens {
  #config: RequestConfig;

  constructor(config: RequestConfig) {
    this.#config = config;
  }

  register(params: RegisterPushTokenParams): Promise<RegisterPushTokenResponse> {
    return request<RegisterPushTokenResponse>(
      this.#config,
      "POST",
      "/v1/contacts/push-tokens",
      params,
    );
  }

  remove(params: RemovePushTokenParams): Promise<RemovePushTokenResponse> {
    return request<RemovePushTokenResponse>(
      this.#config,
      "DELETE",
      "/v1/contacts/push-tokens",
      params,
    );
  }
}
