// Static preview stays in DEMO. Netlify rewrites this path to the server-controlled probe.
export const GET = () => Response.json({ enabled: false });
