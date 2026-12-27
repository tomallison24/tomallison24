// Money's monthly report, the schedule's side (.github/workflows/money-report.yml, hourly from the 3rd):
//   node money/scripts/report-run.mjs https://tomallison24-news.pages.dev   (CLOUDFLARE_API_TOKEN set)
// asks the site (functions/money/api, schedule/begin) whether last month's report is due: the server keeps it as it
// stands and says who is still to be told, then each is told on their own (schedule/send), through aOS. Nothing about
// anyone's money comes back here or goes in the log, which is public: only whether it ran.
//
// Its key is derived from the one the release already puts on the Pages project (ANNOUNCE_KEY: aOS/scripts/announce.mjs),
// so there is nothing to set up. Behind Cloudflare Access it sends ACCESS_CLIENT_ID and ACCESS_CLIENT_SECRET, as
// announce.mjs does. It never fails: a warning instead.
import { createHmac } from 'crypto';
import { pathToFileURL } from 'url';
import { announceKey } from '../../aOS/scripts/announce.mjs';

// HMAC-SHA256(ANNOUNCE_KEY, 'money-report'), as the server works it out (server/push.js, scheduleKey).
export const reportKey = token => createHmac('sha256', announceKey(token)).update('money-report').digest('hex');

// -> a sentence for the log
export async function runReport(base, key, { fetchImpl = fetch, extra = {} } = {}) {
  const post = async (step, body) => {
    const res = await fetchImpl(`${base}/money/api/schedule/${step}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key, ...extra }, body: JSON.stringify(body) });
    let j = null; try { j = await res.json(); } catch {}
    if (!res.ok || !j) throw new Error(`${step}: ${res.status}${j && j.error ? ' ' + j.error : ' (not the accounts server: is the site behind Cloudflare Access?)'}`);
    return j;
  };
  const { people = [] } = await post('begin', {});
  let errors = 0;
  for (const to of people) { try { const r = await post('send', { to }); if (!r.sent && !r.skipped) errors++; } catch { errors++; } }
  return errors ? 'Done, but not everyone could be told: the next run tries again' : 'Done';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const token = process.env.CLOUDFLARE_API_TOKEN || '', base = (process.argv[2] || '').replace(/\/+$/, '');
  const extra = process.env.ACCESS_CLIENT_ID && process.env.ACCESS_CLIENT_SECRET ? { 'CF-Access-Client-Id': process.env.ACCESS_CLIENT_ID, 'CF-Access-Client-Secret': process.env.ACCESS_CLIENT_SECRET } : {};
  if (!token || !base) { console.log('Monthly report: nothing to do without the CLOUDFLARE_API_TOKEN secret and the site address.'); process.exit(0); }
  try { console.log(await runReport(base, reportKey(token), { extra })); }
  catch (e) { console.log(`::warning::Couldn't run the monthly report: ${e.message}`); }
}
