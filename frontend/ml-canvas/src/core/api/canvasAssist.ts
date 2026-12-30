export type CanvasFixActionType =
  | 'update_node_data'
  | 'connect_nodes'
  | 'add_downstream_node'
  | 'remove_node';

export interface CanvasIssuePayload {
  node_id: string;
  node_type: string;
  node_label: string;
  category: string;
  field?: string | null;
  message: string;
}

export interface CanvasFixAction {
  action_id: string;
  type: CanvasFixActionType;
  node_id: string;
  node_label: string;
  title: string;
  question: string;
  reason: string;
  patch: Record<string, unknown>;
  source_node_id?: string | null;
  source_handle?: string | null;
  target_handle?: string | null;
  preview_lines: string[];
}

export interface CanvasAssistRequest {
  dataset_id?: string | null;
  issue: CanvasIssuePayload;
  node_config: Record<string, unknown>;
  available_columns: string[];
  numeric_columns: string[];
  categorical_columns: string[];
  target_column?: string | null;
  upstream_node_id?: string | null;
  upstream_output_handle?: string | null;
  dataset_node_id?: string | null;
}

export interface CanvasAssistResponse {
  summary: string;
  provider: 'groq' | 'deterministic_fallback';
  model_id: string;
  llm_used: boolean;
  actions: CanvasFixAction[];
}

export async function requestCanvasAssistFix(
  payload: CanvasAssistRequest,
): Promise<CanvasAssistResponse> {
  const res = await fetch('/api/recommendations/assist-fix', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let detail = 'Failed to get AI fix suggestion';
    try {
      const body = (await res.json()) as { detail?: string };
      if (body.detail) detail = body.detail;
    } catch {
      // ignore JSON parse failure
    }
    throw new Error(detail);
  }
  return (await res.json()) as CanvasAssistResponse;
}
