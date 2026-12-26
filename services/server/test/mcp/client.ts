import type { TestContext } from "../harness";

export interface Answer {
  error: boolean;
  data: Record<string, any>;
}

/** Calls tools as one API key does, and agrees to previews as a person would. */
export function mcpClient(ctx: TestContext, key: string) {
  async function call(name: string, args: Record<string, unknown>, token = key): Promise<Answer> {
    const response = await ctx.request("/api/mcp", {
      method: "POST",
      token,
      headers: { accept: "application/json, text/event-stream" },
      json: {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      },
    });
    const { result } = await response.json();
    const text = result.content[0].text as string;
    return {
      error: Boolean(result.isError),
      data: text.startsWith("{") ? JSON.parse(text) : { message: text },
    };
  }

  /** Asks for the preview, then confirms it, typing out what it asks for. */
  async function agree(name: string, args: Record<string, unknown>): Promise<Answer> {
    const { data } = await call(name, args);
    const { needs_channel_name, needs_version } = data.preview ?? {};
    return call(name, {
      ...args,
      confirmation: data.confirmation,
      ...(needs_channel_name ? { confirm_channel_name: needs_channel_name } : {}),
      ...(needs_version ? { confirm_version: needs_version } : {}),
    });
  }

  const audited = async (app: string, action: string) => {
    const { data } = await call("audit_log", { app, limit: 100 });
    return (data.entries as Array<{ action: string; details: Record<string, unknown> }>).filter(
      (entry) => entry.action === action,
    );
  };

  return { call, agree, audited };
}
