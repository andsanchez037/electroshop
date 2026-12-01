// PostgreSQL order_addresses uses character counts, including one per Unicode code point.
export const addressLimits = {
  postal_code: 5, state: 100, municipality: 100, neighborhood: 100,
  street: 120, exterior: 20, interior: 20, instructions: 200,
} as const;
export const addressLength = (value: string) => [...value.trim()].length;
