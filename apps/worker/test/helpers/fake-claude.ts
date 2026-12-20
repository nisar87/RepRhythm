/**
 * A scripted stand-in for the Anthropic SDK client (no network). Tests push
 * replies onto `fake.replies`; each paid call takes the next one.
 */
export interface FakeClaude {
  ctorOptions: Record<string, unknown>[];
  calls: Record<string, unknown>[];
  replies: (string | Error)[];
}

export function fakeAnthropicModule(fake: FakeClaude) {
  class Anthropic {
    beta = {
      messages: {
        stream: (params: Record<string, unknown>) => ({
          finalMessage: async () => {
            fake.calls.push(params);
            const next = fake.replies.shift();
            if (next === undefined) throw new Error('fake: no scripted reply');
            if (next instanceof Error) throw next;
            return { model: 'fake-model', stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 20 }, content: [{ type: 'text', text: next }] };
          },
        }),
      },
    };
    constructor(opts: Record<string, unknown>) {
      fake.ctorOptions.push(opts);
    }
  }
  return { default: Anthropic };
}
