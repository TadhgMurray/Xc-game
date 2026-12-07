// Checks OVHcloud for VPS plans in stock at a US data centre (Linux installs), and opens a
// GitHub issue when it finds any, so the repository's owner is notified. Run by
// .github/workflows/ovh-stock.yml. No dependencies.
const API = 'https://api.us.ovhcloud.com/1.0';
const US = /US|VA|OR|VINT|HIL/i; // US-EAST-VA (Vint Hill, Virginia), US-WEST-OR (Hillsboro, Oregon)

async function get(path) {
  const r = await fetch(API + path, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status} ${await r.text()}`);
  return r.json();
}

const cat = await get('/order/catalog/public/vps?ovhSubsidiary=US');
const plans = [...new Set((cat.plans ?? []).map((p) => p.planCode).filter((c) => /^vps/i.test(c)))];
console.log(`${plans.length} plans:`, plans.join(', '));
const found = [];
const uniq = (a) => [...new Set(a)].sort();
for (const planCode of plans) {
  let rule;
  try { rule = await get(`/vps/order/rule/datacenter?ovhSubsidiary=US&planCode=${encodeURIComponent(planCode)}`); }
  catch (e) { console.log(String(e)); continue; }
  const dcs = rule.datacenters ?? [];
  console.log(planCode, JSON.stringify(dcs));
  for (const d of dcs) {
    const name = String(d.datacenter ?? d.name ?? '');
    const status = d.linuxStatus ?? d.status;
    // the current range only (planCode like vps-comfort-4-8-80-vps-2025-model2, with billing
    // variants after it), named by tier, cores, RAM (GB) and disk (GB)
    const m = /^vps-(\w+)-(\d+)-(\d+)-(\d+)-vps-20\d\d-model\d+$/.exec(planCode);
    const where = /EAST/.test(name) ? 'Virginia (east)' : 'Oregon (west)';
    if (m && US.test(name) && status === 'available') found.push(`${m[1]}: ${m[2]} cores, ${m[3]} GB RAM, ${m[4]} GB disk, in ${where}`);
  }
}
found.splice(0, found.length, ...uniq(found));
console.log(found.length ? `IN STOCK:\n${found.join('\n')}` : 'Nothing in stock at US data centres.');

if (found.length && process.env.GITHUB_TOKEN) {
  const repo = process.env.GITHUB_REPOSITORY, h = { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json' };
  const open = await (await fetch(`https://api.github.com/repos/${repo}/issues?labels=vps-stock&state=open`, { headers: h })).json();
  if (Array.isArray(open) && open.length === 0) {
    const body = `@${process.env.GITHUB_REPOSITORY_OWNER} OVHcloud has VPS stock in the US (Linux installs):\n\n${found.map((f) => `- ${f}`).join('\n')}\n\nOrder: https://us.ovhcloud.com/vps/\n\nClose this issue to be alerted again next time.`;
    const r = await fetch(`https://api.github.com/repos/${repo}/issues`, { method: 'POST', headers: h, body: JSON.stringify({ title: 'OVHcloud US VPS in stock', body, labels: ['vps-stock'] }) });
    console.log('issue', r.status);
  } else console.log('alert already open');
}
