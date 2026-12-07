// Checks OVHcloud's US VPS range (the plans us.ovhcloud.com/vps/ sells: VPS-1 to VPS-4) for
// Linux stock at a US data centre, and opens a GitHub issue when there is some, so the
// repository's owner is notified. Run by .github/workflows/ovh-stock.yml. No dependencies.
const API = 'https://api.us.ovhcloud.com/1.0';
const WHERE = { 'US-EAST-VA': 'Virginia (east)', 'US-WEST-OR': 'Oregon (west)' };

async function get(path) {
  const r = await fetch(API + path, { headers: { accept: 'application/json' } });
  if (!r.ok) throw new Error(`${path}: HTTP ${r.status} ${await r.text()}`);
  return r.json();
}

// the range on sale: plan codes like vps-2027-model1, newest year only
const cat = await get('/order/catalog/public/vps?ovhSubsidiary=US');
const codes = (cat.plans ?? []).map((p) => p.planCode).filter((c) => /^vps-20\d\d-model\d+$/.test(c));
const year = Math.max(...codes.map((c) => Number(c.slice(4, 8))));
const plans = [...new Set(codes.filter((c) => c.startsWith(`vps-${year}-`)))].sort();
console.log('plans on sale:', plans.join(', '));
const found = [];
for (const planCode of plans) {
  const rule = await get(`/vps/order/rule/datacenter?ovhSubsidiary=US&planCode=${planCode}`);
  console.log(planCode, JSON.stringify(rule.datacenters));
  const n = planCode.replace(/.*model/, '');
  for (const d of rule.datacenters ?? []) {
    if (d.datacenter in WHERE && d.linuxStatus === 'available') {
      found.push(`VPS-${n} in ${WHERE[d.datacenter]}: https://us.ovhcloud.com/vps/configurator/?planCode=${planCode}`);
    }
  }
}
console.log(found.length ? `IN STOCK:\n${found.join('\n')}` : 'No Linux stock at US data centres.');

if (found.length && process.env.GITHUB_TOKEN) {
  const repo = process.env.GITHUB_REPOSITORY, h = { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json' };
  const open = await (await fetch(`https://api.github.com/repos/${repo}/issues?labels=vps-stock&state=open`, { headers: h })).json();
  if (Array.isArray(open) && open.length === 0) {
    const body = `@${process.env.GITHUB_REPOSITORY_OWNER} OVHcloud has Linux VPS stock in the US:\n\n${found.map((f) => `- ${f}`).join('\n')}\n\nPick that location and Ubuntu (or Debian) when ordering. Stock can go fast.\n\nClose this issue to be alerted again next time.`;
    const r = await fetch(`https://api.github.com/repos/${repo}/issues`, { method: 'POST', headers: h, body: JSON.stringify({ title: 'OVHcloud US VPS in stock', body, labels: ['vps-stock'] }) });
    console.log('issue', r.status);
  } else console.log('alert already open');
}
