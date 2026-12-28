import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface StoredObject {
  body: Buffer;
  contentType: string | undefined;
  lastModified: Date;
}

export interface FakeBucket {
  url: string;
  objects: Map<string, StoredObject>;
  down: boolean;
  hanging: boolean;
  pageSize: number;
  failing: Set<string>;
  notFoundOnDelete: boolean;
  close(): Promise<void>;
}

async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

function listPage(fake: FakeBucket, params: URLSearchParams): string {
  const prefix = params.get('prefix') ?? '';
  const keys = [...fake.objects.keys()]
    .filter((key) => key.startsWith(prefix))
    .sort();
  const after = params.get('continuation-token');
  const start = after ? keys.findIndex((key) => key > after) : 0;
  const rest = start < 0 ? [] : keys.slice(start);
  const page = rest.slice(0, fake.pageSize);
  const truncated = rest.length > page.length;
  const contents = page
    .map((key) => {
      const stored = fake.objects.get(key)!;
      return `<Contents><Key>${key}</Key><LastModified>${stored.lastModified.toISOString()}</LastModified><Size>${stored.body.length}</Size></Contents>`;
    })
    .join('');
  const next = truncated
    ? `<NextContinuationToken>${page.at(-1)}</NextContinuationToken>`
    : '';
  return `<?xml version="1.0" encoding="UTF-8"?><ListBucketResult><Prefix>${prefix}</Prefix><KeyCount>${page.length}</KeyCount><MaxKeys>${fake.pageSize}</MaxKeys><IsTruncated>${truncated}</IsTruncated>${next}${contents}</ListBucketResult>`;
}

export async function startFakeBucket(bucket: string): Promise<FakeBucket> {
  const fake: FakeBucket = {
    url: '',
    objects: new Map(),
    down: false,
    hanging: false,
    pageSize: 1000,
    failing: new Set(),
    notFoundOnDelete: false,
    close: async () => {},
  };
  const server = createServer(async (req, res) => {
    const body = await readBody(req);
    if (fake.hanging) return;
    if (fake.down) {
      res.writeHead(503).end();
      return;
    }
    const url = new URL(req.url!, 'http://x');
    const path = decodeURIComponent(url.pathname);
    const prefix = `/${bucket}/`;
    if (
      req.method === 'GET' &&
      url.searchParams.get('list-type') === '2' &&
      (path === `/${bucket}` || path === prefix)
    ) {
      res
        .writeHead(200, { 'Content-Type': 'application/xml' })
        .end(listPage(fake, url.searchParams));
      return;
    }
    if (!path.startsWith(prefix)) {
      res.writeHead(404).end();
      return;
    }
    const key = path.slice(prefix.length);
    if (fake.failing.has(key)) {
      res.writeHead(500).end();
      return;
    }
    if (req.method === 'PUT') {
      fake.objects.set(key, {
        body,
        contentType: req.headers['content-type'],
        lastModified: new Date(),
      });
      res.writeHead(200, { ETag: '"fake"' }).end();
      return;
    }
    if (req.method === 'DELETE') {
      if (fake.notFoundOnDelete && !fake.objects.has(key)) {
        res
          .writeHead(404, { 'Content-Type': 'application/xml' })
          .end('<Error><Code>NoSuchKey</Code></Error>');
        return;
      }
      fake.objects.delete(key);
      res.writeHead(204).end();
      return;
    }
    const stored = fake.objects.get(key);
    if (!stored) {
      res
        .writeHead(404, { 'Content-Type': 'application/xml' })
        .end('<Error><Code>NoSuchKey</Code></Error>');
      return;
    }
    res
      .writeHead(200, {
        'Content-Type': stored.contentType ?? 'application/octet-stream',
        'Content-Length': stored.body.length,
      })
      .end(req.method === 'HEAD' ? undefined : stored.body);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  fake.url = `http://127.0.0.1:${port}`;
  fake.close = () =>
    new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
      server.closeAllConnections();
    });
  return fake;
}
