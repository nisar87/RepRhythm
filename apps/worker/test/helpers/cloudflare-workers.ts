/** Stand-in for the `cloudflare:workers` module under Node (tests only). */
export class DurableObject<E = unknown> {
  constructor(public ctx: DurableObjectState, public env: E) {}
}
