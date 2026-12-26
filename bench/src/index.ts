import { readFile, writeFile } from 'fs/promises';
import { cpus } from 'os';
import { resolve, dirname } from 'path';
import { isDeepStrictEqual } from 'util';
import { fileURLToPath } from 'url';

import { runSuite } from './utils/bench.js';
import { buildMarkdownReport } from './utils/markdown.js';
import type { ParserAdapter, SuiteReport } from './utils/types.js';

import {
  createUrlAstAdapter,
  createUrlAstV5Adapter,
  createUrlAstV4Adapter,
  createUrlAstV3Adapter,
  createNativeUrlAdapter,
  createUrlParseAdapter,
  createQsAdapter,
  createFastQuerystringAdapter,
  createQueryStringAdapter,
} from './parser/index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ─── Test URLs ────────────────────────────────────────────────────────

const FULL_URL = 'http://localhost:3000/users/:id.number?a.array&b#c';
const QUERY_URL = 'http://localhost:3000/search?q=hello&lang=en&page=2';
const FRAGMENT_URL = 'http://localhost:3000/docs#section-3';
const COMPLEX_URL = 'https://api.example.com:8080/v1/users/42/posts?sort=date&order=desc&limit=10#top';
const REQUEST_URL = '/users/1000/posts/hello-world?page=10&q=searchterm';
const REQUEST_ESCAPED = '/users/1000/posts/hello%20world?page=10&q=caf%C3%A9';
const QUERY_ONLY = 'frappucino=muffin&goat=scone&pond=moose&foo=bar&foo=baz';

// ─── Types ────────────────────────────────────────────────────────────

type MethodKey = 'request' | 'parse' | 'params' | 'query' | 'fragment' | 'hostname' | 'port' | 'protocol' | 'pathname';

interface TestSuite {
  name: string;
  description: string;
  method: MethodKey;
  input: string;
}

// ─── Each test is its own suite (its own table) ───────────────────────

const SUITES: TestSuite[] = [
  // Request (url-ast exclusive)
  { name: 'Request (Plain)',   description: 'Params and query of a URL, read with a template compiled once.', method: 'request', input: REQUEST_URL },
  { name: 'Request (Escaped)', description: 'The same request with percent-escapes in both values.',          method: 'request', input: REQUEST_ESCAPED },

  // Parse
  { name: 'Parse (Simple)',   description: 'Full URL parsing / constructor cost on a simple URL.',   method: 'parse', input: QUERY_URL },
  { name: 'Parse (Complex)',  description: 'Full URL parsing / constructor cost on a complex URL.',  method: 'parse', input: COMPLEX_URL },

  // Params (url-ast exclusive)
  { name: 'Params (Template)', description: 'Route parameter extraction from a template URL (e.g. /users/:id.number).', method: 'params', input: FULL_URL },

  // Query
  { name: 'Query (Simple)',  description: 'Query-string extraction on a simple URL.',       method: 'query', input: QUERY_URL },
  { name: 'Query (Complex)', description: 'Query-string extraction on a complex URL.',      method: 'query', input: COMPLEX_URL },
  { name: 'Query (Bare)',    description: 'Query-string extraction on a bare query string.', method: 'query', input: `http://localhost?${QUERY_ONLY}` },

  // Fragment
  { name: 'Fragment (Simple)',  description: 'Fragment / hash extraction on a simple URL.',  method: 'fragment', input: FRAGMENT_URL },
  { name: 'Fragment (Complex)', description: 'Fragment / hash extraction on a complex URL.', method: 'fragment', input: COMPLEX_URL },

  // Hostname
  { name: 'Hostname (Simple)',  description: 'Hostname extraction on a simple URL.',  method: 'hostname', input: QUERY_URL },
  { name: 'Hostname (Complex)', description: 'Hostname extraction on a complex URL.', method: 'hostname', input: COMPLEX_URL },

  // Port
  { name: 'Port', description: 'Port extraction from a URL with an explicit port.', method: 'port', input: COMPLEX_URL },

  // Protocol
  { name: 'Protocol (HTTP)',  description: 'Protocol extraction from an HTTP URL.',  method: 'protocol', input: QUERY_URL },
  { name: 'Protocol (HTTPS)', description: 'Protocol extraction from an HTTPS URL.', method: 'protocol', input: COMPLEX_URL },

  // Pathname
  { name: 'Pathname (Simple)',  description: 'Pathname extraction on a simple URL.',  method: 'pathname', input: QUERY_URL },
  { name: 'Pathname (Complex)', description: 'Pathname extraction on a complex URL.', method: 'pathname', input: COMPLEX_URL },
];

/** The suites shown on the Performance page: one for each kind of read. */
const SITE_SUITES = ['Request (Plain)', 'Request (Escaped)', 'Query (Complex)', 'Parse (Complex)', 'Pathname (Complex)', 'Hostname (Complex)'];

// ─── Helpers ──────────────────────────────────────────────────────────

function adaptersFor(adapters: ParserAdapter[], method: MethodKey): ParserAdapter[] {
  return adapters.filter(a => typeof a[method] === 'function');
}

/** Replaces the cases of this runtime in the data file of the site and keeps those of the other one. */
async function writeNumbers(path: string, reports: SuiteReport[]) {
  const [name, version] = process.versions.bun ? ['Bun', process.versions.bun] : ['Node', process.versions.node];
  const { cases = [] } = JSON.parse(await readFile(path, 'utf-8'));
  const measured = SITE_SUITES.map(suiteName => {
    const { method, input } = SUITES.find(suite => suite.name === suiteName)!;
    const { results } = reports.find(report => report.name === suiteName)!;
    const times = Object.fromEntries(results.map(({ operation, latencyNs }) => [operation, Math.round(latencyNs)]));
    return { method, input, runtime: `${name} ${version}`, times };
  });
  const kept = cases.filter((entry: { runtime: string }) => !entry.runtime.startsWith(name));
  const numbers = {
    status: 'final',
    date: new Date().toISOString().slice(0, 10),
    machine: `${cpus()[0]!.model}, ${process.platform} ${process.arch}`,
    cases: [...kept, ...measured],
  };
  await writeFile(path, `${JSON.stringify(numbers, null, '\t')}\n`, 'utf-8');
}

/** A request is only comparable when every library gives the same values. */
function checkRequests(adapters: ParserAdapter[]) {
  const plain = (value: unknown) => JSON.parse(JSON.stringify(value));
  for (const input of [REQUEST_URL, REQUEST_ESCAPED]) {
    const [own, ...others] = adaptersFor(adapters, 'request');
    const expected = plain(own!.request!(input));
    for (const { name, request } of others) {
      const given = plain(request!(input));
      if (!isDeepStrictEqual(given, expected)) throw new Error(`${name} reads ${input} as ${JSON.stringify(given)}, not ${JSON.stringify(expected)}`);
    }
  }
}

// ─── Main ─────────────────────────────────────────────────────────────

async function main() {
  console.log('🚀 url-ast Benchmark Starting\n');

  const adapters: ParserAdapter[] = [
    createUrlAstAdapter(),
    createUrlAstV5Adapter(),
    createUrlAstV4Adapter(),
    createUrlAstV3Adapter(),
    createNativeUrlAdapter(),
    createUrlParseAdapter(),
    createQsAdapter(),
    createFastQuerystringAdapter(),
    createQueryStringAdapter(),
  ];

  checkRequests(adapters);

  const reports: SuiteReport[] = [];
  // `bun run benchmark <file>` writes the report elsewhere; a `.json` file gets the numbers of the site.
  const outPath = resolve(process.argv[2] ?? resolve(__dirname, '../../BENCHMARK.md'));
  const forSite = outPath.endsWith('.json');

  for (const suite of SUITES.filter(({ name }) => !forSite || SITE_SUITES.includes(name))) {
    const eligible = adaptersFor(adapters, suite.method);
    if (eligible.length === 0) continue;

    const participantNames = eligible.map(a => a.name).join(', ');

    const report = await runSuite(
      {
        name: suite.name,
        description: `${suite.description} Participants: ${participantNames}.`,
        durationMs: 500,
      },
      bench => {
        for (const adapter of eligible) {
          const fn = adapter[suite.method]!.bind(adapter);
          bench.add(adapter.name, () => fn(suite.input));
        }
      },
    );

    reports.push(report);
  }

  if (forSite) await writeNumbers(outPath, reports);
  else await writeFile(outPath, buildMarkdownReport(reports), 'utf-8');

  console.log(`\n✅ Done — ${outPath} written.`);
}

main().catch(err => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});
