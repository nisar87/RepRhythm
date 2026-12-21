/**
 * A scripted stand-in for the Anthropic SDK client (no network). Tests push
 * replies onto `fake.replies`; each paid call takes the next one.
 */
export interface FakeClaude {
  ctorOptions: Record<string, unknown>[];
  calls: Record<string, unknown>[];
  replies: (string | Error)[];
  /** Message Batches: what was submitted, and whether the batch has ended. */
  batches?: { requests: { custom_id: string; params: Record<string, unknown> }[]; ended: boolean }[];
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
    messages = {
      batches: {
        create: async (body: { requests: { custom_id: string; params: Record<string, unknown> }[] }) => {
          (fake.batches ??= []).push({ requests: body.requests, ended: false });
          return { id: `msgbatch_${fake.batches.length}` };
        },
        retrieve: async (id: string) => {
          const b = fake.batches![Number(id.split('_')[1]) - 1]!;
          return { id, processing_status: b.ended ? 'ended' : 'in_progress', request_counts: { processing: b.ended ? 0 : b.requests.length, succeeded: b.ended ? b.requests.length : 0 } };
        },
        results: async (id: string) => {
          const b = fake.batches![Number(id.split('_')[1]) - 1]!;
          return (async function* () {
            for (const r of b.requests) {
              const next = fake.replies.shift();
              if (next === undefined || next instanceof Error) yield { custom_id: r.custom_id, result: { type: 'errored' } };
              else yield { custom_id: r.custom_id, result: { type: 'succeeded', message: { model: 'fake-model', stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 20, cache_read_input_tokens: 5 }, content: [{ type: 'text', text: next }] } } };
            }
          })();
        },
      },
    };
    constructor(opts: Record<string, unknown>) {
      fake.ctorOptions.push(opts);
    }
  }
  return { default: Anthropic };
}
