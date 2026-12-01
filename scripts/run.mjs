import fs from 'node:fs';
const cfg = JSON.parse(fs.readFileSync('config.json', 'utf8'));
const OUT = 'docs/jobs.json', NOW = Date.now(), DAY = 864e5;
const strip = h => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&[#\w]+;/g, ' ').replace(/\s+/g, ' ').trim();
const getJson = async u => { const r = await fetch(u, { headers: { 'User-Agent': 'jobs-bot/1.0' } }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); };
const level = t => /est[aá]gi|intern/i.test(t) ? 'estagio' : /j[uú]nior|\bjr\b/i.test(t) ? 'junior' : /\bpleno\b|\bmid\b/i.test(t) ? 'pleno' : /s[eê]nior|\bsr\b|especialista|\blead\b/i.test(t) ? 'senior' : '';
const MODOS = { remote: 'Remoto', hybrid: 'Híbrido', onsite: 'Presencial' };

const sources = {
  async remotive() {
    const base = 'https://remotive.com/api/remote-jobs', out = [];
    for (const u of [base, ...(cfg.buscasRemoto || []).map(q => base + '?search=' + encodeURIComponent(q))]) {
      const d = await getJson(u);
      for (const j of d.jobs) out.push({ id: 'remotive:' + j.id, source: 'Remotive', title: j.title, company: j.company_name, location: j.candidate_required_location || 'Remoto', mode: 'remote', url: j.url, date: j.publication_date, text: strip(j.description) });
    }
    return out;
  },
  async remoteok() {
    const d = await getJson('https://remoteok.com/api');
    return d.filter(j => j.id && j.position).map(j => ({ id: 'remoteok:' + j.id, source: 'RemoteOK', title: j.position, company: j.company, location: j.location || 'Remoto', mode: 'remote', url: j.url, date: j.date, text: strip(j.description) + ' ' + (j.tags || []).join(' ') }));
  },
  async arbeitnow() {
    const d = await getJson('https://www.arbeitnow.com/api/job-board-api');
    return d.data.map(j => ({ id: 'arbeitnow:' + j.slug, source: 'Arbeitnow', title: j.title, company: j.company_name, location: j.location || '', mode: j.remote ? 'remote' : 'onsite', url: j.url, date: j.created_at * 1000, text: strip(j.description) + ' ' + (j.tags || []).join(' ') }));
  },
  async adzuna() {
    const { ADZUNA_APP_ID: id, ADZUNA_APP_KEY: key } = process.env;
    if (!id || !key) return [];
    const out = [];
    for (const q of cfg.adzuna?.buscas || []) {
      const d = await getJson(`https://api.adzuna.com/v1/api/jobs/br/search/1?app_id=${id}&app_key=${key}&results_per_page=50&sort_by=date&what=${encodeURIComponent(q)}`);
      for (const j of d.results || []) {
        const t = strip(j.title) + ' ' + strip(j.description);
        out.push({ id: 'adzuna:' + j.id, source: 'Adzuna', title: strip(j.title), company: j.company?.display_name || '', location: j.location?.display_name || '', mode: /h[ií]brid|hybrid/i.test(t) ? 'hybrid' : /remot|home.?office/i.test(t) ? 'remote' : 'onsite', url: j.redirect_url, date: j.created, text: strip(j.description) });
      }
    }
    return out;
  },
  async gupy() {
    const out = [];
    for (const q of cfg.gupy.buscas) {
      for (let off = 0, p = 0; p < (cfg.gupy.paginas || 3); p++) {
        const d = await getJson(`https://portal.api.gupy.io/api/v1/jobs?jobName=${encodeURIComponent(q)}&limit=${cfg.gupy.limitPorBusca}&offset=${off}`);
        const arr = d.data || [];
        for (const j of arr) out.push({ id: 'gupy:' + j.id, source: 'Gupy', title: j.name || j.title, company: j.careerPageName || j.company_name, location: [j.city, j.state].filter(Boolean).join(', '), mode: j.workplaceType === 'remote' || j.isRemoteWork ? 'remote' : j.workplaceType === 'hybrid' ? 'hybrid' : 'onsite', url: j.jobUrl || j.apply_url, date: j.publishedDate || j.published_date, text: strip(j.description) });
        if (!arr.length) break;
        off += arr.length;
      }
    }
    return out;
  }
};

const has = (s, list) => list.some(k => {
  k = k.toLowerCase();
  // termos curtos (ex.: "qa") exigem palavra inteira, para não casar com "Qatar"
  return k.length <= 3 ? new RegExp('(^|[^\\p{L}\\p{N}])' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^\\p{L}\\p{N}])', 'u').test(s) : s.includes(k);
});
const regiaoOk = j => !(['Remotive', 'RemoteOK', 'Arbeitnow'].includes(j.source) && j.mode === 'remote' && cfg.remotoAceitoEm?.length && j.location && j.location !== 'Remoto' && !has(j.location.toLowerCase(), cfg.remotoAceitoEm));
function match(j, text) {
  const f = cfg.filtros, title = j.title.toLowerCase(), all = (j.title + ' ' + text).toLowerCase();
  if (f.cargos?.length && !has(title, f.cargos)) return false;
  if (f.palavrasChave?.length && !has(all, f.palavrasChave)) return false;
  if (f.modalidades?.length && !f.modalidades.includes(j.mode)) return false;
  if (f.niveis?.length && !f.niveis.includes(j.level)) return false;
  if (f.localidades?.length && j.mode !== 'remote' && !has(j.location.toLowerCase(), f.localidades)) return false;
  return true;
}

const errors = [], fetched = [];
for (const [n, fn] of Object.entries(sources)) {
  if (cfg.fontes?.[n] === false) continue;
  try { fetched.push(...await fn()); } catch (e) { errors.push(`${n}: ${e.message}`); }
}

const prev = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : null;
const old = new Map((prev?.jobs || []).map(j => [j.id, j]));
const iso = new Date(NOW).toISOString(), seen = new Set(), fresh = [], jobs = [];
for (const j of fetched) {
  if (!j.id || !j.title || !j.url || seen.has(j.id) || !regiaoOk(j)) continue;
  seen.add(j.id);
  const o = old.get(j.id), d = new Date(j.date);
  const rec = { id: j.id, source: j.source, title: j.title, company: j.company || '', location: j.location || '', mode: j.mode, level: level(j.title), url: j.url, date: isNaN(d) ? iso : d.toISOString(), firstSeen: o?.firstSeen || iso, lastSeen: iso, desc: (j.text || '').slice(0, 240) };
  jobs.push(rec);
  if (!o && match(rec, j.text || '')) fresh.push(rec);
}
for (const o of old.values()) if (!seen.has(o.id) && regiaoOk(o) && NOW - Date.parse(o.lastSeen) < 14 * DAY) jobs.push(o);
jobs.sort((a, b) => b.date.localeCompare(a.date));
fs.mkdirSync('docs', { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ updatedAt: iso, errors, jobs }));

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const lines = fresh.slice(0, cfg.telegram.maxVagas).map(j => `• <a href="${esc(j.url)}">${esc(j.title)}</a> — ${esc(j.company)} (${MODOS[j.mode]}${j.location && j.location !== 'Remoto' ? ', ' + esc(j.location) : ''})`);
const resto = fresh.length - lines.length;
const head = fresh.length ? `📋 <b>${fresh.length} vagas novas</b> (${jobs.length} no total)${prev ? '' : ' — primeira busca'}` : `📋 Nenhuma vaga nova com seus filtros hoje (${jobs.length} no total).`;
const tail = (resto > 0 ? `\n+ ${resto} vagas na página.` : '') + (cfg.pageUrl ? `\n🔗 ${esc(cfg.pageUrl)}` : '') + (errors.length ? `\n⚠️ Fontes com erro: ${esc(errors.join('; '))}` : '');
const chunks = []; let cur = head;
for (const l of lines) { if ((cur + '\n' + l).length > 3800) { chunks.push(cur); cur = ''; } cur += (cur ? '\n' : '') + l; }
chunks.push(cur + tail);
console.log(`Coletadas: ${jobs.length} | novas nos filtros: ${fresh.length} | erros: ${errors.length}`);
errors.forEach(e => console.log('  erro ->', e));

const { TELEGRAM_TOKEN: tk, TELEGRAM_CHAT_ID: chat } = process.env;
if (!tk || !chat) console.log('Sem TELEGRAM_TOKEN/TELEGRAM_CHAT_ID: aviso não enviado.\n' + chunks.join('\n---\n'));
else if (fresh.length || cfg.telegram.avisarSeVazio) {
  for (const text of chunks) {
    const r = await fetch(`https://api.telegram.org/bot${tk}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true }) });
    if (!r.ok) { console.error('Telegram falhou: HTTP ' + r.status); process.exitCode = 1; break; }
  }
}
