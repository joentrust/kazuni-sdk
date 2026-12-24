import { type RequestConfig, request } from "../request";

export type AutomationStatus = "draft" | "active" | "paused" | "archived";

export interface FilterOperator {
  eq?: string | number | boolean;
  neq?: string | number | boolean;
  in?: Array<string | number | boolean>;
  not_in?: Array<string | number | boolean>;
  exists?: boolean;
}

export type ContactFilter = Record<string, FilterOperator>;

export type AutomationTrigger =
  | { type: "event"; event_name: string; filter?: ContactFilter }
  | { type: "inactivity"; event_name: string; inactive_days: number; filter?: ContactFilter }
  | { type: "segment"; filter: ContactFilter };

export interface AutomationExitCondition {
  type: "event";
  event_name: string;
}

export interface AutomationGuardrails {
  holdout_percent?: number;
  holdout_salt?: string;
  daily_cap?: number;
  frequency_cap?: { max_sends: number; window_days: number };
  re_entry_cooldown_days?: number;
}

export type AutomationStep =
  | { key: string; type: "wait"; duration_seconds: number }
  | {
      key: string;
      type: "branch";
      condition: {
        attribute?: { key: string; operator: FilterOperator };
        event_occurred_since_enroll?: string;
      };
      then_step_key?: string | null;
      else_step_key?: string | null;
    }
  | {
      key: string;
      type: "send";
      channel: "email" | "sms" | "push" | "whatsapp";
      template_id?: string;
      from_email?: string;
      from_name?: string;
      from_sender?: string;
      reply_to?: string | string[];
      subject?: string;
      preheader?: string;
      title?: string;
      body?: string;
      deep_link?: string;
      data?: Record<string, string>;
      whatsapp_template_name?: string;
      whatsapp_language?: string;
      enrich_webhook_url?: string;
    };

export interface AutomationDefinition {
  slug?: string;
  name: string;
  status?: AutomationStatus;
  trigger: AutomationTrigger;
  exit_conditions?: AutomationExitCondition[];
  guardrails?: AutomationGuardrails;
  steps: AutomationStep[];
}

export interface AutomationResponse extends Required<Omit<AutomationDefinition, "slug">> {
  id: string;
  slug: string;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface ListAutomationsResponse {
  automations: AutomationResponse[];
}

export interface DryRunAutomationResponse {
  slug: string;
  status: AutomationStatus;
  matching_trigger: number;
  eligible: number;
  would_enroll_today: number;
  holdout_count: number;
  excluded_suppressed: number;
  excluded_frequency_cap: number;
  excluded_cooldown: number;
  daily_cap: number | null;
  daily_cap_remaining: number | null;
  sample_contacts: Array<{
    contact_id: string;
    email: string | null;
    cohort: "treatment" | "holdout";
    last_event_at: string | null;
  }>;
}

export interface TestAutomationStepParams {
  step_key: string;
  email: string;
  external_id?: string;
  attributes?: Record<string, string | number | boolean>;
}

export interface TestAutomationStepResponse {
  slug: string;
  step_key: string;
  status: string;
  message_id: string | null;
  subject: string | null;
  skip_reason: string | null;
}

export interface AutomationStatsResponse {
  slug: string;
  status: AutomationStatus;
  version: number;
  enrollments: Record<string, number>;
  daily_cap: {
    limit: number | null;
    used_today: number;
    remaining: number | null;
  };
  treatment_return_rate: number;
  steps: Array<{
    step_key: string;
    step_type: string;
    sent: number;
    skipped: number;
    failed: number;
    opened: number;
    clicked: number;
  }>;
}

export class Automations {
  #config: RequestConfig;

  constructor(config: RequestConfig) {
    this.#config = config;
  }

  list(params?: { status?: AutomationStatus }): Promise<ListAutomationsResponse> {
    const query = params?.status ? `?status=${encodeURIComponent(params.status)}` : "";
    return request<ListAutomationsResponse>(this.#config, "GET", `/v1/automations${query}`);
  }

  get(slug: string): Promise<AutomationResponse> {
    return request<AutomationResponse>(
      this.#config,
      "GET",
      `/v1/automations/${encodeURIComponent(slug)}`,
    );
  }

  upsert(slug: string, definition: AutomationDefinition): Promise<AutomationResponse> {
    return request<AutomationResponse>(
      this.#config,
      "PUT",
      `/v1/automations/${encodeURIComponent(slug)}`,
      definition,
    );
  }

  activate(slug: string): Promise<AutomationResponse> {
    return request<AutomationResponse>(
      this.#config,
      "POST",
      `/v1/automations/${encodeURIComponent(slug)}/activate`,
    );
  }

  pause(slug: string): Promise<AutomationResponse> {
    return request<AutomationResponse>(
      this.#config,
      "POST",
      `/v1/automations/${encodeURIComponent(slug)}/pause`,
    );
  }

  dryRun(slug: string): Promise<DryRunAutomationResponse> {
    return request<DryRunAutomationResponse>(
      this.#config,
      "POST",
      `/v1/automations/${encodeURIComponent(slug)}/dry-run`,
    );
  }

  test(slug: string, params: TestAutomationStepParams): Promise<TestAutomationStepResponse> {
    return request<TestAutomationStepResponse>(
      this.#config,
      "POST",
      `/v1/automations/${encodeURIComponent(slug)}/test`,
      params,
    );
  }

  stats(slug: string): Promise<AutomationStatsResponse> {
    return request<AutomationStatsResponse>(
      this.#config,
      "GET",
      `/v1/automations/${encodeURIComponent(slug)}/stats`,
    );
  }
}
