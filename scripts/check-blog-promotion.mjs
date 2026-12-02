import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const sha = /^[0-9a-f]{40}$/;
const digest = /^[0-9a-f]{64}$/;
const blogJSON = /^blog\/posts\/[a-z0-9]+(?:-[a-z0-9]+)*\.json$/;
const blogImage = /^public\/assets\/img\/blog\/[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/;
const fleetImage = /^public\/assets\/img\/fleet\/[a-z0-9-]+\/(?:\d{2}|card|cut)-\d+\.webp$/;
const sourceManifest = 'public-source-manifest.json';
const businessAlias = 'publicrentacar.rs';
const demoAlias = 'public-rent-a-car.vercel.app';
const productionAliases = [businessAlias, demoAlias];
const languages = { en: 'en', sr: 'sr-Latn', de: 'de', it: 'it', ru: 'ru', tr: 'tr' };
const clockOptions = { timeZone: 'Europe/Belgrade', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

export function manifestFiles(manifest) {
  if (manifest?.schemaVersion !== 1 || manifest.sourceRepository !== 'lamingsrb/public_rent_a_car' ||
      !sha.test(manifest.sourceRevision) || manifest.sourceTreeClean !== true || manifest.localBootstrap !== false ||
      manifest.hashAlgorithm !== 'sha256' || !Array.isArray(manifest.files) || !manifest.files.length) {
    throw Error('Unknown rental snapshot provenance');
  }
  const entries = new Map();
  for (const file of manifest.files) {
    if (typeof file.path !== 'string' || /[\\:\x00-\x1f]/.test(file.path) ||
        file.path.split('/').some(part => !part || part === '.' || part === '..' || part === '.git') ||
        !digest.test(file.sha256) || !Number.isSafeInteger(file.bytes) || file.bytes < 0 || entries.has(file.path)) {
      throw Error('Invalid rental snapshot manifest entry');
    }
    entries.set(file.path, file);
  }
  const inventory = [...entries.keys()].sort().map(path => {
    const file = entries.get(path);
    return `${path}\0${file.sha256}\0${file.bytes}\n`;
  }).join('');
  if (hash(inventory) !== manifest.contentSHA256) throw Error('Rental snapshot digest mismatch');
  return entries;
}

export async function blogBytesChanged(next, current, readCandidateFile, { personal = false } = {}) {
  const checked = new Set([...next.keys(), ...current.keys()].filter(path => blogJSON.test(path) || blogImage.test(path)));
  const approvedContentPaths = new Set();
  for (const [path, file] of next) {
    if (!blogJSON.test(path)) continue;
    const bytes = await readCandidateFile(path);
    if (bytes.length !== file.bytes || hash(bytes) !== file.sha256) throw Error('Rental post does not match its manifest');
    const post = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
    const image = `public${post.image}`;
    if (!next.has(image) || (!fleetImage.test(image) && image !== `public/assets/img/blog/${path.split('/').at(-1).replace(/\.json$/, '.webp')}`)) {
      throw Error('Rental post image is outside the reviewed snapshot');
    }
    checked.add(image);
    approvedContentPaths.add(path);
    if (blogImage.test(image)) approvedContentPaths.add(image);
  }
  for (const path of checked) {
    const file = next.get(path);
    if (!file || blogJSON.test(path)) continue;
    const bytes = await readCandidateFile(path);
    if (bytes.length !== file.bytes || hash(bytes) !== file.sha256) throw Error('Rental image does not match its manifest');
  }
  const changed = [...checked].some(path => next.get(path)?.sha256 !== current.get(path)?.sha256);
  if (changed && personal) {
    const paths = new Set([...next.keys(), ...current.keys()]);
    for (const path of paths) {
      if (next.get(path)?.sha256 !== current.get(path)?.sha256 && !approvedContentPaths.has(path)) {
        throw Error('Personal rental blog approval only permits posts and their referenced blog images');
      }
    }
  }
  return changed;
}

export function promotionAllowed({ changed, approved, period, now = Date.now(), reserveMs = 0 }) {
  if (!changed) return;
  if (!approved) throw Error('Rental blog publication has not been approved');
  if (period?.site !== businessAlias || period.timezone !== 'Europe/Belgrade') throw Error('Invalid rental blog period');
  const local = new Intl.DateTimeFormat('en-CA', clockOptions);
  const dateInZone = value => {
    if (!/^\d{4}-\d{2}-\d{2}T00:00:00[+-]\d{2}:\d{2}$/.test(value)) throw Error('Rental period requires local midnight and offset');
    const instant = Date.parse(value);
    const parts = Object.fromEntries(local.formatToParts(instant).map(part => [part.type, part.value]));
    if (`${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}` !== value.slice(0, 19)) {
      throw Error('Rental period offset differs from Europe/Belgrade');
    }
    return instant;
  };
  const start = dateInZone(period.startsAt);
  const end = dateInZone(period.endsAt);
  if (start >= end || now < start || now >= end) throw Error('Rental blog publication is outside the package period');
  if (now + reserveMs >= end) throw Error('Rental blog publication has insufficient time to finish promotion');
}

export function assertStagedDeployment(staged, assignments) {
  if (staged.readySubstate !== 'STAGED' || staged.aliasError ||
      !Array.isArray(staged.alias) || staged.alias.length !== 0 ||
      assignments.some(assignment => assignment.deploymentId === staged.id)) {
    throw Error('Rental deployment must stay staged until the cutoff check passes');
  }
}

async function readResponse(url, { headers, method, body, signal = AbortSignal.timeout(15000) } = {}) {
  const response = await fetch(url, { headers, method, body, redirect: 'error', signal });
  if (!response.ok) throw Error(`Rental release could not verify ${new URL(url).hostname} (${response.status})`);
  return response;
}

async function verifyStagedBlog(deployment, candidateManifest, candidate, readCandidateFile, previousContentOnly) {
  const signal = AbortSignal.timeout(90000);
  const fetchStaged = path => readResponse(new URL(path, deployment), { signal });
  const stagedManifest = await (await fetchStaged(`/${sourceManifest}`)).arrayBuffer();
  if (!Buffer.from(stagedManifest).equals(candidateManifest)) throw Error('Staged rental manifest does not match the checkout');

  const pages = [];
  const representatives = new Map();
  for (const [path, file] of candidate) {
    if (!blogJSON.test(path)) continue;
    const slug = path.slice('blog/posts/'.length, -'.json'.length);
    const post = JSON.parse((await readCandidateFile(path)).toString('utf8').replace(/^\uFEFF/, ''));
    const image = `public${post.image}`;
    const changed = !previousContentOnly || previousContentOnly.some(files =>
      files.get(path)?.sha256 !== file.sha256 || files.get(image)?.sha256 !== candidate.get(image)?.sha256);
    const variants = Object.entries(languages).filter(([lang]) => Object.hasOwn(post, lang)).map(([lang, language]) => ({
      path: `/${lang === 'en' ? '' : `${lang}/`}blog/${slug}/`, language, headline: post[lang]?.title,
    }));
    if (!post.en?.title || !post.sr?.title || variants.some(variant => typeof variant.headline !== 'string' || !variant.headline.trim())) {
      throw Error(`Invalid rental article languages at ${path}`);
    }
    const alternates = [...variants, { path: `/blog/${slug}/`, language: 'x-default' }];
    for (const variant of variants) {
      const page = { ...variant, alternates };
      if (changed) pages.push(page);
      else if (!representatives.has(page.language)) representatives.set(page.language, page);
    }
  }
  // Unchanged articles have the same source and renderer proven on both live aliases.
  pages.push(...representatives.values());
  const maxParallel = 12;
  for (let offset = 0; offset < pages.length; offset += maxParallel) {
    await Promise.all(pages.slice(offset, offset + maxParallel).map(async page => {
      const canonical = `https://${businessAlias}${page.path}`;
      const response = await fetchStaged(page.path);
      const html = await response.text();
      const schemaBlocks = [...html.matchAll(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
      const article = schemaBlocks.some(([, block]) => {
        const entry = JSON.parse(block);
        return entry?.['@type'] === 'BlogPosting' && entry.mainEntityOfPage === canonical &&
          entry.inLanguage === page.language && entry.headline === page.headline;
      });
      if (!response.headers.get('content-type')?.toLowerCase().startsWith('text/html') ||
          !html.includes(`<html lang="${page.language}">`) || !html.includes(`<link rel="canonical" href="${canonical}">`) || !article) {
        throw Error(`Staged rental article does not match the checkout at ${page.path}`);
      }
      const expected = page.alternates.map(({ path, language }) => `${language} https://${businessAlias}${path}`).sort();
      const actual = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">/g)]
        .map(([, language, href]) => `${language} ${href}`).sort();
      if (actual.length !== expected.length || actual.some((link, index) => link !== expected[index])) {
        throw Error(`Staged rental article alternates do not match the checkout at ${page.path}`);
      }
    }));
  }
}

export async function run([mode, checkout, previous]) {
  const root = resolve(checkout);
  const load = async (directory, path) => readFile(resolve(directory, path));
  const candidateManifest = await load(root, sourceManifest);
  const candidate = manifestFiles(JSON.parse(candidateManifest));
  const period = JSON.parse(await load(root, 'scripts/rental-blog-period.json'));
  const business = process.env.VERCEL_RENTACAR_BLOG_ENABLED === 'true';
  const personal = process.env.VERCEL_RENTACAR_PERSONAL_BLOG_ENABLED === 'true';
  if (business && personal) throw Error('Choose a single rental blog publication approval');
  const approved = business || personal;
  const readCandidate = path => load(root, path);
  if (mode === 'export') {
    const mirrored = previous === 'empty' ? new Map() : manifestFiles(JSON.parse(await readFile(previous)));
    const changed = await blogBytesChanged(candidate, mirrored, readCandidate, { personal });
    promotionAllowed({ changed, approved, period });
    return;
  }
  if (!['promote', 'confirm'].includes(mode)) throw Error('Unknown rental release gate');

  const project = process.env.EXPECTED_VERCEL_PROJECT_ID;
  const team = process.env.EXPECTED_VERCEL_ORG_ID;
  const commit = process.env.GITHUB_SHA;
  const runId = process.env.GITHUB_RUN_ID;
  const deploymentUrl = new URL(previous);
  if (!/^https:\/\/[a-z0-9-]+\.vercel\.app\/?$/.test(deploymentUrl.href) || !sha.test(commit) || !/^\d+$/.test(runId)) {
    throw Error('Invalid staged rental deployment reference');
  }
  const headers = { Authorization: `Bearer ${process.env.VERCEL_TOKEN}` };
  const vercelUrl = path => `https://api.vercel.com/${path}?teamId=${team}`;
  const vercel = async path => (await readResponse(vercelUrl(path), { headers })).json();
  const readAssignments = () => Promise.all(productionAliases.map(async alias => {
    const assignment = await vercel(`v4/aliases/${alias}`);
    if (assignment.projectId !== project || assignment.alias !== alias || !/^dpl_[A-Za-z0-9]+$/.test(assignment.deploymentId)) {
      throw Error('Vercel alias does not belong to the approved rental project');
    }
    return assignment;
  }));
  const assignments = await readAssignments();
  const staged = await vercel(`v13/deployments/${deploymentUrl.hostname}`);
  if (staged.projectId !== project || staged.ownerId !== team || staged.target !== 'production' ||
      staged.readyState !== 'READY' || staged.source !== 'cli' || staged.meta?.githubCommitSha !== commit ||
      staged.meta?.rentacarDeployRun !== runId || !/^dpl_[A-Za-z0-9]+$/.test(staged.id) || staged.url !== deploymentUrl.hostname) {
    throw Error('Staged rental deployment does not match the exact checkout and project');
  }
  const liveManifest = async alias => Buffer.from(await (await readResponse(`https://${alias}/${sourceManifest}`, {
    headers: { 'Cache-Control': 'no-cache' },
  })).arrayBuffer());
  if (mode === 'confirm') {
    if (staged.aliasAssigned !== true || staged.aliasError || staged.readySubstate !== 'PROMOTED' ||
        assignments.some(assignment => assignment.deploymentId !== staged.id) ||
        (await Promise.all(productionAliases.map(liveManifest))).some(manifest => !manifest.equals(candidateManifest))) {
      throw Error('Rental aliases do not serve the promoted snapshot');
    }
    if (!['true', 'false'].includes(process.env.RENTACAR_BLOG_CHANGED)) throw Error('Missing rental promotion check result');
    if (process.env.RENTACAR_BLOG_CHANGED === 'true') {
      const promotedAt = Math.max(staged.aliasAssignedAt, ...assignments.map(assignment => assignment.updatedAt));
      if (!Number.isSafeInteger(promotedAt) || promotedAt <= 0) throw Error('Missing authoritative rental alias timestamp');
      promotionAllowed({ changed: true, approved, period, now: promotedAt });
    }
    console.log(`Rental deploy run ${runId} confirmed ${staged.id} for ${commit} on both rental aliases`);
    return;
  }
  assertStagedDeployment(staged, assignments);
  const liveFiles = await Promise.all(productionAliases.map(async alias => manifestFiles(JSON.parse(await liveManifest(alias)))));
  const changes = await Promise.all(liveFiles.map(files => blogBytesChanged(candidate, files, readCandidate, { personal })));
  const changed = changes.includes(true);
  const previousContentOnly = personal && changes.every(Boolean) ? liveFiles : undefined;
  await verifyStagedBlog(deploymentUrl, candidateManifest, candidate, readCandidate, previousContentOnly);
  const githubHeaders = { Authorization: `Bearer ${process.env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json' };
  const head = await (await readResponse('https://api.github.com/repos/lamingsrb/public-rent-a-car-site/git/ref/heads/main', {
    headers: githubHeaders,
  })).json();
  if (head.object?.sha !== commit) throw Error('Public main advanced before rental promotion');
  const latest = await readAssignments();
  if (latest.some((assignment, index) => assignment.deploymentId !== assignments[index].deploymentId ||
      assignment.updatedAt !== assignments[index].updatedAt)) {
    throw Error('Rental alias changed during the promotion check');
  }
  // Time this check after all network reads and reserve time for Vercel and propagation.
  promotionAllowed({ changed, approved, period, reserveMs: 120_000 });
  await readResponse(vercelUrl(`v10/projects/${project}/promote/${staged.id}`), {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: '{}',
  });
  console.log(changed ? 'true' : 'false');
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  run(process.argv.slice(2)).catch(error => {
    console.error(`Rental publication held: ${error.message}`);
    process.exitCode = 1;
  });
}
