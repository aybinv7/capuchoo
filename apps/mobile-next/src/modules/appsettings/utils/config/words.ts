/** A sentence of the `config` locale block and what goes into it. */
export interface Words {
  key: string;
  params?: Record<string, string | number>;
}
